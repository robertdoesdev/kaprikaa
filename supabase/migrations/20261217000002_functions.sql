-- Server side rules. Every change to listings, claims, reservations, trades, reviews,
-- balances and verification goes through these functions, never through direct table writes.

-- Helpers in the private schema (not reachable through the API) ----------------------

create or replace function private.actor() returns text
language plpgsql stable security definer set search_path = public as $$
declare pid text; sus boolean;
begin
  select id, suspended into pid, sus from public.profiles where auth_id = auth.uid();
  if pid is null then raise exception 'Please sign in to continue.' using errcode = '28000'; end if;
  if sus then raise exception 'This account is suspended. Contact support for help.' using errcode = '42501'; end if;
  return pid;
end $$;

create or replace function private.require_admin() returns text
language plpgsql stable security definer set search_path = public as $$
declare pid text;
begin
  pid := private.actor();
  if not public.is_admin() then raise exception 'Moderator access is required.' using errcode = '42501'; end if;
  return pid;
end $$;

create or replace function private.notify(p_user text, p_text text, p_link text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, text, link) values (p_user, p_text, coalesce(p_link, ''));
end $$;

create or replace function private.new_code() returns text
language sql volatile as $$ select upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)) $$;

create or replace function private.naira(p_amount integer) returns text
language sql immutable as $$ select '₦' || to_char(p_amount, 'FM999,999,999,990') $$;

create or replace function private.req(p_value text, p_label text, p_max integer default 2000) returns text
language plpgsql immutable as $$
declare v text := btrim(coalesce(p_value, ''));
begin
  if v = '' then raise exception '% is required.', p_label; end if;
  if char_length(v) > p_max then raise exception '% is too long.', p_label; end if;
  return v;
end $$;

create or replace function private.pos_int(p_value text, p_label text, p_max integer default 1000000) returns integer
language plpgsql immutable as $$
declare n numeric;
begin
  begin n := p_value::numeric; exception when others then n := null; end;
  if n is null or n <> trunc(n) or n <= 0 then raise exception '% must be a whole number above zero.', p_label; end if;
  if n > p_max then raise exception '% cannot be more than %.', p_label, p_max; end if;
  return n::integer;
end $$;

create or replace function private.future(p_value text, p_label text) returns timestamptz
language plpgsql stable as $$
declare t timestamptz;
begin
  begin t := p_value::timestamptz; exception when others then t := null; end;
  if t is null then raise exception '% is required.', p_label; end if;
  if t <= now() then raise exception '% must be in the future.', p_label; end if;
  return t;
end $$;

create or replace function private.blocked(a text, b text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

create or replace function private.assert_can_interact(p_user text, l public.listings) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if l.hidden then raise exception 'This listing has been removed by a moderator.'; end if;
  if l.held then raise exception 'This listing is paused for review.'; end if;
  if l.closed then raise exception 'This listing is closed.'; end if;
  if l.owner_id = p_user then raise exception 'This is your own listing.'; end if;
  if private.blocked(p_user, l.owner_id) then raise exception 'You cannot interact with this member.'; end if;
  if exists (select 1 from public.profiles where id = l.owner_id and suspended) then
    raise exception 'This listing is no longer available.';
  end if;
end $$;

create or replace function private.kap_balance(p_user text) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0)::integer from public.kap_transactions where user_id = p_user and status = 'posted'
$$;

-- The only way a balance changes. It takes a per person lock, refuses to go below zero,
-- and ignores a repeated idempotency key so a retry cannot post twice.
create or replace function private.kap_post(
  p_user text, p_amount integer, p_source text, p_desc text, p_ref text default '',
  p_status text default 'posted', p_idem text default null, p_voucher text default null
) returns public.kap_transactions
language plpgsql security definer set search_path = public as $$
declare r public.kap_transactions;
begin
  if p_amount is null or p_amount = 0 then raise exception 'Invalid transaction amount.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kap:' || p_user, 0));
  if p_idem is not null then
    select * into r from public.kap_transactions where idem_key = p_idem;
    if found then return r; end if;
  end if;
  if p_amount < 0 and p_status = 'posted' and private.kap_balance(p_user) + p_amount < 0 then
    raise exception 'Not enough Kap Bucks in your available balance.';
  end if;
  insert into public.kap_transactions (user_id, amount, source, description, ref_id, status, idem_key, voucher)
  values (p_user, p_amount, p_source, p_desc, coalesce(p_ref, ''), p_status, p_idem, p_voucher)
  returning * into r;
  return r;
end $$;

-- Defence in depth: the ledger cannot be edited or deleted, and a posted balance cannot go negative.
create or replace function private.kap_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'Kap Bucks history cannot be deleted.'; end if;
  if tg_op = 'UPDATE' then
    if new.amount <> old.amount or new.user_id <> old.user_id or new.source <> old.source or new.created_at <> old.created_at then
      raise exception 'Kap Bucks history cannot be edited.';
    end if;
    return new;
  end if;
  if new.status = 'posted' and private.kap_balance(new.user_id) + new.amount < 0 then
    raise exception 'Not enough Kap Bucks in your available balance.';
  end if;
  return new;
end $$;
create trigger kap_guard_insert before insert on public.kap_transactions for each row execute function private.kap_guard();
create trigger kap_guard_change before update or delete on public.kap_transactions for each row execute function private.kap_guard();

create or replace function private.release_credits(l public.listings) returns void
language plpgsql security definer set search_path = public as $$
declare released integer;
begin
  with moved as (
    update public.kap_transactions t set status = 'posted'
    where t.status = 'pending' and t.ref_id in (select k.id from public.contributions k where k.listing_id = l.id)
    returning t.amount
  )
  select coalesce(sum(amount), 0) into released from moved;
  if released > 0 then
    perform private.notify(l.owner_id, 'You received ' || private.naira(released) || ' Kap Bucks.', 'app/wallet.html');
  end if;
end $$;

-- A phone number change clears its verification.
create or replace function private.phone_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.phone is distinct from old.phone then
    update public.profiles set phone_verified = false where id = new.profile_id;
    delete from public.verifications where user_id = new.profile_id and kind = 'phone';
  end if;
  return new;
