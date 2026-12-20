# b499 — Re-open fully, type-the-name Close, auto-close rules and notices (Gita, 20 Dec 2026, 12:50–1:31 PM IST)

## Live
- [ ] **Re-open opens fully.** Re-opening an event also re-opens its region and its season if those are closed
      (only their own rows; the region's other events stay closed). It is back in every search, Transfer Stock
      included, and selling/stock work again. Real case: The Manor (UK region, closed 20 Oct) and Italy, both in
      Europe Tour '26 (season closed 20 Oct). Re-opening a region re-opens its season too. Undo (↶) takes it all back.
      See: open the closed event › ↺ Reopen Event, then Transfer Stock › search for it.
      Note: The Manor and Italy are still hidden on live until one of them is re-opened again after this merge
      (that re-opens UK and Europe Tour '26).
- [ ] **Close is just the button + the name.** Close Event / Close Region opens one box: "Type <name> to close this event".
      No count, no checklist, no Save progress. A wrong name is refused. (Outstanding payments/pre-orders still show a
      one-line warning, as before.)
- [ ] **No closing checklists anywhere** (Close Season shows only its two status lines, no tick boxes).

## Practice only (App Developers and you)
- [ ] **Auto-close only when NOTHING is pending**: no books on the shelf or on the way, no payments owed, no money gaps
      to reconcile, no pre-orders to deliver, no open stock requests or cash handovers, and (new) no change still owed back.
- [ ] **A notice to the leads** when a place closes by itself: event → Event Lead and higher; region → Regional Lead and
      higher (Season Lead, Universal). 🔔 › On your To Do › 🔒 Closed by itself, with **Approve** and **Re-open**.
- [ ] **Seasons close by themselves too** (Gita, 1:31 PM IST): once every region in it is closed and no books are left
      in it (Close Season's own two rules). Never Global Level. The Season Lead and higher get the notice.
- [ ] **Re-opened = closed by hand only from then on**: the app never closes that place (event, region or season) by itself again.

Checked: node test/run-all.js passes except test/appup483.js's write count, which also fails on main (it flips between 3 and 4).
New test/reopen499.js (28 checks). Browser: Close windows (event, region) at 390 px and 1150 px, no overflow;
wrong name refused, right name closes; a reopened event in a closed region and season shows up in Transfer Stock
afterwards; the bell's Closed by itself notice with Approve/Re-open at 390 px and 1150 px, no overflow; Approve clears it.
Not tested: a real email or phone push for the notice.

Manual: merge the PR (the server redeploys by itself), then hard-refresh live and practice.
