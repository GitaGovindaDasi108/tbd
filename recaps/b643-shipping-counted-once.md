# b643: a batch's shipping is counted once (live and practice)

Gita, 27 Dec 2026, 6:16 PM IST: "Yes please fix this." Editing a batch in transit puts its books back on their shelf and sends
them again, and its shipping was added on every trip. A ₹10 a copy bill on Mumbai's batch showed as ₹20 there, and put ₹10 on Surat's books.

- [ ] Finance › Expenses › Price per Book: only the copies that arrive carry their batch's shipping. The same for Cost per Book, what a
      sale made in the Sales Log, and each place's share of a shipping bill in Expenses.
- [ ] Today's figures stay as they were: Seasons at Mumbai ₹361.22, Delhi ₹364.16. None of the edited batches had a bill yet.

Next: enter the shipping bills for Mumbai, Surat, Bangalore, Hyderabad, Pune and Ahmedabad.
Records changed: none. Rows written: none; it is worked out on reading.

Tests: test/shipedit643.js (3 of its 8 checks fail without the fix), and a copy of the live records with a ₹10 a copy bill on Mumbai's
batch: Mumbai ₹371.22, Surat and Hyderabad unchanged.
