# b641: the new Reconcile everywhere (practice only)

Gita, 27 Dec 2026, 4:52 PM IST: "I'm still getting the old reconcile protocol in some places in practice. The new transfer books style
protocol should be everywhere, even when there are no managers assigned. Cash and Digital Payment can be on the same page when there
are no managers."

- [ ] Region › Reconcile (its warehouse): the Transfer Stock table, Records / Counted / Diff. The books stay in the warehouse, so nothing
      asks where they go, who carries them or what shipping cost. Then Money, then Check and Confirm.
- [ ] A place already counted: a Books page (who counted, what was sent, what is missing, with Edit reconciliation and Recount), then
      Money, then Check and Confirm. "Count the Books Again" (warehouse) or "Count the Books Still Here" (event) opens the table.
- [ ] A closed event opens on the same pages. The inventory team, who see no money, get one Books page with Done.
- [ ] Nobody in charge: cash and digital payments are on one Money page. Someone named for only one of them keeps their own single page.
- [ ] Live and practice: a region's warehouse that was counted can still receive books. The server refused them, as if it were a finished event.

Not changed: live screens; Global Level has no Reconcile button; a sub-warehouse's own books are not counted by a warehouse's Reconcile.
Rows written: the same as before. Going live: `RC_ALL_ON = true` in index.html.

Tests: test/browser-reconall641.js (320, 360, 390, 1280 wide; LIVE=1 for live), test/browser-rcsave627.js. Chromium at phone sizes,
not real phones.
