-- KAPRIKA schema. Run migrations in file order (see supabase/setup.md).
-- Ids are text so the sample content keeps its original ids (for example l_r1) in page links.

create schema if not exists private;

-- Categories -----------------------------------------------------------------
create table public.categories (
  name text primary key,
  kind text not null check (kind in ('request', 'food')),
  sort integer not null default 0
);

-- People ---------------------------------------------------------------------
-- auth_id is null for sample profiles, which cannot sign in.
create table public.profiles (
  id text primary key default gen_random_uuid()::text,
  auth_id uuid unique references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  photo_url text not null default '',
  bio text not null default '' check (char_length(bio) <= 240),
  location text not null default 'Yaba, Lagos' check (char_length(location) between 1 and 80),
  joined_at timestamptz not null default now(),
  identity_verified boolean not null default false,
  phone_verified boolean not null default false,
  is_admin boolean not null default false,
  suspended boolean not null default false,
  is_demo boolean not null default false
);

-- Who is calling? These read the signed in user from the request token.
create or replace function public.current_profile_id() returns text
language sql stable security definer set search_path = public as $$
  select id from public.profiles where auth_id = auth.uid() limit 1
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin and not suspended from public.profiles where auth_id = auth.uid()), false)
$$;

-- Private details. Only the owner and moderators can read a row.
create table public.profile_private (
  profile_id text primary key references public.profiles (id) on delete cascade,
  email text not null default '',
  phone text not null default '' check (char_length(phone) <= 20),
  interests text[] not null default '{}',
  prefs jsonb not null default '{}'::jsonb,
  referral_code text unique,
  referred_by text references public.profiles (id) on delete set null,
  onboarded boolean not null default false
);

create table public.verifications (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('identity', 'phone')),
  status text not null check (status in ('review', 'verified', 'failed')),
  document_path text not null default '',
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text references public.profiles (id) on delete set null,
  unique (user_id, kind)
);

create table public.blocks (
  blocker_id text not null references public.profiles (id) on delete cascade,
  blocked_id text not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.referrals (
  id text primary key default gen_random_uuid()::text,
  referrer_id text not null references public.profiles (id) on delete cascade,
  user_id text references public.profiles (id) on delete set null,
  email text check (email is null or char_length(email) <= 120),
  created_at timestamptz not null default now(),
  unique (referrer_id, email)
);

-- Businesses ------------------------------------------------------------------
create table public.partners (
  id text primary key default gen_random_uuid()::text,
  owner_id text not null unique references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 500),
  kind text not null,
  location text not null,
  address text not null,
  image text not null default 'kitchen',
  about text not null,
  phone text not null default '',
  email text not null default '',
  status text not null default 'none' check (status in ('none', 'review', 'verified', 'failed')),
  documents jsonb not null default '[]'::jsonb,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.meal_options (
  id text primary key default gen_random_uuid()::text,
  partner_id text not null references public.partners (id) on delete cascade,
  title text not null,
  price integer not null check (price > 0),
  image text not null default '',
  description text not null default '',
  is_demo boolean not null default false
);

-- One shared table for all five listing types ---------------------------------
create table public.listings (
  id text primary key default gen_random_uuid()::text,
  type text not null check (type in ('request', 'give', 'barter', 'deal', 'meal')),
  owner_id text not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 90),
  description text not null check (char_length(description) between 1 and 1500),
  category text not null references public.categories (name) on update cascade,
  location text not null check (char_length(location) between 1 and 80),
  images text[] not null default '{}' check (cardinality(images) <= 3),
  allergens text not null default '',
  storage text not null default '',
  condition text not null default '',
  prepared_at text not null default '',
  use_by text not null default '',
  target integer check (target is null or target > 0),
  details text not null default '',
  quantity integer check (quantity is null or quantity > 0),
  quantity_text text,
  unit text not null default 'portion',
  deadline timestamptz,
  pickup text not null default '',
  original_price integer,
  price integer,
  reserve_by timestamptz,
  collect_by timestamptz,
  wants text,
  partner_id text references public.partners (id) on delete set null,
  option_id text references public.meal_options (id) on delete set null,
  message text not null default '',
  paid_with text,
  hidden boolean not null default false,
  held boolean not null default false,
  closed boolean not null default false,
  fulfilled boolean not null default false,
  moderated boolean not null default false,
  is_demo boolean not null default false,
  demo_ttl interval,
  created_at timestamptz not null default now(),
  constraint listing_shape check (
    (type = 'request' and target is not null)
    or (type = 'give' and quantity is not null and deadline is not null)
    or (type = 'barter' and quantity_text is not null and wants is not null)
    or (type = 'deal' and quantity is not null and price is not null and original_price is not null
        and price < original_price and reserve_by is not null and collect_by is not null and collect_by >= reserve_by)
    or (type = 'meal' and quantity is not null and price is not null)
  )
);
create index listings_owner_idx on public.listings (owner_id);
create index listings_type_idx on public.listings (type, created_at desc);

