# Supabase authentication setup

1. Create a project at https://supabase.com.
2. In Authentication, enable the Email provider. Email confirmation may be on or off.
3. In Authentication, URL Configuration, set the Site URL to where the site runs (for local use `http://localhost:4173`) and add these redirect URLs:
   - `http://localhost:4173/verify-email.html`
   - `http://localhost:4173/reset-password.html`
   - the same two paths on your live domain
4. Copy the Project URL and the publishable (or anon) key from the project's API settings.
5. Copy `.env.example` to `.env` and paste both values.
6. Run `node tools/build-env.mjs`, then `node tools/serve.mjs`.

The default email templates work. Links return to the site with a token in the address fragment, which the two pages above read.

Never use the service role or secret key. The build script and the app both reject it.

`schema.sql` is intentionally empty because no database tables are needed.

## Local mode

With no Supabase values, the site uses accounts kept in the browser so every feature can be tried. Passwords are hashed with PBKDF2. This is a development convenience, not secure authentication.
