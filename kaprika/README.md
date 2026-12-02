# KAPRIKA front end
HTML5 + CSS3 + vanilla ES modules. No frameworks. Open `index.html` through a static server (`python3 -m http.server`). Regenerate pages with `python3 build.py` (needs css.tpl and css2.tpl).
- `build.py` regenerates all pages from page definitions (edit copy, fields and sections there). `css/style.css` holds design tokens in `:root`.
- `js/api/index.js` lists every backend operation as an integration point. Each throws `NotConnectedError` until implemented, so the UI never fakes payments, auth or balances.
- `js/api/client.js`: create the Supabase client. `js/config.js` and `.env.example`: configuration. `backend/schema.sql`: proposed schema.
- Listing, balance and history areas show empty states until data is wired in.
- `assets/`: drop real photos here and replace the three emoji hero tiles in `build.py`.