-- Activity on listings ----------------------------------------------------------
create table public.contributions (
  id text primary key default gen_random_uuid()::text,
  listing_id text not null references public.listings (id) on delete cascade,
  user_id text not null references public.profiles (id) on delete cascade,
  amount integer not null check (amount > 0),
  message text not null default '' check (char_length(message) <= 200),
  anonymous boolean not null default false,
  method text not null default 'kapbucks',
  status text not null default 'completed' check (status in ('completed', 'refunded')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index contributions_listing_idx on public.contributions (listing_id);
create index contributions_user_idx on public.contributions (user_id);

create table public.claims (
  id text primary key default gen_random_uuid()::text,
  listing_id text not null references public.listings (id) on delete cascade,
  user_id text not null references public.profiles (id) on delete cascade,
  quantity integer not null check (quantity > 0),
  status text not null default 'claimed' check (status in ('claimed', 'collected', 'cancelled')),
  code text not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index claims_listing_idx on public.claims (listing_id);
create index claims_user_idx on public.claims (user_id);
-- One waiting claim per person per listing, enforced by the database.
create unique index claims_one_open on public.claims (listing_id, user_id) where status = 'claimed';

create table public.reservations (
  id text primary key default gen_random_uuid()::text,
  listing_id text not null references public.listings (id) on delete cascade,
  user_id text not null references public.profiles (id) on delete cascade,
  quantity integer not null check (quantity > 0),
  unit_price integer not null check (unit_price > 0),
  payment text not null check (payment in ('pickup', 'kapbucks')),
  status text not null default 'reserved' check (status in ('reserved', 'collected', 'cancelled', 'expired')),
  ready boolean not null default false,
  code text not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index reservations_listing_idx on public.reservations (listing_id);
create index reservations_user_idx on public.reservations (user_id);

create table public.meal_claims (
  id text primary key default gen_random_uuid()::text,
  listing_id text not null references public.listings (id) on delete cascade,
  user_id text not null references public.profiles (id) on delete cascade,
  status text not null default 'claimed' check (status in ('claimed', 'redeemed', 'cancelled')),
  code text not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index meal_claims_listing_idx on public.meal_claims (listing_id);
-- A person can hold one unredeemed meal at a time.
create unique index meal_claims_one_open on public.meal_claims (user_id) where status = 'claimed';

create table public.proposals (
  id text primary key default gen_random_uuid()::text,
  listing_id text not null references public.listings (id) on delete cascade,
  from_id text not null references public.profiles (id) on delete cascade,
  offer text not null check (char_length(offer) between 1 and 200),
  quantity text not null check (char_length(quantity) between 1 and 60),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'cancelled', 'completed', 'expired')),
  confirmed text[] not null default '{}',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index proposals_listing_idx on public.proposals (listing_id);
create unique index proposals_one_pending on public.proposals (listing_id, from_id) where status = 'pending';
-- Only one proposal can win a trade offer.
create unique index proposals_one_winner on public.proposals (listing_id) where status in ('accepted', 'completed');

create table public.proposal_messages (
  id text primary key default gen_random_uuid()::text,
  proposal_id text not null references public.proposals (id) on delete cascade,
  user_id text not null references public.profiles (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 400),
  created_at timestamptz not null default now()
);
create index proposal_messages_idx on public.proposal_messages (proposal_id, created_at);

-- Reviews, notifications, reports ------------------------------------------------
create table public.reviews (
  id text primary key default gen_random_uuid()::text,
  by_id text not null references public.profiles (id) on delete cascade,
  about_id text not null references public.profiles (id) on delete cascade,
  ref_kind text not null check (ref_kind in ('claim', 'reservation', 'proposal', 'meal_claim', 'sample')),
  ref_id text not null,
  rating integer not null check (rating between 1 and 5),
  text text not null default '' check (char_length(text) <= 400),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  check (by_id <> about_id),
  -- One review per person per completed interaction.
  unique (by_id, ref_id)
);
create index reviews_about_idx on public.reviews (about_id);

create table public.notifications (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references public.profiles (id) on delete cascade,
  text text not null,
  link text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.reports (
  id text primary key default gen_random_uuid()::text,
  by_id text references public.profiles (id) on delete set null,
  contact text not null default '' check (char_length(contact) <= 200),
  kind text not null check (kind in ('report', 'dispute', 'problem', 'safety', 'listing', 'member', 'other')),
  target_id text not null default '',
  reason text not null check (char_length(reason) between 1 and 100),
  details text not null check (char_length(details) between 1 and 1200),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  admin_note text not null default '' check (char_length(admin_note) <= 400),
  created_at timestamptz not null default now()
);

-- Kap Bucks ---------------------------------------------------------------------
-- The balance is the sum of posted rows. Rows are written only by server functions.
create table public.kap_transactions (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references public.profiles (id) on delete cascade,
  amount integer not null check (amount <> 0),
  source text not null check (source in ('topup', 'contribution', 'redemption', 'refund', 'reversal', 'grant')),
  description text not null,
  ref_id text not null default '',
  status text not null default 'posted' check (status in ('posted', 'pending', 'reversed')),
  voucher text,
  used boolean not null default false,
  cancelled boolean not null default false,
  idem_key text unique,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index kap_transactions_user_idx on public.kap_transactions (user_id, created_at desc);

-- Provider references only. A card number or CVV never reaches this table.
create table public.payment_methods (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references public.profiles (id) on delete cascade,
  gateway text not null,
  token text not null,
  brand text not null default 'Card',
  last4 text not null check (last4 ~ '^[0-9]{4}$'),
  exp_month integer not null check (exp_month between 1 and 12),
  exp_year integer not null,
  holder text not null default '' check (char_length(holder) <= 60),
  created_at timestamptz not null default now()
);

create table public.platform_settings (
  key text primary key,
  value jsonb not null
);
insert into public.platform_settings (key, value) values ('welcome_credit', '0'::jsonb);

-- Views ---------------------------------------------------------------------------
-- These run with the owner's rights so they can total rows a visitor cannot read.
-- They expose only counts, totals and names the page already shows.
create view public.listing_stats as
select l.id as listing_id,
  coalesce(case l.type
    when 'give' then (select sum(c.quantity) from public.claims c where c.listing_id = l.id and c.status <> 'cancelled')
    when 'deal' then (select sum(r.quantity) from public.reservations r where r.listing_id = l.id and r.status in ('reserved', 'collected'))
    when 'meal' then (select count(*) from public.meal_claims m where m.listing_id = l.id and m.status <> 'cancelled')
    else 0 end, 0)::integer as taken_qty,
  coalesce(case l.type
    when 'give' then (select sum(c.quantity) from public.claims c where c.listing_id = l.id and c.status = 'claimed')
    when 'deal' then (select count(*) from public.reservations r where r.listing_id = l.id and r.status = 'reserved')
    when 'meal' then (select count(*) from public.meal_claims m where m.listing_id = l.id and m.status = 'claimed')
    else 0 end, 0)::integer as open_qty,
  coalesce((select sum(k.amount) from public.contributions k where k.listing_id = l.id and k.status = 'completed'), 0)::integer as raised,
  (select count(*) from public.contributions k where k.listing_id = l.id and k.status = 'completed')::integer as supporters,
  (select max(p.status) from public.proposals p where p.listing_id = l.id and p.status in ('accepted', 'completed')) as barter_state
from public.listings l
where (not l.hidden and not l.held) or l.owner_id = public.current_profile_id() or public.is_admin();

-- Supporter list for a request page. An anonymous supporter's id is hidden from everyone but themselves.
create view public.public_contributions as
select c.id, c.listing_id, c.amount, c.message, c.anonymous, c.status, c.created_at,
  case when c.anonymous and c.user_id is distinct from public.current_profile_id() then null else c.user_id end as user_id
from public.contributions c;

-- Participation totals for a public profile, calculated only from completed records.
create view public.profile_stats as
select p.id as user_id,
  coalesce((select sum(c.quantity) from public.claims c join public.listings l on l.id = c.listing_id where l.owner_id = p.id and c.status = 'collected'), 0)::integer as food_shared,
  (select count(*) from public.claims c join public.listings l on l.id = c.listing_id where l.owner_id = p.id and c.status = 'collected')::integer as share_events,
  coalesce((select sum(c.quantity) from public.claims c where c.user_id = p.id and c.status = 'collected'), 0)::integer as food_collected,
  (select count(*) from public.claims c where c.user_id = p.id and c.status = 'collected')::integer as collect_events,
  coalesce((select sum(r.quantity) from public.reservations r where r.user_id = p.id and r.status = 'collected'), 0)::integer as food_rescued,
  (select count(*) from public.reservations r where r.user_id = p.id and r.status = 'collected')::integer as rescue_events,
  coalesce((select sum(case when l.closed then (select count(*) from public.meal_claims m where m.listing_id = l.id and m.status <> 'cancelled') else l.quantity end)
    from public.listings l where l.owner_id = p.id and l.type = 'meal' and not l.hidden), 0)::integer as meals_sponsored,
  (select count(*) from public.proposals pr join public.listings l on l.id = pr.listing_id
    where pr.status = 'completed' and (pr.from_id = p.id or l.owner_id = p.id))::integer as trades_completed,
  coalesce((select sum(k.amount) from public.contributions k where k.user_id = p.id and k.status = 'completed'), 0)::integer as contribution_total,
  (select count(*) from public.contributions k where k.user_id = p.id and k.status = 'completed')::integer as contribution_count,
  (select count(*) from public.reviews rv where rv.by_id = p.id)::integer as review_count,
  (select count(distinct x.other) from (
      select c.user_id as other from public.claims c join public.listings l on l.id = c.listing_id where l.owner_id = p.id and c.status = 'collected'
      union select case when pr.from_id = p.id then l.owner_id else pr.from_id end from public.proposals pr join public.listings l on l.id = pr.listing_id
        where pr.status = 'completed' and (pr.from_id = p.id or l.owner_id = p.id)
      union select l.owner_id from public.contributions k join public.listings l on l.id = k.listing_id where k.user_id = p.id and k.status = 'completed'
      union select m.user_id from public.meal_claims m join public.listings l on l.id = m.listing_id where l.owner_id = p.id and m.status = 'redeemed'
    ) x)::integer as people_reached
from public.profiles p;
