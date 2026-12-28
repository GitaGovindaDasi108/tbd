# b656: a delivered sheet pre-order no longer flips back to unpaid (live)

Gita, 28 Dec 2026, 1:52 PM IST: "Total Cash in the reconcile doesn't show the cash from the pre-order, plese fix" (picture:
Rohini Cash records ₹7,500, counted ₹10,000).

What happened on live: Ritika's pre-order was delivered with Cash at Rohini at 1:48 PM IST (its money counted at Rohini).
At 1:50 PM IST the pre-order sheet's 5-minute visit set it back to unpaid and not handed over, so Reconcile's records lost
the ₹2,500. The cause: when the app writes "yes"/"No" into the sheet, it did not remember having done so, so its own "No"
(written at 1:42 PM IST, while the pre-order was back in the To Do) was read as the sheet changing its mind.

- [ ] LIVE + practice: what the app writes into the sheet is remembered (Code.gs poSheetPlan_ / poWb_). A change made in the
      sheet itself still counts.
- [ ] Ritika's pre-order is in the To Do again as unpaid. Deliver it once more from Rohini with Cash; the ₹2,500 then shows
      in Rohini's Cash records. Gita's ₹2,500 handover to Sri Kunda Lata (1:48 PM IST) is untouched.

Records changed: none by Claude. Rows: one setting row (the sheet's "seen" list) when the app writes back, as before.
Tests: test/b656.js (5; fails without the fix), b647, b648, posheet462, howpaid484/485, pofeed577, workergolden, auth, bridge,
readkey, buildtag. Not tested against the real Google sheet.
