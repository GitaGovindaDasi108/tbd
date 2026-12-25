# b587: Gita's Build Notes, 25 Dec 2026 (live #1–#10, practice #201)

| Note | What was built | Where | Space |
|---|---|---|---|
| live #1 sign-in loop | A browser that does not keep what the app saves (private window, an app's built-in browser, storage full) lost the sign-in at once; Google then signed in again by itself, round and round (reproduced: 38 sign-ins in 12 s). Now the sign-in is kept while the page is open, Google signs in by itself only once a page, and the person is told the browser won't keep it. | Sign-in box | Live |
| live #5 Reconciled too early | "Reconciled" only once the books and every way it was paid are counted; otherwise "Not counted yet: books, GPay (INR)". Region list the same. | Reconcile bar, region Reconcile | Live |
| live #8 screenshots in conversations | 📎 Add screenshots under Write back in a help conversation; chips open them. | 🔔 bell, Help Requests | Practice |
| live #4 read receipts | "✓ Seen <time>" under your newest message the other side has opened. One small row per person per conversation, written only when something new came. | 🔔 bell, Help Requests | Practice |
| live #7 my cash | Track Cash › "↦ Move all the cash in my possession From → To": only what you hold (your own sales, and what was handed to you). The move is marked as yours, so it comes out of your cash, not everyone's. | Track Cash | Practice |
| practice #201 View As order | People grouped by location, then role, like App Access. | View as | Practice |
| live #3 sub-warehouses | The first split must put every book into a sub-warehouse; once a region has one, Add Stock, Transfer and Multiple Destinations refuse its main warehouse and ask for a sub-warehouse. | Sub-Warehouse, Add Stock, Transfer | Practice |
| live #6 Sales Screen | 🛒 Sales Screen at an event for anyone above Seller: the Regional Seller's look (My sales, Whole event, shelf, Sales Log, To Do). ↩ Full Screen switches straight back. Device only. | Beside the place names at an event | Practice |
| live #2 exhibition books | Books › 🖼 Exhibition Books: mark copies Being Exhibited; each has Sell (sale window, note "Sold as exhibition copy"), Gift (gift sale, "Gifted as exhibition copy") and Return. Exhibited copies are off the shelf ("1 being exhibited"). Deleting the sale puts the copy back. | Books menu, title cards | Practice |
| live #9 | A half sentence that #10 says in full: deleted. | | |

Tests: test/b587.js (18), deploy gate (workergolden, auth, bridge, readkey, buildtag), support455/460, recon359, reconextra569, practice; browser: buttons558 (+ Exhibition Books, View as; Android and iPhone sizes, keypad up), xfandroid557, mycash581, golive584, combo568, reconextra569. recon360/recon373 fail the same 2 checks on main. Not tried on a real phone.

## b588: live #10, in-house payment accounts (practice first)
- [ ] Practice › a region › Payment Types › 🏦 Payment Accounts: each payment type is set to In-house, Someone in the app, or Someone without the app.
- [ ] Reconcile bar: money counted in an account that is not in-house shows under "Not in an in-house account:" with "Ask to transfer".
- [ ] The account owner gets it in the bell, adds a screenshot and taps Transferred; the receiver taps Mark Received.

## b589: nothing flashes when a page loads (live and practice)
- [ ] A tab in View as no longer shows your own admin screen for a moment before the person's view (each copy kept on the device now says whose view it was made for, so one tab never draws another tab's).
- [ ] The page waits to know who you are before it shows, so To Do and the other screens never appear first without your own buttons.
- [ ] The page shows once the server has answered, so last visit's numbers never show and then change. With no internet it still opens from the copy on the device.
- [ ] Expenses and Net Sales stay blank until the books' cost has arrived, instead of showing a figure without it and then jumping.
- Checked by filming reloads frame by frame: 7 roles through View as, live and practice, with and without a saved copy, two tabs, Finance, and offline.
