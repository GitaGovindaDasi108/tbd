# b581: The “My cash” window, person by person (practice first)

Gita, 25 Dec 2026: "Is there a way to have the individual cash totals collected be a permission that I can activate on a person-by-person basis?" and, after b580 used Sales by Seller for it: "I don't want sales by seller. I want there to be the window in the totals bar that shows the cash total (like in the seller or regional seller function)"; "Yes, each person's cash collected."

Replaces b580's permission; Sales by Seller and Track Cash are as they were.

Practice only:
- [ ] ☰ App Development › 🔐 Permissions › By person › Money: “My cash” window in the totals bar. "Can" gives it, "No" takes it away, "As their roles" puts it back. By level sets it for a whole role.
- [ ] To begin with nothing changes: Sellers and Regional Sellers have it, nobody else.
- [ ] Anyone given it sees My cash in the totals bar: the cash they collected themselves and still hold, at an event, region, season and Global Level.
- [ ] The "Hand your cash" button stays the Sellers'. A Seller set to "No" loses the window and that button with it.
- [ ] Inventory roles do not get it (they never sell).

Live too (a fix, from b580):
- [ ] Permissions on a phone: the drop-downs in the table opened as a blank list. They open properly now.

It takes effect when that person next opens or refreshes the app.

Manual step: merge, wait a minute or two for the server, hard-refresh practice.

Tests: test/browser-mycash581.js (320, 360, 390, 1280 px, View as), test/permnew475.js, test/browser-combo568.js. Not tried on a real phone.
