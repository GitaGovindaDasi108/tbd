# b740: marking a sale of several lines paid (31 Dec 2026, 4:30 PM IST)

- [ ] LIVE and practice, from Gita's screenshot ("Changes not saved", markPaidBundle, as Aman Dua): a sale of several lines (a book with a
  shipping charge or a donation, or several books) can be marked paid by everyone who may mark a single sale paid: Seller, Event Lead,
  Regional Seller, Regional Lead, Season Lead, Global Seller. Before, only the Global Level roles could (SELLER_ACTIONS, Code.gs).
- [ ] Only at their own places, and a Global Seller only their own sales (assertAllowed_, assertSellerOwns_).
- Try again on a refused change works once the server is updated; nothing has to be entered again.
- Seen, not changed: the server does not check the place when a Regional Lead deletes a sale of several lines (deleteBundle), so one from another
  region would be accepted. Told to Gita.
- Tests: b740 (31, live and practice rules), browser-b740 (33, iPhone 390, Android 360, desktop, live and practice), globalseller712, saleship633, b633,
  b647, delbundle549, settle550; run-all: the same 26 problems as main without this change.
- Not tested on a real phone.
