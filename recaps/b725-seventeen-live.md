# b725: 17 practice features live (with b723, b724 and Payment Account)

Gita, 30 Dec 2026, 10:01 PM IST: "Make 1, 2-4, 7, 8, 9, 10, 11, 12, 13, 16, 18, 19, 20 live. Make the arrows in the navigation menu bigger",
and 5 and 6 on a card, 10:03 PM (screenshot deletion, Due to Rasika). One merge holds b723 (build notes), b724 (this list) and b725
(Payment Account live, recaps/b725-payment-account-live.md).

## Live now, by the list's numbers
- [ ] 1. 2027: "Show" beside the search, Pending "From 2026", headings and Year filter in the Year-Round Sales Log, Finance "Overview - ...",
      WhatsApp and CSV. Until midnight on 31 December (India) Global Level, Year-Round and Finance open on All time, the figures they had
      before; from 1 January they open on 2027. "Year-Round '26" becomes "Year-Round" once (one Activity Log line, undoable). The bell tells
      App Developers of open 2026 seasons from 1 January. Finance's year starts 1 January (it was 8 October).
- [ ] 2. New Reconcile pages at warehouses, counted places and closed events.
- [ ] 3. After sending for review: View and Edit of your own part only.
- [ ] 4. Notes on the Books and Money pages (owner only), the money counted on Confirm.
- [ ] 5. Payment screenshots deleted for good 60 days after their season closes. No live season is closed yet.
- [ ] 6. "Due to Rasika" boxes instead of money totals, on a Regional Lead's region page.
- [ ] 7. "My cash" for whoever logged the sale; "Cash owed by others" for Regional and Season Leads.
- [ ] 8. Cash given to Rasika by name is with her at once.
- [ ] 9. Transfer Cash: "Move all the cash in my possession".
- [ ] 10, 11. Wider My cash box; handovers waiting for one person as one total.
- [ ] 12. Regional Leads send books to any open region or season.
- [ ] 13. Only Season Leads and Global Level roles delete sub-warehouses.
- [ ] 16. Closed events in the top search, marked closed.
- [ ] 18, 19, 20. Bigger arrows on phones, four badge colours, the inventory buttons one height. The olive ＋ Sub-Warehouse button itself
      has not been on that page since b467 (it is in Location Admin), so its colour shows nowhere.
- [ ] The menu's open/close arrows: 20 px on phones and computers, live and practice (they were 11, 15 on phones in practice).

Fixed on the way: the owner's Notes box also shows on Books at a place already counted (the new pages had left it out).

Still in practice: 14 Exhibition Books, 15 own places first, 17 gross sales compared with last year; and "See it as 1 January 2027".

Tests: test/browser-golive724.js (with DATA and BASE: a copy of live's records has the same totals on every page before and after),
years716, browser-years716 (31 December and 1 January), and the older tests that expected the old live screens. Phones are emulated by size
and touch; not tried on a real phone. browser-negstock595.js still drives screens that can no longer be opened, and stops half way.
