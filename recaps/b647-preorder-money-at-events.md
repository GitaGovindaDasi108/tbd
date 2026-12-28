# b647: money taken at events for spreadsheet pre-orders (practice)

Gita, 28 Dec 2026, 12:21 PM IST: "The pre-orders were not sold at any event in particular. They should not count as being sold
there. However, when the pre-order is paid for at the event, that does need to be considered for reconcilation purposes."
This replaces her 27 Dec ask (the sale moves to the event), which was never merged.

- [ ] An event › To Do › Deliver or Paid on a spreadsheet pre-order: the sale stays its city's, as before. Not in the event's books
      sold, its big Total Collections or My sales.
- [ ] If the payment is taken there: cash goes into that person's My cash, Hand Cash Over, Sales by Seller and Track Cash, and cash
      or digital into what Reconcile expects at that event. The warehouse no longer expects it.
- [ ] Event totals: Total Collections (big) is everything but these pre-orders; "Total Collections (Pre-Order)", small and gray
      underneath, is only what was collected at that event. It shows only when there is some, and only on an event's page.
      The 📋 WhatsApp report has the same two lines.
- [ ] Paid before the event: nowhere in that event's money, also when the book is handed over there.
- [ ] ↶ ↷ take the payment out and back in. Marked unpaid later (Edit, or the spreadsheet), or the event deleted: the money goes back to
      the city.

Unchanged: live; ordinary pre-orders (taken in the app at an event); payments taken on a region's or season's page (the city's).
Going live: PO_PAY_ON = true (index.html) and setPoPay_ without `if (practice)` (server/src/core.js).

Rows written: none extra (the payment is noted on the sale row already being saved).
Records changed: none.
Tests: test/b647.js, test/browser-popay647.js (320, 360, 390, 1280). Not tried on a real iPhone or Android phone.
