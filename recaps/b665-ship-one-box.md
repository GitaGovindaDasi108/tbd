# b665: a sale and its shipping are one box (practice)

Gita, practice Build Note (28 Dec 2026, ~4:10 PM IST): "Rather than two sales boxes, it should show just one sales box, and show up
like mixed sale. 2500 + 300 shipping. The shipping cost can be a line item in the details."

- [ ] PRACTICE › Edit a sale, raise the amount, tick that the extra is shipping (or donation): the extra now joins the sale's
      transaction, so the Sales Log shows one box, "Seasons (English) + Shipping · Cash 2,500 ₹ + 300 ₹ shipping".
- [ ] PRACTICE › any sale with the buyer's shipping (new or edited): the box reads "… + 300 ₹ shipping", and its details have
      a line "Shipping paid by buyer 300 ₹".
- Sales edited before this stay two boxes (nothing in the records was changed).
- Server: donate takes joinSale (Code.gs doDonate); one more row written, the sale's own (its transaction id).

Tests: test/b665.js (4), b647, b648, b656, workergolden, auth, bridge, readkey, buildtag; browser on a copy of live at Rohini,
390. Not tested on a real iPhone or Android phone.
