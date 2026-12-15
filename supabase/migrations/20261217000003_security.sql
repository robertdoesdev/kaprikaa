-- Row Level Security, grants and storage. Nothing is readable or writable until a policy or grant allows it.

-- Start from nothing, then grant only what each role needs. -------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

alter table public.categories enable row level security;
alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.verifications enable row level security;
alter table public.blocks enable row level security;
alter table public.referrals enable row level security;
alter table public.partners enable row level security;
alter table public.meal_options enable row level security;
alter table public.listings enable row level security;
alter table public.contributions enable row level security;
alter table public.claims enable row level security;
alter table public.reservations enable row level security;
alter table public.meal_claims enable row level security;
alter table public.proposals enable row level security;
alter table public.proposal_messages enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.kap_transactions enable row level security;
alter table public.payment_methods enable row level security;
alter table public.platform_settings enable row level security;

-- Public reading: browsing, previews and profiles ------------------------------------------
grant select on public.categories, public.listings, public.partners, public.meal_options, public.reviews to anon, authenticated;
-- Profiles expose only public columns. auth_id and is_admin are never readable by clients; the app asks
-- current_profile_id() and is_admin() instead.
grant select (id, name, username, photo_url, bio, location, joined_at, identity_verified, phone_verified, suspended, is_demo)
  on public.profiles to anon, authenticated;
grant select on public.listing_stats, public.public_contributions, public.profile_stats to anon, authenticated;

create policy categories_read on public.categories for select to anon, authenticated using (true);
create policy profiles_read on public.profiles for select to anon, authenticated using (true);
create policy meal_options_read on public.meal_options for select to anon, authenticated using (true);
create policy reviews_read on public.reviews for select to anon, authenticated using (true);
create policy listings_read on public.listings for select to anon, authenticated
  using ((not hidden and not held) or owner_id = public.current_profile_id() or public.is_admin());
create policy partners_read on public.partners for select to anon, authenticated
  using (status <> 'failed' or owner_id = public.current_profile_id() or public.is_admin());

-- Profiles: edit your own permitted columns only. Verification, admin and suspended flags are not editable.
grant update (name, username, photo_url, bio, location) on public.profiles to authenticated;
create policy profiles_update_own on public.profiles for update to authenticated
  using (auth_id = auth.uid()) with check (auth_id = auth.uid());

grant select on public.profile_private to authenticated;
grant update (phone, interests, prefs, onboarded) on public.profile_private to authenticated;
create policy private_read on public.profile_private for select to authenticated
  using (profile_id = public.current_profile_id() or public.is_admin());
create policy private_update_own on public.profile_private for update to authenticated
  using (profile_id = public.current_profile_id()) with check (profile_id = public.current_profile_id());

-- Businesses: create and edit your own profile. Status changes only through functions.
grant insert (owner_id, name, kind, location, address, image, about, phone, email, documents) on public.partners to authenticated;
grant update (name, kind, location, address, image, about, phone, email, documents) on public.partners to authenticated;
create policy partners_insert_own on public.partners for insert to authenticated
  with check (owner_id = public.current_profile_id());
create policy partners_update_own on public.partners for update to authenticated
  using (owner_id = public.current_profile_id()) with check (owner_id = public.current_profile_id());

-- Records that belong to the people involved ----------------------------------------------------
grant select on public.contributions, public.claims, public.reservations, public.meal_claims, public.proposals,
  public.proposal_messages, public.kap_transactions, public.verifications, public.reports to authenticated;

create policy contributions_read on public.contributions for select to authenticated
  using (user_id = public.current_profile_id() or public.is_admin()
    or exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = public.current_profile_id()));
create policy claims_read on public.claims for select to authenticated
  using (user_id = public.current_profile_id() or public.is_admin()
    or exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = public.current_profile_id()));
create policy reservations_read on public.reservations for select to authenticated
  using (user_id = public.current_profile_id() or public.is_admin()
    or exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = public.current_profile_id()));
create policy meal_claims_read on public.meal_claims for select to authenticated
  using (user_id = public.current_profile_id() or public.is_admin()
    or exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = public.current_profile_id()));
create policy proposals_read on public.proposals for select to authenticated
  using (from_id = public.current_profile_id() or public.is_admin()
    or exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = public.current_profile_id()));
create policy proposal_messages_read on public.proposal_messages for select to authenticated
  using (exists (select 1 from public.proposals p where p.id = proposal_id));

