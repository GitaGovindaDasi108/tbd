# b580: Who sees the cash each seller has collected (practice first)

Gita, 25 Dec 2026: "Is there a way to have the individual cash totals collected be a permission that I can activate on a person-by-person basis?"

Practice only:
- [ ] ☰ App Development › 🔐 Permissions › By person has a new row under Money: "See the cash each seller has collected". "Can" turns it on for that person, "No" turns it off, "As their roles" puts it back. By level sets it for a whole role.
- [ ] To begin with nothing changes: leads see everyone's, Sellers and Regional Sellers only their own.
- [ ] A Seller given it sees Sales by Seller at their events, with each seller's cash behind the arrow. They cannot confirm handovers.
- [ ] A lead set to "No" keeps Sales by Seller with the books, without the money, and Track Cash does not say who holds what. A handover waiting for their answer still shows. The Sales Log still shows each sale's own amount.
- [ ] Global Level always sees everything.

Live too (a fix):
- [ ] Permissions on a phone: the drop-downs in the table opened as a blank list, so nothing could be chosen. They open properly now.

It takes effect when that person next opens or refreshes the app.

Manual step: merge, wait a minute or two for the server, hard-refresh practice.

Tests: test/browser-eachcash580.js (320, 360, 390, 1280 px, View as), test/permnew475.js, test/browser-combo568.js. Not tried on a real phone.
