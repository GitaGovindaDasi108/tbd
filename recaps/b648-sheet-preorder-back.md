# b648: a sheet pre-order deleted from the Sales Log goes back to the To Do; whole rupees without .00 (practice)

Gita, 28 Dec 2026, 1:16-1:20 PM IST: "When it is deleted from the Sales Log, it needs to return to the to-do section." "When it is
deleted from the to-do, it needs to be deleted and not return." "Can we display decimals in rupees only when there are values?"

- [ ] Practice › Sales Log › Delete on a delivered pre-order from the spreadsheet: it asks "Back to To Do", then the pre-order is
      to hand over again in the To Do, its book back on the shelf. A payment taken in the app goes back to pending; one the sheet
      says was made stays paid. The sheet is told "No" for handed over on its next visit.
- [ ] Practice › To Do › Delete on one: deleted for good, as before (the sheet does not bring it back).
- [ ] LIVE and practice (Gita, 1:23 PM IST: "Push rupees live"): ₹ amounts in the Cash Tracker and on receipts leave off .00 (₹2,500, but ₹2,500.50). Other currencies keep .00.

Records changed: none. Rows written: one or two sale rows on a take-back (the same rows Delete touched).
Tests: test/b648.js (7, practice and live), browser on a copy of today's live records (390, 1400), workergolden, auth, bridge,
readkey, buildtag, extradon371. Not tested on a real iPhone or Android phone.
