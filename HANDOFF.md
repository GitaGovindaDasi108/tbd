# Book Sales (simple clone): handoff

Written 2 Dec 2026, 22:25 IST, for starting this project in its own chat.

## What it is

A simple book sales app for a new team (a different guru and different books), cloned in spirit from
Gita's larger "Transcendental Book Sales" app but **built fresh and kept small**. Nothing in it points at
the original app's accounts, server, Sheet or repository.

**What it does:** Regions › Events (no HQ, no seasons). Books (add one at a time or paste a list), stock
(Add Stock, ⇄ Transfer, Take Out, Undo), sales (Sell, Multiple Book Sale, ♥ Donation, "still to be paid"
with Mark paid, Edit or Delete), totals cards, Totals by Payment Type, Expenses page (filters, totals by
kind and region, CSV), People, Activity Log, Settings. Everything is in **₹ INR** and every time is in **IST**.

**Deliberately left out:** developer tools, reimbursements, Dollars Received, exchange rates, roles and
permissions, practice mode, pre-orders, uncategorized sales, offline saving, receipt photos, and
arranging the book order.

## Where it lives (the new team's own accounts)

| Part | Where |
|---|---|
| Code (GitHub, public) | https://github.com/GirirajaSwamiBooks/books |
| The app (GitHub Pages) | https://girirajaswamibooks.github.io/books/ |
| Server + records (Cloudflare Worker "book-sales", SQLite Durable Object) | `https://book-sales.<subdomain>.workers.dev` (see Cloudflare › Workers & Pages) |
| Sign-in (Google Cloud project "Book Sales", OAuth Web client) | origin `https://girirajaswamibooks.github.io` |
| Spreadsheet copy (Google Sheet + Apps Script) | not set up yet |

The same code is also kept on branch `claude/project-thread-xkh0rj` of `GitaGovindaDasi108/tbd`.
That branch is a backup only and must never be merged into the original app. The files are also in
the zip `book-sales.zip`.

## How it works

- `public/`: the screens (`index.html` holds every screen; `config.js` holds `SERVER_URL` and the two
  header picture names). Deployed to GitHub Pages.
- `server/app.js`: every rule and action (`ACTIONS`) and the record types (`TABS`). Records are stored
  as JSON rows, so adding a type or a field needs no database change.
- `server/worker.js`: the Cloudflare front door. It checks Google sign-in tokens (`server/auth.js`),
  passes `verified {email, name}` to the rules, and sends everything through one Durable Object
  (`server/store.js`), so saves never clash and each action is all-or-nothing. It answers app requests
  at `/api` (or any POST).
- **Sign-in:** Google only. The People list holds the allowed Google emails, and everyone on it has full
  access. The first Google account to sign in sets up the app. `GOOGLE_CLIENT_ID` is set in `wrangler.toml [vars]`.
- **Spreadsheet:** `google/Code.gs` goes in a Google Sheet's Apps Script. It has `APP_ADDRESS` (the
  Cloudflare address) and `LINK_CODE` (from app › Settings › Google Spreadsheet). It runs `start` once,
  then pulls `sheetExport` every minute and redraws the tabs Summary, Sales, Expenses, Stock on Hand,
  Stock Moves, Books, Regions & Events, People and Activity Log. These tabs are defined in
  `sheetTables_()` in `server/app.js`.
- **Deploy:** `.github/workflows/deploy.yml` (a visible copy is `deploy-workflow.yml.txt`). Every push to
  main deploys the server to Cloudflare (repo secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`)
  and `public/` to Pages (Settings › Pages › Source: GitHub Actions).
- **Tests:** `npm test` runs `test/server.js` (59 checks), `test/google.cjs` and `test/browser.js` (every
  screen on phone and computer; needs Playwright). Running `REAL=http://127.0.0.1:8787 node test/browser.js`
  against `wrangler dev` passed.
- `SETUP.md` is the step-by-step setup guide, and `DEVELOPING.md` explains how to add features.

## Decisions Gita made (2 Dec 2026)

1. Only Regions and Events, no developer tools, Finance = expenses only, INR only.
2. Simple access: everyone signed in can do everything.
3. A fresh start: new guru, new books, no data copied. Guru pictures are neutral placeholders until she sends new ones.
4. The new team owns new accounts: Google, GitHub and Cloudflare.
5. **On Cloudflare**, like the current app.
6. **Still gives spreadsheets to Google**, like the current app.
7. **Google sign-in**, like the current app (it replaced the earlier name + password logins).
8. **The app's address is on GitHub** (github.io), like the current app. Cloudflare is the server only.
9. Easy to expand later.

## Setup progress (as of 2 Dec, 22:25 IST)

- ✅ Cloudflare account, API token and Account ID; both secrets added in GitHub.
- ✅ Repo `GirirajaSwamiBooks/books` made public, files uploaded, deploy workflow added.
- ✅ Both deploy jobs green: *Server on Cloudflare* and *Screens on GitHub Pages*.
- ✅ `public/config.js` SERVER_URL points at the Cloudflare server. The app showed "Google sign-in isn't set up yet".
- ✅ Google Cloud project made, branding filled in, app **published** (privacy page link `…/books/privacy.html`).
- ⏳ **Next:** create the OAuth client (Web application, origin `https://girirajaswamibooks.github.io`), paste
  its Client ID into `wrangler.toml` `GOOGLE_CLIENT_ID`, commit, then Gita signs in first.
- ⏳ Check that `public/privacy.html` is uploaded to the repo (the published branding links to it).
- ⏳ Optional: upload the newer `public/index.html` and `server/worker.js` (they accept SERVER_URL with or without `/api`).
- ⏳ Spreadsheet: SETUP.md Part E.
- ⏳ First use: books, regions and events, stock, people (SETUP.md Part D).
- ⏳ Real header pictures: upload them to `public/` and set their names in `config.js`.

## Known small items

- GitHub shows a warning that "Node.js 20 is deprecated" on the action versions. It's harmless. Bump the
  versions next time the workflow changes.
- The repo is named `books` rather than `book-sales`, so the examples in SETUP.md stand in for it.

## Working rules carried over from Gita's main project

- Give every time in **IST**.
- Lead with the result. End every finished piece of work with a recap she can check item by item
  (what changed, where to see it, any manual step), and say plainly what wasn't tested.
- When she needs to act, put the links last.
- Check nothing overflows on phone and desktop after every change.
- Don't make stylistic decisions without her consent.
- Big new features go behind her approval first.
