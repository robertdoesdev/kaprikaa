-- Proposed Supabase (Postgres) schema. Enable RLS on every table.
create type user_role as enum ('member','partner','moderator','admin');
create table profiles(id uuid primary key references auth.users, name text, bio text, avatar_url text, area text, role user_role default 'member', email_verified bool default false, phone text, phone_verified bool default false, created_at timestamptz default now());
create table categories(id serial primary key, name text unique);
create table partners(id uuid primary key default gen_random_uuid(), owner_id uuid references profiles, name text, reg_no text, address text, status text default 'pending', verified_at timestamptz);
create table food_listings(id uuid primary key default gen_random_uuid(), owner_id uuid references profiles, category_id int references categories, title text, qty int, photo_url text, area text, pickup_window text, status text default 'available');
create table food_claims(id uuid primary key default gen_random_uuid(), listing_id uuid references food_listings, claimer_id uuid references profiles, status text default 'claimed', collected_at timestamptz);
create table food_requests(id uuid primary key default gen_random_uuid(), requester_id uuid references profiles, title text, story text, goal_cents int, funded_cents int default 0, status text default 'open');
create table contributions(id uuid primary key default gen_random_uuid(), request_id uuid references food_requests, donor_id uuid references profiles, amount_cents int, payment_ref text, status text default 'pending');
create table food_trades(id uuid primary key default gen_random_uuid(), offerer_id uuid references profiles, offer text, want text, proposer_id uuid references profiles, proposal text, status text default 'open', confirmed_at timestamptz);
create table fresh_deals(id uuid primary key default gen_random_uuid(), seller_id uuid references profiles, partner_id uuid references partners, title text, orig_cents int, price_cents int, qty int, window_start timestamptz, window_end timestamptz, status text default 'live');
create table reservations(id uuid primary key default gen_random_uuid(), deal_id uuid references fresh_deals, buyer_id uuid references profiles, qty int, status text default 'reserved');
create table sponsorships(id uuid primary key default gen_random_uuid(), sponsor_id uuid references profiles, partner_id uuid references partners, meals int, claimed_by uuid references profiles, status text default 'available');
create table kapbucks_accounts(user_id uuid primary key references profiles, balance_cents bigint default 0 check (balance_cents>=0));
create table kapbucks_transactions(id uuid primary key default gen_random_uuid(), user_id uuid references profiles, type text check (type in ('add','give','receive','redeem','reverse')), amount_cents int, partner_id uuid references partners, status text default 'pending', payment_ref text, created_at timestamptz default now());
create table streaks(user_id uuid primary key references profiles, current int default 0, longest int default 0, last_action date);
create table impact_points_ledger(id uuid primary key default gen_random_uuid(), user_id uuid references profiles, points int, reason text, created_at timestamptz default now()); -- separate from Kap Bucks
create table badges(id serial primary key, name text, rule text);
create table user_badges(user_id uuid references profiles, badge_id int references badges, earned_at timestamptz default now(), primary key(user_id,badge_id));
create table notifications(id uuid primary key default gen_random_uuid(), user_id uuid references profiles, body text, link text, read bool default false, created_at timestamptz default now());
create table reviews(id uuid primary key default gen_random_uuid(), author_id uuid references profiles, target_type text, target_id uuid, rating int check (rating between 1 and 5), body text);
create table reports(id uuid primary key default gen_random_uuid(), reporter_id uuid references profiles, type text, ref text, details text, status text default 'open', resolved_by uuid references profiles);
create table invitations(id uuid primary key default gen_random_uuid(), inviter_id uuid references profiles, email text, accepted bool default false);
create table media(id uuid primary key default gen_random_uuid(), owner_id uuid references profiles, bucket text, path text); -- Supabase Storage
-- Kap Bucks writes must go through server-side functions or webhooks from the payment provider, never the client.
n