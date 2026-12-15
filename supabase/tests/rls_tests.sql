-- KAPRIKA database tests. Run in the Supabase SQL editor or with psql as the postgres role,
-- AFTER the three migrations and seed.sql. Everything runs in one transaction that is rolled back.
-- STATUS: written but NOT executed by the author (no Postgres was available in the build sandbox).
-- Expect to adjust the auth.users insert if your Supabase version requires extra columns.
-- Each failed expectation raises an exception that names the check.
begin;

create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create or replace function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end $$;

create or replace function pg_temp.as_root() returns void language plpgsql as $$
begin execute 'reset role'; end $$;

-- expect_error(statement, fragment): the statement must fail with a message containing the fragment.
create or replace function pg_temp.expect_error(stmt text, fragment text) returns void language plpgsql as $$
declare failed boolean := false;
begin
  begin
    execute stmt;
  exception when others then
    failed := true;
    if sqlerrm not ilike '%' || fragment || '%' then
      raise exception 'CHECK FAILED: wrong error for [%]. Wanted [%], got [%]', stmt, fragment, sqlerrm;
    end if;
  end;
  if not failed then raise exception 'CHECK FAILED: expected an error for [%]', stmt; end if;
end $$;

create or replace function pg_temp.expect(cond boolean, label text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'CHECK FAILED: %', label; end if; end $$;

-- Three members (the on_auth_user_created trigger creates their profiles) ---------------------
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-0000-0000-0000000000a1', 'a@test.dev', '{"full_name":"Test A"}', 'authenticated', 'authenticated'),
       ('00000000-0000-0000-0000-0000000000b1', 'b@test.dev', '{"full_name":"Test B"}', 'authenticated', 'authenticated'),
       ('00000000-0000-0000-0000-0000000000c1', 'c@test.dev', '{"full_name":"Test C"}', 'authenticated', 'authenticated');
select pg_temp.expect((select count(*) from public.profiles where auth_id::text like '00000000-0000-0000-0000-0000000000%') = 3, 'signup trigger creates profiles');
select pg_temp.expect((select count(*) from public.profile_private where email in ('a@test.dev','b@test.dev','c@test.dev')) = 3, 'signup trigger creates private rows');
update public.profiles set is_admin = true where auth_id = '00000000-0000-0000-0000-0000000000c1';   -- C is the moderator

-- Privacy and column protection ----------------------------------------------------------------
select pg_temp.as_anon();
select pg_temp.expect((select count(*) from public.listings) > 0, 'visitors can read sample listings');
select pg_temp.expect((select count(*) from public.public_contributions where anonymous and user_id is not null) = 0, 'anonymous supporters stay masked');
select pg_temp.expect_error('select * from public.profile_private', 'permission denied');
select pg_temp.expect_error('select auth_id from public.profiles', 'permission denied');
select pg_temp.expect_error('select * from public.kap_transactions', 'permission denied');
select pg_temp.expect_error($$select public.claim_food('l_g3', 1)$$, 'permission denied');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_error($$update public.profiles set is_admin = true where auth_id = auth.uid()$$, 'permission denied');
select pg_temp.expect_error($$update public.profiles set identity_verified = true where auth_id = auth.uid()$$, 'permission denied');
update public.profiles set bio = 'hello' where auth_id = auth.uid();
select pg_temp.expect((select bio from public.profiles where auth_id = auth.uid()) = 'hello', 'members edit their own bio');
update public.profiles set bio = 'hacked' where auth_id <> auth.uid();
select pg_temp.expect((select count(*) from public.profiles where bio = 'hacked') = 0, 'members cannot edit other profiles');
select pg_temp.expect_error($$insert into public.kap_transactions (id, user_id, amount, source, description) values ('x','x',100,'grant','x')$$, 'permission denied');
select pg_temp.expect_error($$update public.kap_transactions set amount = 1$$, 'permission denied');
select pg_temp.expect_error($$select public.admin_grant_kap_bucks('x', 100, '')$$, 'moderator');
select pg_temp.expect_error($$select public.credit_from_payment('x', 100, 'p', 'r')$$, 'permission denied');
select pg_temp.expect_error($$select public.contribute('l_r1', 1000, 'card', '', false)$$, 'not connected');
select pg_temp.expect_error($$select public.contribute('l_r1', 1000, 'kapbucks', '', false)$$, 'Not enough');

-- Kap Bucks integrity: only an administrator can grant, every change has a ledger row --------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select public.admin_grant_kap_bucks((select id from public.profiles where auth_id = '00000000-0000-0000-0000-0000000000a1'), 5000, 'test');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect((select coalesce(sum(amount), 0) from public.kap_transactions where status = 'posted') = 5000, 'grant is in the owner ledger');
select public.contribute('l_r1', 3000, 'kapbucks', 'test', false);
select pg_temp.expect((select coalesce(sum(amount), 0) from public.kap_transactions where status = 'posted') = 2000, 'contribution debits the ledger');
select pg_temp.expect_error($$select public.contribute('l_r1', 3000, 'kapbucks', '', false)$$, 'Not enough');
select pg_temp.expect((select coalesce(sum(amount), 0) from public.kap_transactions where status = 'posted') = 2000, 'failed contribution changes nothing');
select pg_temp.as_root();
select pg_temp.expect_error($$update public.kap_transactions set amount = 1$$, 'cannot be edited');
select pg_temp.expect_error($$delete from public.kap_transactions$$, 'cannot be deleted');

-- Claims: no overselling, no duplicate claims -------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select public.claim_food('l_g3', 5);                       -- listing has 8
select pg_temp.expect_error($$select public.claim_food('l_g3', 1)$$, 'already');   -- one open claim each
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_error($$select public.claim_food('l_g3', 4)$$, 'left');       -- only 3 remain
select public.claim_food('l_g3', 3);
select pg_temp.as_root();
select pg_temp.expect((select taken_qty from public.listing_stats where listing_id = 'l_g3') = 8, 'stats count every held unit');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect_error($$select public.claim_food('l_g3', 1)$$, 'left');       -- fully taken

-- Reviews: only after a completed interaction, only participants, only once ---------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_error(format($$select public.leave_review(%L, 5, '')$$, (select id from public.claims where listing_id = 'l_g3' and user_id = (select id from public.profiles where auth_id = '00000000-0000-0000-0000-0000000000a1'))), 'completed');
select public.confirm_claim((select id from public.claims where listing_id = 'l_g3' and user_id = (select id from public.profiles where auth_id = '00000000-0000-0000-0000-0000000000a1')));
select public.leave_review((select id from public.claims where listing_id = 'l_g3' and user_id = (select id from public.profiles where auth_id = '00000000-0000-0000-0000-0000000000a1')), 5, 'great');
select pg_temp.expect_error(format($$select public.leave_review(%L, 4, '')$$, (select id from public.claims where listing_id = 'l_g3' and user_id = (select id from public.profiles where auth_id = '00000000-0000-0000-0000-0000000000a1'))), 'already reviewed');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect_error(format($$select public.leave_review(%L, 5, '')$$, (select id from public.claims where listing_id = 'l_g3' and user_id = (select id from public.profiles where auth_id = '00000000-0000-0000-0000-0000000000a1'))), 'completed interactions');

-- Notifications are private -----------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect((select count(*) from public.notifications where user_id <> (select id from public.profiles where auth_id = auth.uid())) = 0, 'members only see their own notifications');
delete from public.notifications where user_id <> (select id from public.profiles where auth_id = auth.uid());

-- Listings: owners only ---------------------------------------------------------------------------------------
select pg_temp.expect_error($$select public.update_listing('l_g1', 'x', 'y', null)$$, 'owner');
select pg_temp.expect_error($$update public.listings set title = 'x'$$, 'permission denied');

-- FreshFinds: a reservation that is not collected is never rescued food ------------------------------------------
select pg_temp.as_root();
select pg_temp.expect((select coalesce(sum(food_rescued), 0) from public.profile_stats) = 0, 'no sample or open reservation counts as rescued');

select 'ALL CHECKS PASSED' as result;
rollback;
