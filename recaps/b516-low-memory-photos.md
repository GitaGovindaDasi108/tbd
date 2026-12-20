# b516: "low memory" when adding a photo (Gita, 20 Dec 2026, practice)

The "low memory" message came from the phone (Chrome on Android), not the app: the phone closed the
browser while the camera or the file picker was open, and the page loaded again. Gita: "Go ahead and add both".

- [ ] **Unfinished work is brought back (practice).** When the page goes to the background (camera or file
      picker opens), an open new expense (with its receipts already sent), any Notes box being typed and an
      App Improvement are kept on the phone. If the page comes back by itself, the copy is thrown away. If the
      phone had closed it, the next time the same window opens it is filled back in, with the message
      "Your unfinished expense was brought back." / "Your unfinished note was brought back."
      Expenses: within 12 hours, same person; notes: within 30 minutes, same window. An expense being changed
      is never kept (it is already on the server). The reimbursement link page does the same.
      Where to see: practice › Add an Expense / any Notes box / Support › 💡 App Improvement.
- [ ] **Photos made smaller with less memory (practice).** The browser opens a camera photo already at the
      smaller size (long side 1800 px, as before) instead of opening the whole picture first. Same size and
      quality as before, upright for photos taken with the phone turned. Phones that cannot do this use the
      old way. Applies to receipts, note photos, App Improvement screenshots and payment screenshots.
- Nothing is sent to or written on the server for either: no Cloudflare rows.
- Live: unchanged (flag `LOWMEM_ON = PRACTICE_NEW`).

Tested: `test/browser-b516.js` (19 checks, desktop and phone 390 px), `node test/run-all.js` all clear,
`browser-appup483.js` all pass. `browser-expenses.js` (1 of 8: "no errors on the pages") and
`browser-b356.js` (timeout) fail the same way on main without this change.
Not tested: a real phone actually running out of memory (cannot be made to happen here).
