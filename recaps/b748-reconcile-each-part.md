# b748: cash, digital payments and books reconciled on their own (live and practice)

Gita, 1 Jan 2027, 9:50 PM IST: "Her reconciling, should not rest on the books. She should be able to enter the cash reconciliation before the books get counted. I should be able to reconcile digital payments independently of cash and books, etc."

- [ ] A Global Seller named for Cash (or Digital Payments) gets that page in Reconcile. It was empty: the app took them for books only.
- [ ] Their Records column has everything taken at the event for that part. The server sends only that part's amounts, without buyers, for the places they are named for.
- [ ] Reconcile opens on a list of the parts (Books, Cash, Digital Payments, All Together), each with where it stands, for anyone who does more than one part.
- [ ] A part waiting for review no longer hides Reconcile while another part is still to be counted.
- [ ] "Not sent yet" in the review leaves out a part that is already counted.
- [ ] A saved, unfinished All Together is kept when the cash or the digital payments are done on their own.
- [ ] Someone on the inventory team named for Cash by mistake still counts the books (they are never sent the money).

No extra rows written. Tests: test/browser-reconparts748.js; test/rcall.js lets the older tests press All Together.
Manual steps: merge, hard-refresh. Not tried on a real iPhone or Android phone.
