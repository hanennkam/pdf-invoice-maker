# Invoice App — D1 Migration Setup

## 0. Copy in your existing frontend files
Move your current `index.html`, `style.css`, `app.js` (or whatever they're named)
into the `public/` folder here, alongside `storage.js`.

In your `app.js`, replace any direct `localStorage.getItem(...)` /
`localStorage.setItem(...)` invoice logic with calls to the functions in
`storage.js` (`getInvoices`, `getInvoice`, `saveInvoice`, `deleteInvoice`).
These are now `async` — anywhere you call them needs `await`, and the
enclosing function needs to be `async` too.

## 1. One-time setup
```bash
npm install -g wrangler
wrangler login
```

## 2. Create the D1 database
```bash
cd invoice-d1-starter
wrangler d1 create invoice-db
```
This prints a `database_id`. Copy it into `wrangler.jsonc`, replacing
`PASTE_YOUR_DATABASE_ID_HERE`.

## 3. Apply the schema
```bash
wrangler d1 execute invoice-db --remote --file=./schema.sql
```
(Drop `--remote` if you want to test against a local D1 first with `wrangler dev`.)

## 4. Test locally (optional but recommended)
```bash
wrangler dev
```
Opens on localhost — click around, create a test invoice, confirm it persists.

## 5. Deploy
```bash
wrangler deploy
```
You'll get a URL like `invoice-app.<your-subdomain>.workers.dev`.
Bookmark it on phone, Windows, Mac — same data everywhere now.

## 6. Future updates
Whenever you change code: `wrangler deploy` again. That's it, no terminal
needed for daily invoice work after this — only when you're changing the app itself.

## Optional next step: lock it down
Right now anyone with the URL can hit your API. Since this is real business
data, consider adding **Cloudflare Access** (free for small teams, up to 50
users) — it puts an email-based login wall in front of the whole Worker with
zero code changes, just a dashboard config. Worth doing before this goes into
daily team use. Ask if you want a walkthrough for this part.
