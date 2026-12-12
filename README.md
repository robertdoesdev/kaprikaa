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
- `supabase/`: auth setup notes. `tools/`: server, env builder, photo downloader.

## Access control

Visitors can open only the landing page (with a short selection of listings), the sign up, sign in and recovery pages, and the About, How it works, Trust and safety, Help, Contact, Privacy and Terms pages. Everything else, including every feature page, listing detail, member and partner page, redirects to sign in and returns the person to the page they asked for afterwards. This check runs in the browser, so for production it must also be enforced by a server.

## Payments

All payments are simulated. In checkout the methods are debit card, bank transfer, USSD, cryptocurrency (preview only) and Kap Bucks.

- Cards: entered in a form with validation (Luhn, expiry, security code). Only a token and a summary (card type, last four digits, expiry, name) can be saved, never the number or CVV. Manage them at Kap Bucks, Payment methods.
- `assets/js/core/payment-gateway.js` is the one place to connect a real provider. Production should use the provider's hosted fields so raw card data never reaches this app.
- Cryptocurrency: shows supported coins, planned exchanges and providers, and instructions, driven by `assets/js/core/payments-config.js`. It is a non functional preview: it cannot be selected to complete a payment and never creates a transaction. It stays disabled until a gateway adapter provides `createCryptoCharge` and `crypto.live` is set to true.

## Accounts

**Local mode (default).** With no Supabase values, accounts live in the browser so every feature can be tried. Sample sign ins, password `Kaprika123`: `ada@kaprika.local`, `tunde@kaprika.local`, `emeka@kaprika.local`, `nkechi@kaprika.local` (business), `admin@kaprika.local` (moderator). Passwords for new accounts are hashed with PBKDF2. This is for development, not secure authentication. Password reset shows its code on screen because there is no email.

**Supabase Auth.** See `supabase/setup.md`. Copy `.env.example` to `.env`, then run `node tools/build-env.mjs`. Sign up, sign in, sign out, session refresh, email verification and password recovery use Supabase. Only the public anon or publishable key is used; secret and service role keys are rejected. Set `ADMIN_EMAILS` to give confirmed accounts moderator tools (a client side convenience only).

## Data layer and reset

All marketplace data is one document in localStorage (`kaprika:data`), changed only through `transact()` in `core/store.js`, so a failed action saves nothing. Kap Bucks balances are always calculated from the transaction history; no form can edit a balance. Listing statuses and impact are calculated from records. Data persists across reloads.

Reset to the original sample content: Settings, "Reset sample data" (or the same button in Moderation). Clearing site data does the same.

## Sample content

Listings, members, partners, reviews, transactions and notifications that ship with the site are fictional sample records. Impact figures are calculated from records and are not real platform statistics.

## Simulated money

Simulated, no real money moves and no card or bank details are collected: GiveAMeal contributions, adding Kap Bucks, meal sponsorships, FreshFinds payment, and redemption at partners. The checkout screens say so in the review step.

## Known limits

- Everything is per browser. Members on different devices do not see each other's activity.
- Moderator checks, balances and ownership rules run in the browser and can be bypassed by a determined user.
- Verification uploads record file names only.
- Uploaded photos are resized and stored in localStorage, which is limited to a few MB.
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
