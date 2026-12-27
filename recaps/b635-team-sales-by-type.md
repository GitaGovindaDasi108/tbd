# b635: team sales by type of book (practice)

Gita, 27 Dec 2026, 4:25 PM IST: "Team sales - should show different books as different counts (i.e. 50 adventures, 10 big
books, etc.). In the order that they always are."

- [ ] The "Whole event" card (at an event) and "Everyone here" card (region, season) count each type on its own line: Big
      Books, Adventures, then any other section with sales, in the order of Titles & Sections. Practice › any event ›
      🛒 Sales Screen. Sellers and Regional Sellers get the same card once it is live.
- [ ] Pre-orders and last year's Big Books sit under the type they belong to.

Read as the "Whole event" / "Everyone here" card; nothing in the app is called Team Sales. "My sales" is unchanged.
Flag: TEAM_KINDS_ON in index.html. The server is unchanged.

Manual step: merge, then hard-refresh practice.

Test: test/browser-teamkinds635.js. Chromium at 320, 360, 390 and 1280 wide, not real phones.
