# b720: Global Seller is live

Gita, 30 Dec 2026, 12:46 PM IST: "Push global seller live." The role built in b712, now in the live app too. Nothing about it changed.

- [ ] Live: ☰ › 👥 People › ＋ Add a role offers **Global Seller**, under Logistics.
- [ ] Live, for a Global Seller: Sell and Pre-order at Global Level, a Sales Log of only their own sales, My sales and My cash,
      ⇄ Transfer Stock between any places; no totals, costs, Cash Tracker or anyone else's sale amounts there.
- [ ] Everyone else's Global Level is as it was.

Two faults found in the current live version while testing, both fixed here, live and practice:

- [ ] A Seller or Regional Seller can change or delete only their own sales again. b718 had switched the server's check off; the page
      still showed Edit and Delete only on their own.
- [ ] The Sales Log's Year filter (practice only) no longer shows on live, where it ran past the edge of the box on phones.

By hand, after merging: give the person Global Seller and take away All Sales, which shows the sales money.

Tests: test/globalseller712.js and test/browser-globalseller712.js, now run as live (PRACTICE=1 for practice). Not tried on a real phone.