end $$;
create trigger phone_changed after update of phone on public.profile_private for each row execute function private.phone_changed();

-- New accounts ---------------------------------------------------------------------
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare base text; uname text; n integer := 1; pid text; ref text; refid text; nm text; credit integer;
begin
  nm := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'member'), '@', 1));
  base := left(regexp_replace(lower(split_part(coalesce(new.email, 'member'), '@', 1)), '[^a-z0-9_]', '', 'g'), 20);
  if char_length(base) < 3 then base := rpad(base, 3, '1'); end if;
  uname := base;
  while exists (select 1 from public.profiles where username = uname) loop
    n := n + 1;
    uname := base || n::text;
  end loop;
  insert into public.profiles (auth_id, name, username) values (new.id, left(nm, 80), uname) returning id into pid;

  ref := new.raw_user_meta_data ->> 'referral';
  if ref is not null and ref <> '' then
    select profile_id into refid from public.profile_private where referral_code = upper(ref);
  end if;
  insert into public.profile_private (profile_id, email, referral_code, referred_by, prefs)
  values (pid, coalesce(new.email, ''), upper(uname) || '-KP', refid,
    '{"emailUpdates":true,"claims":true,"contributions":true,"trades":true,"showLocation":true,"showActivity":true}'::jsonb);

  perform private.notify(pid, 'Welcome to KAPRIKA. Complete your profile to get started.', 'app/profile.html');
  if refid is not null then
    insert into public.referrals (referrer_id, user_id) values (refid, pid);
    perform private.notify(refid, nm || ' joined with your invitation.', 'app/invite.html');
  end if;

  select coalesce((value #>> '{}')::integer, 0) into credit from public.platform_settings where key = 'welcome_credit';
  if coalesce(credit, 0) > 0 then
    perform private.kap_post(pid, credit, 'grant', 'Welcome credit', '', 'posted', 'welcome:' || pid);
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();

-- Listings -------------------------------------------------------------------------
create or replace function public.create_listing(p_type text, p_data jsonb, p_draft boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me text := private.actor();
  l public.listings;
  v_images text[];
  v_img text;
  v_category text;
  v_partner text;
  v_pstatus text;
begin
  if p_type not in ('request', 'give', 'barter', 'deal') then raise exception 'Unknown listing type.'; end if;
  v_category := private.req(p_data ->> 'category', 'Category', 40);
  if not exists (select 1 from public.categories where name = v_category) then raise exception 'Choose a category.'; end if;

  v_images := array(select jsonb_array_elements_text(coalesce(p_data -> 'images', '[]'::jsonb)) limit 3);
  foreach v_img in array v_images loop
    if v_img !~ '^[A-Za-z0-9_-]{1,40}$' and v_img !~ '^https://[^[:space:]]{1,500}$' then
      raise exception 'One of the photos could not be used. Upload it again.';
    end if;
  end loop;

  l.id := gen_random_uuid()::text;
  l.type := p_type;
  l.owner_id := me;
  l.title := private.req(p_data ->> 'title', 'Title', 90);
  l.description := private.req(p_data ->> 'description', 'Description', 1500);
  l.category := v_category;
  l.location := private.req(p_data ->> 'location', 'Location', 80);
  l.images := v_images;
  l.allergens := left(btrim(coalesce(p_data ->> 'allergens', '')), 200);
  l.storage := left(btrim(coalesce(p_data ->> 'storage', '')), 200);
  l.condition := left(btrim(coalesce(p_data ->> 'condition', '')), 200);
  l.prepared_at := left(coalesce(p_data ->> 'preparedAt', ''), 40);
  l.use_by := left(coalesce(p_data ->> 'useBy', ''), 40);
  l.held := p_draft;

  if p_type = 'request' then
    l.target := private.pos_int(p_data ->> 'target', 'Funding target', 5000000);
    l.details := left(btrim(coalesce(p_data ->> 'details', '')), 1500);
  elsif p_type = 'give' then
    l.quantity := private.pos_int(p_data ->> 'quantity', 'Quantity', 500);
    l.unit := coalesce(nullif(left(p_data ->> 'unit', 20), ''), 'portion');
    l.deadline := private.future(p_data ->> 'deadline', 'Collection deadline');
    l.pickup := private.req(p_data ->> 'pickup', 'Pickup instructions', 300);
  elsif p_type = 'barter' then
    l.quantity_text := private.req(p_data ->> 'quantity', 'Quantity', 60);
    l.wants := private.req(p_data ->> 'wants', 'What you want in exchange', 200);
    l.details := left(btrim(coalesce(p_data ->> 'details', '')), 1500);
    l.deadline := now() + interval '30 days';
  else
    select id, status into v_partner, v_pstatus from public.partners where owner_id = me;
    if v_partner is null or v_pstatus not in ('review', 'verified') then
      raise exception 'Register your business and submit it for verification before listing surplus food.';
    end if;
    l.partner_id := v_partner;
    l.original_price := private.pos_int(p_data ->> 'originalPrice', 'Original price');
    l.price := private.pos_int(p_data ->> 'price', 'Discounted price');
    if l.price >= l.original_price then raise exception 'The discounted price must be lower than the original price.'; end if;
    l.reserve_by := private.future(p_data ->> 'reserveBy', 'Reservation deadline');
    l.collect_by := private.future(p_data ->> 'collectBy', 'Collection deadline');
    if l.collect_by < l.reserve_by then raise exception 'The collection deadline cannot be earlier than the reservation deadline.'; end if;
    l.quantity := private.pos_int(p_data ->> 'quantity', 'Quantity', 500);
    l.unit := 'pack';
    l.pickup := private.req(p_data ->> 'pickup', 'Collection address', 300);
  end if;

  insert into public.listings (id, type, owner_id, title, description, category, location, images, allergens, storage, condition,
    prepared_at, use_by, held, target, details, quantity, quantity_text, unit, deadline, pickup, original_price, price,
    reserve_by, collect_by, wants, partner_id)
  values (l.id, l.type, l.owner_id, l.title, l.description, l.category, l.location, l.images, l.allergens, l.storage, l.condition,
    l.prepared_at, l.use_by, l.held, l.target, coalesce(l.details, ''), l.quantity, l.quantity_text, coalesce(l.unit, 'portion'),
    l.deadline, coalesce(l.pickup, ''), l.original_price, l.price, l.reserve_by, l.collect_by, l.wants, l.partner_id)
  returning * into l;
  perform private.notify(me,
    case when p_draft then '"' || l.title || '" is saved and pending.' else 'Your listing "' || l.title || '" is published.' end,
    'listing.html?id=' || l.id);
  return to_jsonb(l);
end $$;

create or replace function public.update_listing(p_id text, p_title text, p_description text, p_target integer default null) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); l public.listings; v_raised integer;
begin
  select * into l from public.listings where id = p_id for update;
  if not found then raise exception 'This listing is no longer available.'; end if;
  if l.owner_id <> me then raise exception 'Only the owner can change this listing.'; end if;
  if l.hidden or l.closed or l.fulfilled then raise exception 'This listing can no longer be edited.'; end if;
  if l.type = 'request' and p_target is not null then
    select coalesce(sum(amount), 0) into v_raised from public.contributions where listing_id = l.id and status = 'completed';
    if p_target <= 0 or p_target > 5000000 then raise exception 'Funding target must be between 1 and 5,000,000.'; end if;
    if p_target < v_raised then raise exception 'The target cannot be lower than the amount already raised.'; end if;
    update public.listings set target = p_target where id = l.id;
  end if;
  update public.listings set title = private.req(p_title, 'Title', 90), description = private.req(p_description, 'Description', 1500) where id = l.id;
end $$;

create or replace function public.publish_draft(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); l public.listings;
begin
  select * into l from public.listings where id = p_id for update;
  if not found or l.owner_id <> me then raise exception 'Only the owner can change this listing.'; end if;
  if l.moderated then raise exception 'A moderator paused this listing. Contact support.'; end if;
  update public.listings set held = false where id = l.id;
  perform private.notify(me, '"' || l.title || '" is now live.', 'listing.html?id=' || l.id);
end $$;

create or replace function public.close_listing(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); l public.listings; v_left integer; p record;
begin
  select * into l from public.listings where id = p_id for update;
  if not found or l.owner_id <> me then raise exception 'Only the owner can change this listing.'; end if;
  if l.closed then raise exception 'This listing is already closed.'; end if;
  if l.type = 'request' then
    perform private.release_credits(l);
  elsif l.type = 'meal' then
    select l.quantity - count(*) into v_left from public.meal_claims where listing_id = l.id and status <> 'cancelled';
    if v_left <= 0 then raise exception 'Every meal has been claimed, so this cannot be cancelled.'; end if;
    perform private.kap_post(me, v_left * l.price, 'refund', 'Refund for unclaimed meals: ' || l.title, l.id, 'posted', 'meal-close:' || l.id);
    perform private.notify(me, 'Unclaimed meals were refunded as ' || private.naira(v_left * l.price) || ' Kap Bucks.', 'app/wallet.html');
  elsif l.type = 'barter' then
    for p in select id, from_id from public.proposals where listing_id = l.id and status = 'pending' loop
      update public.proposals set status = 'cancelled' where id = p.id;
      perform private.notify(p.from_id, 'The offer "' || l.title || '" was closed.', 'app/trades.html');
    end loop;
  end if;
  update public.listings set closed = true where id = l.id;
end $$;

create or replace function public.mark_fulfilled(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); l public.listings; v_raised integer;
begin
  select * into l from public.listings where id = p_id for update;
  if not found or l.owner_id <> me then raise exception 'Only the owner can change this listing.'; end if;
  select coalesce(sum(amount), 0) into v_raised from public.contributions where listing_id = l.id and status = 'completed';
  if l.type <> 'request' or v_raised <= 0 then raise exception 'A request needs support before it can be fulfilled.'; end if;
  perform private.release_credits(l);
  update public.listings set fulfilled = true, closed = true where id = l.id;
end $$;

-- GiveAMeal ------------------------------------------------------------------------
create or replace function public.contribute(p_listing text, p_amount integer, p_method text, p_message text default '', p_anonymous boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); l public.listings; v_raised integer; v_left integer; v_id text := gen_random_uuid()::text; v_name text;
begin
  select * into l from public.listings where id = p_listing and type = 'request' for update;
  if not found then raise exception 'This listing is no longer available.'; end if;
  perform private.assert_can_interact(me, l);
  if l.fulfilled then raise exception 'This request is not accepting contributions.'; end if;
  select coalesce(sum(amount), 0) into v_raised from public.contributions where listing_id = l.id and status = 'completed';
  v_left := l.target - v_raised;
  if v_left <= 0 then raise exception 'This request is not accepting contributions.'; end if;
  if p_amount is null or p_amount < 500 then raise exception 'The smallest contribution is ₦500.'; end if;
  if p_amount > 500000 then raise exception 'Amount cannot be more than 500,000.'; end if;
  if p_amount > v_left then raise exception 'This request only needs % more.', private.naira(v_left); end if;
  -- Only Kap Bucks can be spent until a payment provider is connected and confirms payments.
  if coalesce(p_method, '') <> 'kapbucks' then
    raise exception 'Card, bank transfer, USSD and crypto payments are not connected yet. Pay with Kap Bucks.';
  end if;

  perform private.kap_post(me, -p_amount, 'contribution', 'Supported "' || l.title || '"', v_id, 'posted', 'contribute-from:' || v_id);
  insert into public.contributions (id, listing_id, user_id, amount, message, anonymous, method)
  values (v_id, l.id, me, p_amount, left(btrim(coalesce(p_message, '')), 200), coalesce(p_anonymous, false), 'kapbucks');
  perform private.kap_post(l.owner_id, p_amount, 'contribution', 'Support for "' || l.title || '"', v_id, 'pending', 'contribute-to:' || v_id);

  select case when coalesce(p_anonymous, false) then 'Someone' else name end into v_name from public.profiles where id = me;
  perform private.notify(l.owner_id, v_name || ' supported your request with ' || private.naira(p_amount) || '.', 'app/campaign.html?id=' || l.id);
  if v_raised + p_amount >= l.target then
    perform private.notify(l.owner_id, 'Your request "' || l.title || '" has been funded.', 'app/campaign.html?id=' || l.id);
    perform private.release_credits(l);
  end if;
  return jsonb_build_object('id', v_id, 'amount', p_amount, 'listingId', l.id, 'status', 'completed');
end $$;

-- FoodGive -------------------------------------------------------------------------
create or replace function public.claim_food(p_listing text, p_quantity integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); l public.listings; v_taken integer; c public.claims; v_name text;
begin
  -- The row lock makes two people claiming at once take turns, so the quantity cannot be oversold.
  select * into l from public.listings where id = p_listing and type = 'give' for update;
  if not found then raise exception 'This listing is no longer available.'; end if;
  perform private.assert_can_interact(me, l);
  if l.deadline < now() then raise exception 'This food is no longer available.'; end if;
  if p_quantity is null or p_quantity < 1 then raise exception 'Quantity must be a whole number above zero.'; end if;
  select coalesce(sum(quantity), 0) into v_taken from public.claims where listing_id = l.id and status <> 'cancelled';
  if l.quantity - v_taken <= 0 then raise exception 'This food is no longer available.'; end if;
  if p_quantity > l.quantity - v_taken then raise exception 'Only % left.', l.quantity - v_taken; end if;
  if exists (select 1 from public.claims where listing_id = l.id and user_id = me and status = 'claimed') then
    raise exception 'You already have a claim waiting for collection.';
  end if;
  insert into public.claims (listing_id, user_id, quantity, code) values (l.id, me, p_quantity, private.new_code()) returning * into c;
  select name into v_name from public.profiles where id = me;
  perform private.notify(l.owner_id, v_name || ' claimed ' || p_quantity || ' ' || l.unit || ' of "' || l.title || '".', 'listing.html?id=' || l.id);
  perform private.notify(me, 'Claim confirmed. Your collection code is ' || c.code || '.', 'app/claims.html');
  return to_jsonb(c);
end $$;

create or replace function public.confirm_claim(p_claim text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); c public.claims; l public.listings;
begin
  select * into c from public.claims where id = p_claim for update;
  if not found or c.status <> 'claimed' then raise exception 'This claim cannot be updated.'; end if;
  select * into l from public.listings where id = c.listing_id;
  if me not in (c.user_id, l.owner_id) then raise exception 'You cannot confirm this collection.'; end if;
  update public.claims set status = 'collected', completed_at = now() where id = c.id;
  perform private.notify(case when me = c.user_id then l.owner_id else c.user_id end, 'Collection of "' || l.title || '" was confirmed.', 'app/claims.html');
end $$;

create or replace function public.cancel_claim(p_claim text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); c public.claims; l public.listings;
begin
  select * into c from public.claims where id = p_claim and user_id = me for update;
  if not found or c.status <> 'claimed' then raise exception 'This claim cannot be cancelled.'; end if;
  update public.claims set status = 'cancelled' where id = c.id;
  select * into l from public.listings where id = c.listing_id;
  perform private.notify(l.owner_id, 'A claim on "' || l.title || '" was cancelled.', 'listing.html?id=' || l.id);
end $$;

-- FreshFinds -----------------------------------------------------------------------
create or replace function public.reserve_deal(p_listing text, p_quantity integer, p_payment text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); l public.listings; v_taken integer; r public.reservations; v_id text := gen_random_uuid()::text;
begin
  select * into l from public.listings where id = p_listing and type = 'deal' for update;
  if not found then raise exception 'This listing is no longer available.'; end if;
  perform private.assert_can_interact(me, l);
  if l.reserve_by < now() then raise exception 'This deal can no longer be reserved.'; end if;
  if p_payment not in ('pickup', 'kapbucks') then
    raise exception 'Card, bank transfer, USSD and crypto payments are not connected yet. Pay with Kap Bucks or at collection.';
  end if;
  if p_quantity is null or p_quantity < 1 then raise exception 'Quantity must be a whole number above zero.'; end if;
  select coalesce(sum(quantity), 0) into v_taken from public.reservations where listing_id = l.id and status in ('reserved', 'collected');
  if l.quantity - v_taken <= 0 then raise exception 'This deal can no longer be reserved.'; end if;
  if p_quantity > l.quantity - v_taken then raise exception 'Only % left.', l.quantity - v_taken; end if;
  if p_payment = 'kapbucks' then
    perform private.kap_post(me, -(p_quantity * l.price), 'redemption', 'FreshFinds: ' || l.title, v_id, 'posted', 'reserve:' || v_id);
  end if;
  insert into public.reservations (id, listing_id, user_id, quantity, unit_price, payment, code)
  values (v_id, l.id, me, p_quantity, l.price, p_payment, private.new_code()) returning * into r;
  perform private.notify(l.owner_id, 'Your deal has been reserved: ' || p_quantity || ' ' || case when p_quantity = 1 then 'pack' else 'packs' end || ' of "' || l.title || '".', 'partner/reservations.html');
  perform private.notify(me, 'Reserved for ' || private.naira(p_quantity * l.price) || '. Collection code ' || r.code || '.', 'app/reservations.html');
  return to_jsonb(r);
end $$;

create or replace function public.mark_ready(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); r public.reservations; l public.listings;
begin
  select * into r from public.reservations where id = p_id for update;
  if not found or r.status <> 'reserved' then raise exception 'This reservation cannot be updated.'; end if;
  select * into l from public.listings where id = r.listing_id;
  if l.owner_id <> me then raise exception 'Only the seller can do this.'; end if;
  update public.reservations set ready = true where id = r.id;
  perform private.notify(r.user_id, 'Your deal is ready for collection: ' || l.title || '.', 'app/reservations.html');
end $$;

create or replace function public.confirm_collection(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); r public.reservations; l public.listings;
begin
  select * into r from public.reservations where id = p_id for update;
  if not found or r.status <> 'reserved' then raise exception 'This reservation cannot be updated.'; end if;
  select * into l from public.listings where id = r.listing_id;
  if me not in (r.user_id, l.owner_id) then raise exception 'This reservation is not yours.'; end if;
  -- Only a confirmed collection counts toward rescued food.
  update public.reservations set status = 'collected', completed_at = now() where id = r.id;
  perform private.notify(case when me = r.user_id then l.owner_id else r.user_id end, 'Your collection was confirmed: ' || l.title || '.',
    case when me = l.owner_id then 'app/reservations.html' else 'partner/reservations.html' end);
end $$;

create or replace function public.cancel_reservation(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); r public.reservations; l public.listings;
begin
  select * into r from public.reservations where id = p_id for update;
  if not found or r.status <> 'reserved' then raise exception 'This reservation cannot be updated.'; end if;
  select * into l from public.listings where id = r.listing_id;
  if me not in (r.user_id, l.owner_id) then raise exception 'This reservation is not yours.'; end if;
  update public.reservations set status = 'cancelled' where id = r.id;
  if r.payment = 'kapbucks' then
    perform private.kap_post(r.user_id, r.quantity * r.unit_price, 'refund', 'Refund: ' || l.title, r.id, 'posted', 'refund:res:' || r.id);
  end if;
  perform private.notify(case when me = r.user_id then l.owner_id else r.user_id end, 'A reservation for "' || l.title || '" was cancelled.',
    case when me = l.owner_id then 'app/reservations.html' else 'partner/reservations.html' end);
end $$;

-- MealOnMe -------------------------------------------------------------------------
create or replace function public.sponsor_meal(p_option text, p_quantity integer, p_method text, p_message text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); o public.meal_options; pr public.partners; l public.listings; v_total integer; v_id text := gen_random_uuid()::text;
begin
  select * into o from public.meal_options where id = p_option;
  if not found then raise exception 'Choose a meal to sponsor.'; end if;
  select * into pr from public.partners where id = o.partner_id;
  if pr.status <> 'verified' then raise exception 'This food partner is not verified yet.'; end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 100 then raise exception 'Number of meals must be a whole number from 1 to 100.'; end if;
  if coalesce(p_method, '') <> 'kapbucks' then
    raise exception 'Card, bank transfer, USSD and crypto payments are not connected yet. Pay with Kap Bucks.';
  end if;
  v_total := p_quantity * o.price;
  perform private.kap_post(me, -v_total, 'redemption', 'Sponsored ' || p_quantity || ' ' || case when p_quantity = 1 then 'meal' else 'meals' end || ' at ' || pr.name, v_id, 'posted', 'sponsor:' || v_id);
  insert into public.listings (id, type, owner_id, title, description, category, location, images, partner_id, option_id, quantity, price, unit, message, deadline, pickup, paid_with)
  values (v_id, 'meal', me, o.title, o.description, 'Cooked meals', pr.location, array[o.image], pr.id, o.id, p_quantity, o.price, 'meal',
    left(btrim(coalesce(p_message, '')), 160), now() + interval '14 days', pr.name || ', ' || pr.address || '. Show your meal code at the counter.', 'kapbucks')
  returning * into l;
  perform private.notify(me, 'Sponsorship confirmed: ' || p_quantity || ' ' || case when p_quantity = 1 then 'meal' else 'meals' end || ' for ' || private.naira(v_total) || '.', 'app/meals.html');
  perform private.notify(pr.owner_id, 'Someone sponsored a meal at ' || pr.name || '.', 'partner/index.html');
  return to_jsonb(l);
end $$;

create or replace function public.claim_meal(p_listing text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); l public.listings; v_taken integer; m public.meal_claims;
begin
  select * into l from public.listings where id = p_listing and type = 'meal' for update;
  if not found then raise exception 'This listing is no longer available.'; end if;
  perform private.assert_can_interact(me, l);
  if l.deadline < now() then raise exception 'These meals have all been claimed.'; end if;
  select count(*) into v_taken from public.meal_claims where listing_id = l.id and status <> 'cancelled';
  if l.quantity - v_taken <= 0 then raise exception 'These meals have all been claimed.'; end if;
  if exists (select 1 from public.meal_claims where user_id = me and status = 'claimed') then
    raise exception 'Confirm or cancel your current meal claim before taking another.';
  end if;
  insert into public.meal_claims (listing_id, user_id, code) values (l.id, me, private.new_code()) returning * into m;
  perform private.notify(me, 'Meal claimed. Show code ' || m.code || ' to collect.', 'app/meals.html');
  perform private.notify(l.owner_id, 'A meal you sponsored was claimed.', 'app/meals.html');
  return to_jsonb(m);
end $$;

create or replace function public.update_meal_claim(p_claim text, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); m public.meal_claims; l public.listings;
begin
  select * into m from public.meal_claims where id = p_claim and user_id = me for update;
  if not found or m.status <> 'claimed' then raise exception 'This meal claim cannot be updated.'; end if;
  if p_status = 'redeemed' then
    update public.meal_claims set status = 'redeemed', completed_at = now() where id = m.id;
    select * into l from public.listings where id = m.listing_id;
    perform private.notify(l.owner_id, 'A meal you sponsored was received.', 'app/meals.html');
  else
    update public.meal_claims set status = 'cancelled' where id = m.id;
  end if;
end $$;

-- FoodBarter -----------------------------------------------------------------------
create or replace function public.propose_trade(p_listing text, p_offer text, p_quantity text, p_message text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); l public.listings; pr public.proposals; v_name text;
begin
  select * into l from public.listings where id = p_listing and type = 'barter' for update;
  if not found then raise exception 'This listing is no longer available.'; end if;
  perform private.assert_can_interact(me, l);
  if l.deadline < now() or exists (select 1 from public.proposals where listing_id = l.id and status in ('accepted', 'completed')) then
    raise exception 'This offer is no longer open to proposals.';
  end if;
  if exists (select 1 from public.proposals where listing_id = l.id and from_id = me and status = 'pending') then
    raise exception 'You already have a pending proposal here.';
  end if;
  insert into public.proposals (listing_id, from_id, offer, quantity)
  values (l.id, me, private.req(p_offer, 'What you are offering', 200), private.req(p_quantity, 'Quantity', 60)) returning * into pr;
  if btrim(coalesce(p_message, '')) <> '' then
    insert into public.proposal_messages (proposal_id, user_id, text) values (pr.id, me, left(btrim(p_message), 400));
  end if;
  select name into v_name from public.profiles where id = me;
  perform private.notify(l.owner_id, 'You received a trade offer from ' || v_name || '.', 'app/trades.html');
  return to_jsonb(pr);
end $$;

create or replace function public.respond_trade(p_proposal text, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); pr public.proposals; l public.listings; rival record;
begin
  select * into pr from public.proposals where id = p_proposal;
  if not found then raise exception 'Proposal not found.'; end if;
  select * into l from public.listings where id = pr.listing_id for update;
  if l.owner_id <> me then raise exception 'Only the person who posted the offer can respond.'; end if;
  select * into pr from public.proposals where id = p_proposal for update;
  if pr.status <> 'pending' then raise exception 'This proposal has already been answered.'; end if;
  update public.proposals set status = case when p_accept then 'accepted' else 'rejected' end where id = pr.id;
  perform private.notify(pr.from_id, 'Your trade for "' || l.title || '" was ' || case when p_accept then 'accepted' else 'rejected' end || '.', 'app/trades.html');
  if p_accept then
    for rival in select id, from_id from public.proposals where listing_id = l.id and status = 'pending' and id <> pr.id loop
      update public.proposals set status = 'rejected' where id = rival.id;
      perform private.notify(rival.from_id, '"' || l.title || '" went to another proposal.', 'app/trades.html');
    end loop;
  end if;
end $$;

create or replace function public.cancel_trade(p_proposal text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); pr public.proposals; l public.listings;
begin
  select * into pr from public.proposals where id = p_proposal for update;
  if not found then raise exception 'Proposal not found.'; end if;
  select * into l from public.listings where id = pr.listing_id;
  if me not in (pr.from_id, l.owner_id) then raise exception 'This trade is not yours.'; end if;
  if pr.status not in ('pending', 'accepted') then raise exception 'This trade can no longer be cancelled.'; end if;
  update public.proposals set status = 'cancelled' where id = pr.id;
  perform private.notify(case when me = pr.from_id then l.owner_id else pr.from_id end, 'The trade for "' || l.title || '" was cancelled.', 'app/trades.html');
end $$;

create or replace function public.send_trade_message(p_proposal text, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); pr public.proposals; l public.listings;
begin
  select * into pr from public.proposals where id = p_proposal;
  if not found then raise exception 'Proposal not found.'; end if;
  select * into l from public.listings where id = pr.listing_id;
  if me not in (pr.from_id, l.owner_id) then raise exception 'This trade is not yours.'; end if;
  if pr.status not in ('pending', 'accepted') then raise exception 'This conversation is closed.'; end if;
  insert into public.proposal_messages (proposal_id, user_id, text) values (pr.id, me, private.req(p_text, 'Message', 400));
  perform private.notify(case when me = pr.from_id then l.owner_id else pr.from_id end, 'New message about "' || l.title || '".', 'app/trades.html');
end $$;

create or replace function public.confirm_exchange(p_proposal text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); pr public.proposals; l public.listings; v_other text;
begin
  select * into pr from public.proposals where id = p_proposal for update;
  if not found then raise exception 'Proposal not found.'; end if;
  select * into l from public.listings where id = pr.listing_id;
  if me not in (pr.from_id, l.owner_id) then raise exception 'This trade is not yours.'; end if;
  if pr.status <> 'accepted' then raise exception 'Only accepted trades can be confirmed.'; end if;
  if me = any (pr.confirmed) then raise exception 'You already confirmed this exchange.'; end if;
  v_other := case when me = pr.from_id then l.owner_id else pr.from_id end;
  update public.proposals set confirmed = array_append(confirmed, me) where id = pr.id returning * into pr;
  if cardinality(pr.confirmed) >= 2 then
    update public.proposals set status = 'completed', completed_at = now() where id = pr.id;
    perform private.notify(v_other, 'Your trade for "' || l.title || '" is complete.', 'app/trades.html');
  else
    perform private.notify(v_other, 'Please confirm your exchange for "' || l.title || '".', 'app/trades.html');
  end if;
end $$;

-- Reviews: one per person per completed interaction ---------------------------------
create or replace function public.leave_review(p_ref text, p_rating integer, p_text text default '') returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); v_kind text; v_buyer text; v_seller text; v_other text;
begin
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'Rating must be between 1 and 5 stars.'; end if;
  select 'claim', c.user_id, l.owner_id into v_kind, v_buyer, v_seller
    from public.claims c join public.listings l on l.id = c.listing_id where c.id = p_ref and c.status = 'collected';
  if not found then
    select 'reservation', r.user_id, l.owner_id into v_kind, v_buyer, v_seller
      from public.reservations r join public.listings l on l.id = r.listing_id where r.id = p_ref and r.status = 'collected';
  end if;
  if not found then
    select 'proposal', p.from_id, l.owner_id into v_kind, v_buyer, v_seller
      from public.proposals p join public.listings l on l.id = p.listing_id where p.id = p_ref and p.status = 'completed';
  end if;
  if not found then
    select 'meal_claim', m.user_id, l.owner_id into v_kind, v_buyer, v_seller
      from public.meal_claims m join public.listings l on l.id = m.listing_id where m.id = p_ref and m.status = 'redeemed';
  end if;
  if v_kind is null or me not in (v_buyer, v_seller) then raise exception 'You can only review completed interactions.'; end if;
  v_other := case when me = v_buyer then v_seller else v_buyer end;
  begin
    insert into public.reviews (by_id, about_id, ref_kind, ref_id, rating, text)
    values (me, v_other, v_kind, p_ref, p_rating, left(btrim(coalesce(p_text, '')), 400));
  exception when unique_violation then
    raise exception 'You have already reviewed this.';
  end;
  perform private.notify(v_other, 'You received a ' || p_rating || ' star review.', 'app/profile.html#reviews');
end $$;

-- Kap Bucks at partners --------------------------------------------------------------
create or replace function public.redeem_kap(p_partner text, p_amount integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); pr public.partners; v_code text := private.new_code(); t public.kap_transactions;
begin
  select * into pr from public.partners where id = p_partner and status = 'verified';
  if not found then raise exception 'Choose a verified food partner.'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000000 then raise exception 'Amount must be a whole number above zero.'; end if;
  t := private.kap_post(me, -p_amount, 'redemption', 'Redeemed at ' || pr.name || ' (code ' || v_code || ')', pr.id, 'posted', null, v_code);
  perform private.notify(me, 'Your ' || private.naira(p_amount) || ' food code for ' || pr.name || ' is ' || v_code || '.', 'app/wallet.html');
  perform private.notify(pr.owner_id, 'A customer redeemed ' || private.naira(p_amount) || ' Kap Bucks. Code ' || v_code || '.', 'partner/reservations.html');
  return to_jsonb(t);
end $$;

create or replace function public.cancel_redemption(p_tx text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); t public.kap_transactions;
begin
  select * into t from public.kap_transactions where id = p_tx and user_id = me and source = 'redemption' and voucher is not null for update;
  if not found then raise exception 'Redemption not found.'; end if;
  if t.cancelled then raise exception 'This redemption was already cancelled.'; end if;
  if t.used then raise exception 'The partner has already accepted this code.'; end if;
  update public.kap_transactions set cancelled = true where id = t.id;
  perform private.kap_post(me, -t.amount, 'refund', 'Refund: ' || t.description, t.id, 'posted', 'refund:tx:' || t.id);
end $$;

create or replace function public.accept_code(p_tx text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); t public.kap_transactions; pr public.partners;
begin
  select * into t from public.kap_transactions where id = p_tx and source = 'redemption' and voucher is not null for update;
  if found then select * into pr from public.partners where id = t.ref_id and owner_id = me; end if;
  if not found or pr.id is null then raise exception 'Food code not found for your business.'; end if;
  if t.used or t.cancelled then raise exception 'This code is no longer valid.'; end if;
  update public.kap_transactions set used = true where id = t.id;
  perform private.notify(t.user_id, 'Your food code ' || t.voucher || ' was accepted at ' || pr.name || '.', 'app/wallet.html');
end $$;

-- Verification ------------------------------------------------------------------------
create or replace function public.request_verification(p_kind text, p_phone text default '', p_document_path text default '') returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); v_existing text;
begin
  if p_kind not in ('identity', 'phone') then raise exception 'Unknown verification type.'; end if;
  select status into v_existing from public.verifications where user_id = me and kind = p_kind;
  if v_existing in ('review', 'verified') then raise exception 'This check is already in progress or complete.'; end if;
  if p_kind = 'phone' then
    update public.profile_private set phone = private.req(p_phone, 'Phone number', 20) where profile_id = me;
    p_document_path := '';
  else
    -- The document lives in a private bucket folder named after the signed in user.
    if coalesce(p_document_path, '') = '' or p_document_path not like auth.uid()::text || '/%' then
      raise exception 'Upload a photo of your ID first.';
    end if;
  end if;
  insert into public.verifications (user_id, kind, status, document_path)
  values (me, p_kind, 'review', p_document_path)
  on conflict (user_id, kind) do update set status = 'review', document_path = excluded.document_path, submitted_at = now(), decided_at = null, decided_by = null;
  perform private.notify(me, 'Your ' || p_kind || ' verification is under review.', 'app/profile.html#verification');
