# b665: Reconcile keeps what is still missing or short (live and practice)

Gita, 28 Dec 2026, 4:01 PM IST, chose "Fix both, live and practice".

- [ ] An event (or warehouse) counted with a book missing, its counted books then transferred away: the top banner and Reconcile › Books still
      say "1 missing". Before, they said "Reconciled." and "resolved".
- [ ] Logging the missed sale settles it, as before. So does Subtract Stock.
- [ ] Reconcile › Money: counting GPay (or any payment type) on its own keeps an open cash shortage, and the other way round. Counting the
      same type again replaces its own count.
- A place with a book still missing also does not close by itself (that rule was there; it now sees the missing book).
- Limit: while some counted books are still at the place, a sale logged after the count settles a missing book, because the app cannot tell a new
  sale from the missed one. Once all counted books have left, what is still in the records shows as missing again.

Records changed: none. Checked on a copy of today's live records: no place's result changes. Rows written: none extra.
Tests: test/reconkeep665.js, test/browser-reconkeep665.js (320, 360, 390, 1280; live and practice). Not tested on a real iPhone or Android phone.
