# b725: Payment Account live, and in Add Stock

Asked by Gita, 30 Dec 2026, 10:18 PM IST ("2. yes 3. Yes").

**Live and practice**
- [ ] Everything of b722 (recaps/b722-payment-account.md): Finance › Expenses ticks, SSF tag, "SSF paid ₹… of this", sort, filter, report, CSV; Add an Expense, ✏️ Edit, Transfer.
- [ ] Add Stock › shipping cost: Payment Account, Rasika unless changed.
- [ ] Add Stock and Transfer › ＋ Multiple Destinations: Payment Account, for one cost shared by all or a cost each.
- [ ] A cost not known yet keeps its account on the To Do; a reimbursement opens on it.

How: PAID_FROM_ON = true; srcFieldHTML, srcOfD (index.html). No new server action.
Tests: test/browser-addsrc725.js, test/browser-expfrom722.js (320, 360, 390, 1280 px, emulated). Not tested on a real phone.
Not included: the printing cost, and shipping costs on a sale or a delivery (mark those in Finance › Expenses).
