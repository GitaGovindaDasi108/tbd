# b493: Search titles, Multiple Destinations, page counters, Transfer Stock in the Books menu (practice)

Gita, 20 Dec 2026, 9:42 AM IST. All practice only (`PRACTICE_NEW`: App Developers in practice; trainees and live don't see it).

- [ ] **Add Stock › Search titles** (Gita chose "One search box above the titles"): a box above the titles table. Type a title or a language ("gita russian") and pick: it goes on a line with its language already chosen. A title already on a line is greyed out. Each line's own drop-down still searches as before.
- [ ] **Add Stock › ＋ Multiple Destinations**, directly under "Destination for Books". It opens the multiple destinations pages and brings along what you already filled in (Coming From, the destination, the titles and their numbers) as Destination 1.
  - Page 1: Coming From, then each destination with its own place, Search titles, titles and copies, and totals. "＋ Add destination" adds another; ✕ takes one off.
  - One page per destination: "Where are the books right now?" (already there / not there yet), and for "not there yet" the courier (Devotee or Shipping Company), WhatsApp number, expected arrival, receiving devotee, tracking, note.
  - Last page: **Review and submit**: each destination with how the books travel, the titles and copies, totals, and "Change" to go back to that page. Nothing is saved until Submit.
  - Each destination is saved exactly as a single Add Stock saves it (one stock change or one shipment in transit), so it shows in the Activity Log and undoes the same way. No extra Cloudflare rows.
- [ ] **"Page 1 of 4"** on every protocol with several pages: Multiple Destinations, Reconcile (Page 1 of 3…), and Transfer Stock when it has its second page for couriers (Page 1 of 2 / 2 of 2).
- [ ] **Transfer Stock back in the Books menu**, and still on the first section's heading where it is now.

Left out of Multiple Destinations for now (ask if wanted): the printing-cost and shipping-cost questions, packing in boxes, and "＋ A new book…" on a line. Single Add Stock still has all of these.

Manual steps: merge, then hard-refresh the practice app.

Tests: `node test/browser-b493.js` at 390 px and 1150 px in practice (58 checks: search, all four pages, errors, review, Submit adds 7 to the shelf and sends 5 in transit, Reconcile pages, menu, nothing spills) and `LIVE=1` (8 checks: none of it shows on live). `node test/run-all.js` all clear; `browser-b490.js` 32 pass. `browser-addstock.js` stops at the same step on main too (it predates this). Not tested: Transfer Stock's "Page 1 of 2" was checked as present, not driven through a real two-page transfer; not tried on a real phone.
