# Supabase setup

KAPRIKA runs with no backend (local mode) until you connect a project.

## 1. Create the project and run the SQL

In the Supabase SQL editor, run these in order:.

1. `migrations/20261217000001_schema.sql` (tables, constraints, indexes, views)
2. `migrations/20261217000002_functions.sql` (secured functions and triggers)
3. `migrations/20261217000003_security.sql` (Row Level Security, grants, storage buckets)
4. `seed.sql` (the sample content, all flagged `is_demo`)
5. Optional but recommended: `tests/rls_tests.sql` on a fresh project. It rolls back and prints ALL CHECKS PASSED.

`seed.sql` is generated from `assets/js/core/seed.js` with `node tools/gen-seed-sql.mjs`.

## 2. Authentication settings

- Authentication, URL configuration: set Site URL to your site, and add `/verify-email.html` and `/reset-password.html` to Redirect URLs.
- Keep "Confirm email" on. Configure SMTP for production volume.

## 3. Connect the site

```
cp .env.example .env     # fill SUPABASE_URL and SUPABASE_ANON_KEY (publishable key only)
node tools/build-env.mjs
```

The builder refuses secret or service role keys. Never put those in the browser.

## 4. Moderators and Kap Bucks

- Make a moderator after they sign up: `update public.profiles set is_admin = true where username = 'their-username';`
- Kap Bucks are restricted credit. Grant from the Moderation screen (`admin_grant_kap_bucks`), or give every new member a starting amount: `update public.platform_settings set value = '2000'::jsonb where key = 'welcome_credit';` (default 0).
- Refresh sample listing deadlines on a schedule (Database, Cron): `select public.demo_refresh();` daily, and `select public.expire_stale();` every few minutes.

## 5. Storage

Created by migration 3: `listing-images` (public read, 5MB, jpeg/png/webp), `avatars` (public read, 2MB), `verification-docs` (private, 10MB, pdf/jpeg/png). Uploads are limited to the member's own folder (`<auth uid>/...`). Moderators open private documents through short lived signed links.

## 6. Payments (pending)

No provider is connected, so the site shows card, transfer, USSD and crypto as pending. To connect one: add its hosted checkout in `assets/js/core/payment-gateway.js`, deploy `functions/payment-webhook` with `PAYMENT_WEBHOOK_SECRET`, and only then enable the method. Kap Bucks are credited solely by that webhook through `credit_from_payment`.

## Environment variables

| Name | Where | Secret |
| --- | --- | --- |
| `SUPABASE_URL` | `.env` to `core/env.js` | no |
| `SUPABASE_ANON_KEY` (publishable) | `.env` to `core/env.js` | no |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Function runtime only | yes, never in the browser |
| `PAYMENT_WEBHOOK_SECRET` | Edge Function secret | yes |