-- The ledger: you can read your own history. Nobody can write to it directly.
create policy kap_read_own on public.kap_transactions for select to authenticated
  using (user_id = public.current_profile_id());

-- A food partner can see the codes customers redeemed at their own business, to accept them at the counter.
create policy kap_partner_codes on public.kap_transactions for select to authenticated
  using (source = 'redemption' and voucher is not null
    and exists (select 1 from public.partners p where p.id = ref_id and p.owner_id = public.current_profile_id()));

create policy verifications_read on public.verifications for select to authenticated
  using (user_id = public.current_profile_id() or public.is_admin());
create policy reports_read on public.reports for select to authenticated
  using (by_id = public.current_profile_id() or public.is_admin());

-- Notifications: read your own and mark them read. Only server functions create them.
grant select on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;
create policy notifications_read_own on public.notifications for select to authenticated using (user_id = public.current_profile_id());
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = public.current_profile_id()) with check (user_id = public.current_profile_id());

-- Saved card references: view and remove your own. Inserts come only from a trusted provider flow.
grant select, delete on public.payment_methods to authenticated;
create policy payment_methods_read on public.payment_methods for select to authenticated using (user_id = public.current_profile_id());
create policy payment_methods_delete on public.payment_methods for delete to authenticated using (user_id = public.current_profile_id());

-- Blocks and invitations ---------------------------------------------------------------------------
grant select, insert, delete on public.blocks to authenticated;
create policy blocks_read on public.blocks for select to authenticated using (blocker_id = public.current_profile_id());
create policy blocks_insert on public.blocks for insert to authenticated with check (blocker_id = public.current_profile_id());
create policy blocks_delete on public.blocks for delete to authenticated using (blocker_id = public.current_profile_id());

grant select, insert on public.referrals to authenticated;
create policy referrals_read on public.referrals for select to authenticated using (referrer_id = public.current_profile_id());
create policy referrals_insert on public.referrals for insert to authenticated
  with check (referrer_id = public.current_profile_id() and user_id is null and email is not null);

-- platform_settings has no policy and no grant: only trusted server code can read it.

-- Which functions the browser may call --------------------------------------------------------------
do $$
declare f text;
begin
  -- Signed in members
  foreach f in array array[
    'create_listing(text,jsonb,boolean)', 'update_listing(text,text,text,integer)', 'publish_draft(text)', 'close_listing(text)', 'mark_fulfilled(text)',
    'contribute(text,integer,text,text,boolean)', 'claim_food(text,integer)', 'confirm_claim(text)', 'cancel_claim(text)',
    'reserve_deal(text,integer,text)', 'mark_ready(text)', 'confirm_collection(text)', 'cancel_reservation(text)',
    'sponsor_meal(text,integer,text,text)', 'claim_meal(text)', 'update_meal_claim(text,text)',
    'propose_trade(text,text,text,text)', 'respond_trade(text,boolean)', 'cancel_trade(text)', 'send_trade_message(text,text)', 'confirm_exchange(text)',
    'leave_review(text,integer,text)', 'redeem_kap(text,integer)', 'cancel_redemption(text)', 'accept_code(text)',
    'request_verification(text,text,text)', 'submit_business()',
    'decide_verification(text,text,boolean)', 'moderate_listing(text,text)', 'reverse_contribution(text)', 'update_report(text,text,text)',
    'set_suspended(text,boolean)', 'admin_grant_kap_bucks(text,integer,text)'
  ] loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Anyone, including visitors
  foreach f in array array['file_report(text,text,text,text,text)', 'expire_stale()', 'demo_refresh()', 'current_profile_id()', 'is_admin()'] loop
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  -- Payment webhook only
  execute 'grant execute on function public.credit_from_payment(text,integer,text,text) to service_role';
end $$;

-- Storage ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('listing-images', 'listing-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('verification-docs', 'verification-docs', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Public buckets: anyone can view an image by its address, but only the owner folder can be written to.
-- There is deliberately no select policy, so the buckets cannot be listed.
create policy "listing images insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "listing images delete own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars delete own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Verification documents are private: the owner and moderators can read them, through signed links only.
create policy "verification docs insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "verification docs read own or moderator" on storage.objects for select to authenticated
  using (bucket_id = 'verification-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "verification docs delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = auth.uid()::text);
