# KAPRIKA

Share the Goodness. A multi-page food marketplace: GiveAMeal, FoodGive, FoodBarter, FreshFinds, MealOnMe and Kap Bucks. Plain HTML, CSS and JavaScript modules, no frameworks.

## Run locally

Modules need a web server (they do not load from `file://`):

    node tools/serve.mjs        # then open http://localhost:4173

Any static server also works. Node 18 or newer.

## Structure

- Pages: root (`index.html`, `explore.html`, `listing.html`, auth pages), `features/`, `create/`, `app/` (signed in), `partner/` (business), `support/`, `admin/` (moderation).
- `assets/css`: base, layout, components, pages. Shared CSS variables are in `base.css`.
- `assets/js/core`: storage (the only file touching localStorage), store, seed data, auth, config.
- `assets/js/domain`: one module per area (listings, requests, foodgive, barter, freshfinds, meals, wallet, reviews, impact, safety, users).
- `assets/js/ui`: shared header and footer, cards, forms, checkout, page bootstrap.
- `assets/js/pages`: one script per group of pages.
- `supabase/`: `migrations/` (schema, functions, security), `seed.sql`, `tests/`, `functions/payment-webhook`, `setup.md`. `tools/`: server, env builder, seed generator, photo downloader.

## Access control

Visitors can open only the landing page (with a short selection of listings), the sign up, sign in and recovery pages, and the About, How it works, Trust and safety, Help, Contact, Privacy and Terms pages. Everything else, including every feature page, listing detail, member and partner page, redirects to sign in and returns the person to the page they asked for afterwards. This check runs in the browser, so for production it must also be enforced by a server.

## Payments

Two modes. **Local mode** simulates payments (card form with validation, bank transfer, USSD, Kap Bucks) so every flow can be tried; no money moves. **Supabase mode** is honest about what is connected: only Kap Bucks (spent from the server side ledger) and pay at pickup work. Card, bank transfer, USSD and crypto are shown as "Payment provider pending", the database refuses them, and no Kap Bucks are ever credited from the browser.

- Payment methods are managed inside Add Kap Bucks and the checkout step, not on a separate page. Only a token and a summary (card type, last four digits, expiry, name) can be saved, never a number or CVV.
- `assets/js/core/payment-gateway.js` is the place to connect a provider's hosted fields. Crediting happens only in `supabase/functions/payment-webhook` (a template), which verifies the provider signature and calls the service role only function `credit_from_payment`.
- Cryptocurrency is a non functional preview (`core/payments-config.js`) and never creates a transaction.

## Accounts

**Local mode (default with no Supabase values).** Accounts live in the browser. Sample sign ins, password `Kaprika123`: `ada@kaprika.local`, `tunde@kaprika.local`, `emeka@kaprika.local`, `nkechi@kaprika.local` (business), `admin@kaprika.local` (moderator).

**Supabase mode.** Copy `.env.example` to `.env`, fill the project URL and publishable key, run `node tools/build-env.mjs`, and follow `supabase/setup.md`. Sign up, sign in, sign out, refresh, email verification, password reset, profile edits and protected routes use Supabase Auth and the database. Identity comes from the verified session and `profiles.auth_id`, never from browser storage or editable metadata. The sample members cannot sign in. Moderators are set in the database (`profiles.is_admin`), never in the browser.

## Data layer and reset

**Local mode:** all data is one document in localStorage (`kaprika:data`), changed only through `transact()`. Reset: Profile and settings, "Reset sample data".

**Supabase mode:** the database is the source of truth. On each page `core/sync.js` loads what the member may see (Row Level Security decides) into the same in memory shape the pages already read, and every change goes through a secured database function (`domain/remote-ops.js`) that checks ownership, quantities and balances inside a transaction. The browser never edits balances, claims or review records directly. Counts such as quantity taken and amount raised come from the `listing_stats` view.

## Sample content

The sample members, listings, offers, deals, partners, requests, contributions and reviews are fictional. In Supabase mode they are loaded by `supabase/seed.sql` and flagged `is_demo = true`, so they stay distinguishable. Sample members have no login. No sample claims, reservations, trades, ledger entries or notifications are seeded, so sample content never holds real inventory or affects a real balance, and rescued food and impact figures come only from confirmed activity. Sample listing deadlines roll forward with `demo_refresh()` so the site stays populated.

## Simulated money

Only in local mode: GiveAMeal contributions, adding Kap Bucks, meal sponsorships, FreshFinds payment and redemption are simulated and the checkout says so. In Supabase mode nothing is simulated: Kap Bucks come only from administrator grants or a provider verified webhook.

## Known limits

- The SQL migrations and `supabase/tests/rls_tests.sql` were written without access to a running Postgres and have not been executed by the author. Run the tests on a fresh Supabase project before relying on them.
- No payment provider is connected. The webhook is a template.
- Local mode is per browser and not secure against a determined user. Use Supabase mode for real members.
- Verification in local mode records file names only; Supabase mode stores documents in a private bucket.
- Terms and privacy pages are plain drafts that need legal review.

## Production integration

Needed: a database with row level security (users, listings, contributions, transactions, claims, reservations, proposals, reviews, reports, notifications); an append only ledger with server side balance checks; a licensed payment provider with webhooks; server side moderation roles; file storage for photos and verification documents; email and push notifications; scheduled jobs for expiry. The domain modules map to these tables and are the place to swap in API calls.

## Images

See `ASSET-SOURCES.md`.

## Landing page, footer and mobile

- **Hero and carousel.** Ten photos travel along an arch under the hero (`marquee()` in `assets/js/pages/site.js`, styles in `pages.css`). Each tile moves sideways at a steady speed and is placed on the curve from its distance to the centre, so it tilts and drops toward the sides. Positions wrap around the loop, so the movement never jumps. There are no arrows or dots. Speed and curve depth are set in `measure()`. Motion stops when the visitor prefers reduced motion. Change the photos by editing the `MARQUEE` list.
- **Phone demo.** The phone on the landing page plays `assets/media/kaprika-demo.mp4` (with a `.webm` fallback and `demo-poster.jpg`). It is a real recording of the site on a phone sized screen. To record it again, serve the site (`node tools/serve.mjs 4173`), install Playwright and ffmpeg, and run `node tools/record-demo.mjs`. Run it on a machine that can load the photo host, so real photos appear in the video.
- **Footer.** The original five column footer (Discover, Take part, KAPRIKA, Support, with Terms and Privacy at the bottom). Community stays removed.
- **Social links.** Set each profile address in `assets/js/core/social.js`. While a `url` is empty the logo is shown without a link, so no made up account is ever linked. The logos are drawn in black.
- **Mobile menu.** Visitors see two buttons and a few public links. Members see Start sharing, Search, Dashboard, Kap Bucks and Notifications, with Explore, My account and About KAPRIKA in collapsible groups.
- **Listing pages on phones.** The action panel sits directly under the photos.
