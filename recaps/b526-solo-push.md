# b526: Push my settings from Training Group to every Solo copy (practice)

Gita, 21 Dec 2026, Build Note. On the card she chose "Setup: wording, menu, sections, prices".

- [ ] **🎓 Training, 👥 Group:** an App Developer has 📤 Push my settings on the Training banner. It asks once, then stamps the push, which writes 1 row.
- [ ] **👤 Solo:** each Solo copy checks for a push the next time it opens. If there is one, it takes the shared copy's wording, menu order, sections, titles, prices, book weights, support categories, low-stock levels and permissions, then says "New settings from App Development are in your Solo copy". Its own sales, stock, moves and expenses stay as they were.
- Server (core.js): `soloPush` (App Developers only) and `soloSetup` (sends the setup only when it is newer than the copy's). sqlstore.js: `exportSome`/`importSome`, which read and write only those tables. solo.js: `SOLO.apply`.
- Checked:
  - New `test/solopush526.js`: a Regional Lead is refused, a push writes 1 row, no sales or stock are sent, the Solo copy gets the new wording and keeps its own sale, and asking again sends nothing. It is now part of run-all.
  - `node test/run-all.js` all clear. `browser-solo500` all ok.
