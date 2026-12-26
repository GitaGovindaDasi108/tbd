# b602: rupees to the second decimal point, 26 Dec 2026

Live once merged (practice too). Display only: no saved record changes, nothing extra is written to the server.

- [ ] **Totals card, every level**: rupees are no longer rounded up. East of Kailash: ₹59,500 − ₹5,959.75 − ₹100 = ₹53,440.25 (was ₹53,441).
- [ ] **All other rupee figures** (Totals by Payment Type, Sales Log, Reconcile, My cash, Finance, prices): paise show wherever there are any. Whole amounts look as dollars do: no .00 on the totals card, .00 in the lists that show it for dollars.
- [ ] **WhatsApp reports**: the same figures, always with two decimals ("Total Collections - ₹59500.00 (≈ $640.15)").
- [ ] **Finance shown in rupees**: the amount column in Expenses and Per-Book Calculations (computer) and in Reimbursements (phone) is a little wider, because the longer rupee figures no longer fitted.
- Manual step: merge, then hard-refresh.
- Tests: test/browser-rupees602.js (iPhone, Android and desktop sizes). A copy of live was checked at every place in the current season and in the Finance sections, before and after. Not tried on a real phone. test/bookcostinr380.js was updated, but it could not run: its test harness (clientsim.js) already fails on main.
