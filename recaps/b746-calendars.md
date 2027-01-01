# b746: every calendar opens when pressed (1 Jan 2027)

Live and practice (Gita, 1 Jan 2027, 3:37 PM IST: "Make sure all the calendars work when you click them."):
- [ ] Pressing 📅 opens the device's own calendar. Before, the app asked the browser to open a date box one pixel wide, which not every browser does.
- [ ] The date chosen shows in the box at once, also when the cursor was still in it. Before, it did not show and was put back.
- [ ] Dates & Repeats on phones: the round ‹ › arrows moved up beside the titles, because they covered a 📅.
- [ ] Typing a date works as before.

Tested (browser-calendars746, at 320, 390, 412 and 1300 wide, live and practice): Show › Custom Dates, Sale, Multiple Book Sale, Donation, Uncategorized sales, New event, Opening stock, Add Stock, Transfer, Expenses, Dates & Repeats, Finance › Expenses and Price per Book. Every other date box uses the same code but was not pressed one by one. Also browser-b307, b426, match728 and run-all (browser-b300 stops on main too). Chromium only, not a real iPhone or Android.
