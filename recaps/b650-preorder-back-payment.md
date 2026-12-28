# b650: a sheet pre-order taken back keeps the spreadsheet's payment state (practice)

Gita, 28 Dec 2026, 1:26 PM IST: "When the pre-order went back, it went back as "paid" instead of payment pending. It needs to go back to
its same state of payment that it was at in the spreadsheet."

- [ ] Practice › Sales Log › Delete on a delivered sheet pre-order: a payment taken in the app (Deliver with a payment type, or Mark
      paid) goes back to pending; one the spreadsheet had stays paid. The app had written "yes" back into the sheet, so it now reads
      this from the Activity Log. Ritika Garg's (paid Cash at Rohini on 27 Dec) goes back pending; Deeksha Sharma's (paid in the sheet) stays paid.
- [ ] The window now waits for the server before showing the result, so it never shows "paid" first.

Practice's Ritika Garg pre-order is still marked paid from the first try: deliver it and take it back again, or mark it in the sheet.
Records changed: none. Rows read: the Activity Log, once per take-back.
Tests: test/b648.js (8), browser on a copy of today's live records, workergolden, auth, bridge, readkey, buildtag.
