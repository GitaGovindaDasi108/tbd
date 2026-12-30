# b722: Payment Account on expenses (practice), and Add an Expense for Finance (live)

Asked by Gita, 30 Dec 2026, 9:41 PM and 9:46 PM IST. She chose "Count them, with SSF's part shown".

**Practice (App Developers)**
- [ ] Finance › Expenses: tick several, then tap SSF (or Rasika, or ＋ Add an account). One ↶ undoes it for all of them.
- [ ] An SSF tag on those expenses only; "SSF paid ₹… of this" beneath the Expenses total. Totals, Net and price per book do not change.
- [ ] Sort by › Payment Account, and a Payment Account filter.
- [ ] ✏️ Edit on any expense already logged, and Add an Expense: Payment Account, Rasika unless changed.
- [ ] Transfer Existing Stock › shipping costs: Payment Account.
- [ ] The 📋 report and ⬇️ CSV of Expenses show it.

**Live and practice**
- [ ] Add an Expense opens for someone whose only role is Finance (it stopped with an error: curPick read STATE, which they do not have).

How: `_expenses.paidFrom` ('' = Rasika), accounts in the setting `expSrcs`, actions expFromSet and expSrcAdd; PAID_FROM_ON (index.html).
Tests: test/expfrom722.js, test/browser-expfrom722.js (320, 360, 390, 1280 px, emulated). Not tested on a real phone.
Not included: Add Stock's shipping question (asked her), removing an account other than with ↶.
