# b482: Add Stock and Transfer upgrades (practice)

Asked by Gita, 19 Dec 2026, 5:37 PM IST. Everything here is **practice only** until she says to push it live.

- [ ] **Forgiving lists.** Add Stock or Transfer Stock › "Add several titles at once": each line needs only a title, a language and a number, in any order. Spelling slips, dashes, bullets, "x5", "30 pcs" and short forms like "Eng" or "Rus" are understood. No language means English.
- [ ] **"Does this look like what you're trying to add / transfer?"** appears before anything goes in the table. Each line shows what the app understood, with a box to change the title or language and the number. Lines the app was unsure of say "Please check" (yellow); lines it could not read say "Not recognised" (red, unticked). Buttons: Cancel, Approve ticked (N), Approve all. Works for pasted lists and CSV uploads.
- [ ] **English first.** Add Stock: choosing a title picks English by itself; change the language box if needed.
- [ ] **Less space.** Add Stock and Transfer: the boxes are shorter, and in Add Stock a title and its language share one line (before: two lines). My pick, easy to change.
- [ ] **New sub-warehouse from Transfer To.** Transfer Stock › Transfer To lists "＋ New sub-warehouse" under each warehouse (Add Stock already had it). It asks the devotee's name and makes it the destination.
- [ ] **"Which Sub-Warehouse?"** Transfer everything to a warehouse that has sub-warehouses now asks which one: the warehouse itself, one of its sub-warehouses (which becomes Transfer To), or a new one. In Location Admin › Sub-Warehouse (splitting a warehouse), it asks which of the sub-warehouses on screen gets everything.

Manual step: merge the PR, then hard-refresh practice.

Tested: node test/run-all.js (all clear); new browser test test/browser-b482.js (28 checks, phone 390 px and desktop, nothing spills); test/browser-swadd480.js and test/browser-small258.js pass (small258 now approves the new review step).
Not tested: on a real phone. test/browser-addstock.js and test/browser-b334.js already fail on main the same way (old drop-down clicks), unchanged.
Not changed: live; the server (no new Cloudflare writes; a new sub-warehouse is the same one row as before). Sub-warehouses of Delhi Warehouse (Global) show in the lists only when you are at Global Level, as before.