end $$;

create or replace function public.submit_business() returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.actor(); pr public.partners;
begin
  select * into pr from public.partners where owner_id = me for update;
  if not found then raise exception 'Create your business profile first.'; end if;
  if jsonb_array_length(pr.documents) = 0 then raise exception 'Add at least one supporting document.'; end if;
  if pr.status not in ('none', 'failed') then raise exception 'Verification is already in progress or complete.'; end if;
  update public.partners set status = 'review' where id = pr.id;
  perform private.notify(me, 'Your business verification status changed: Under Review.', 'partner/register.html');
end $$;

create or replace function public.decide_verification(p_subject text, p_id text, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.require_admin(); v_status text := case when p_approve then 'verified' else 'failed' end;
        v_words text := case when p_approve then 'Verified' else 'Verification Failed' end; pr public.partners;
begin
  if p_subject = 'business' then
    update public.partners set status = v_status where id = p_id returning * into pr;
    if not found then raise exception 'Business not found.'; end if;
    perform private.notify(pr.owner_id, 'Your business verification status changed: ' || v_words || '.', 'partner/register.html');
  elsif p_subject in ('identity', 'phone') then
    update public.verifications set status = v_status, decided_at = now(), decided_by = me where user_id = p_id and kind = p_subject and status = 'review';
    if not found then raise exception 'No verification is waiting for review.'; end if;
    if p_subject = 'identity' then update public.profiles set identity_verified = p_approve where id = p_id;
    else update public.profiles set phone_verified = p_approve where id = p_id; end if;
    perform private.notify(p_id, 'Your ' || p_subject || ' verification status changed: ' || v_words || '.', 'app/profile.html#verification');
  else
    raise exception 'Unknown verification type.';
  end if;
end $$;

-- Moderation -----------------------------------------------------------------------------
create or replace function public.moderate_listing(p_id text, p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.require_admin(); l public.listings;
begin
  select * into l from public.listings where id = p_id for update;
  if not found then raise exception 'This listing is no longer available.'; end if;
  if p_action = 'remove' then update public.listings set hidden = true where id = l.id;
  elsif p_action = 'restore' then update public.listings set hidden = false, held = false, moderated = false where id = l.id;
  elsif p_action = 'hold' then update public.listings set held = true, moderated = true where id = l.id;
  else raise exception 'Unknown action.'; end if;
  perform private.notify(l.owner_id, 'A moderator ' || case p_action when 'remove' then 'removed' when 'restore' then 'restored' else 'paused for review' end || ' your listing "' || l.title || '".', 'app/listings.html');
end $$;

create or replace function public.reverse_contribution(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.require_admin(); c public.contributions; l public.listings; credit public.kap_transactions;
begin
  select * into c from public.contributions where id = p_id and status = 'completed' for update;
  if not found then raise exception 'This contribution cannot be reversed.'; end if;
  select * into l from public.listings where id = c.listing_id;
  select * into credit from public.kap_transactions where ref_id = c.id and user_id = l.owner_id and amount > 0 limit 1;
  if found and credit.status = 'posted' and private.kap_balance(l.owner_id) < credit.amount then
    raise exception 'The recipient has already spent these credits, so this cannot be reversed here.';
  end if;
  if found and credit.status = 'pending' then
    update public.kap_transactions set status = 'reversed' where id = credit.id;
  elsif found then
    perform private.kap_post(l.owner_id, -credit.amount, 'reversal', 'Reversed support for "' || l.title || '"', c.id, 'posted', 'reverse:' || c.id);
  end if;
  update public.contributions set status = 'refunded' where id = c.id;
  perform private.kap_post(c.user_id, c.amount, 'refund', 'Refund of your support for "' || l.title || '"', c.id, 'posted', 'refund:contrib:' || c.id);
  perform private.notify(c.user_id, 'Your contribution to "' || l.title || '" was refunded as Kap Bucks.', 'app/contributions.html');
  perform private.notify(l.owner_id, 'A contribution to "' || l.title || '" was reversed.', 'app/wallet.html');
end $$;

create or replace function public.update_report(p_id text, p_status text, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.require_admin(); r public.reports;
begin
  if p_status not in ('open', 'reviewing', 'resolved', 'dismissed') then raise exception 'Unknown status.'; end if;
  update public.reports set status = p_status, admin_note = left(btrim(coalesce(p_note, '')), 400) where id = p_id returning * into r;
  if not found then raise exception 'Report not found.'; end if;
  perform private.notify(r.by_id, 'Your report is now ' || p_status || '.', 'support/reports.html');
end $$;

create or replace function public.set_suspended(p_user text, p_suspended boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.require_admin();
begin
  update public.profiles set suspended = p_suspended where id = p_user and not is_admin;
  if not found then raise exception 'This account cannot be suspended.'; end if;
end $$;

-- Anyone can send a report, signed in or not. Five an hour per sender keeps the form from being abused.
create or replace function public.file_report(p_kind text, p_target_id text, p_reason text, p_details text, p_contact text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := public.current_profile_id(); r public.reports; a record;
begin
  if p_kind not in ('report', 'dispute', 'problem', 'safety', 'listing', 'member', 'other') then raise exception 'Unknown report type.'; end if;
  if (select count(*) from public.reports where created_at > now() - interval '1 hour'
        and ((me is not null and by_id = me) or (me is null and contact = coalesce(p_contact, '')))) >= 5 then
    raise exception 'You have sent several reports recently. Please wait a little before sending another.';
  end if;
  insert into public.reports (by_id, contact, kind, target_id, reason, details)
  values (me, left(coalesce(p_contact, ''), 200), p_kind, left(coalesce(p_target_id, ''), 120), private.req(p_reason, 'Reason', 100), private.req(p_details, 'Details', 1200))
  returning * into r;
  for a in select id from public.profiles where is_admin loop
    perform private.notify(a.id, 'New ' || p_kind || ' report: ' || r.reason || '.', 'admin/reports.html');
  end loop;
  perform private.notify(me, 'We received your report.', 'support/reports.html');
  return jsonb_build_object('id', r.id);
end $$;

-- Kap Bucks supply: only a moderator grant or a verified payment can add credit ------------------
create or replace function public.admin_grant_kap_bucks(p_user text, p_amount integer, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare me text := private.require_admin();
begin
  if p_amount is null or p_amount < 1 or p_amount > 1000000 then raise exception 'Amount must be between 1 and 1,000,000.'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'Member not found.'; end if;
  perform private.kap_post(p_user, p_amount, 'grant', coalesce(nullif(btrim(p_note), ''), 'Credit from KAPRIKA'), '', 'posted');
  perform private.notify(p_user, 'You received ' || private.naira(p_amount) || ' Kap Bucks.', 'app/wallet.html');
end $$;

-- Called by the payment webhook (an Edge Function using the service role) after the provider
-- confirms a payment. It is idempotent on the provider reference. Never reachable from the browser.
create or replace function public.credit_from_payment(p_user text, p_amount integer, p_provider text, p_provider_ref text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'Only the payment webhook can credit a payment.' using errcode = '42501';
  end if;
  if coalesce(p_provider, '') = '' or coalesce(p_provider_ref, '') = '' then raise exception 'A provider reference is required.'; end if;
  perform private.kap_post(p_user, p_amount, 'topup', 'Added Kap Bucks by ' || p_provider, p_provider_ref, 'posted', 'pay:' || p_provider || ':' || p_provider_ref);
  perform private.notify(p_user, 'You received ' || private.naira(p_amount) || ' Kap Bucks.', 'app/wallet.html');
end $$;

-- Housekeeping, safe for anyone to trigger ------------------------------------------------
-- Releases held deals and stale offers. Refunds are idempotent.
create or replace function public.expire_stale() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select res.id, res.user_id, res.payment, res.quantity, res.unit_price, l.title
    from public.reservations res join public.listings l on l.id = res.listing_id
    where res.status = 'reserved' and l.collect_by < now()
  loop
    update public.reservations set status = 'expired' where id = r.id and status = 'reserved';
    if r.payment = 'kapbucks' then
      perform private.kap_post(r.user_id, r.quantity * r.unit_price, 'refund', 'Refund for expired reservation: ' || r.title, r.id, 'posted', 'refund:res:' || r.id);
    end if;
  end loop;
  update public.proposals set status = 'expired' where status = 'pending' and created_at < now() - interval '14 days';
end $$;

-- Keeps the sample listings in date so the site stays populated. Touches sample rows only.
create or replace function public.demo_refresh() returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.listings set deadline = now() + demo_ttl
    where is_demo and demo_ttl is not null and type in ('give', 'barter', 'meal') and deadline < now() + demo_ttl / 2;
  update public.listings set reserve_by = now() + demo_ttl, collect_by = now() + demo_ttl + interval '3 hours'
    where is_demo and demo_ttl is not null and type = 'deal' and reserve_by < now() + demo_ttl / 2;
end $$;
