# b575: Delivered spreadsheet pre-orders in the event's Sales Log (live)

Gita, 24 Dec 7:39 PM IST: "Delivered pre-orders should show up in the sales log." 7:40 PM: "Delivered pre-orders from the pre-order sheet, specifically"

- [ ] Any event › Sales Log: a spreadsheet pre-order delivered from that event's books is listed, with "Pre-order filled", its city, the payment and the buyer. One not paid yet shows Pending with its Paid button.
- [ ] Sales Log › 📋: has the same pre-orders' money.
- [ ] Sales Log › Books, Status and Payment filters find them.
- [ ] Sellers see no Edit or Delete on them; leads do.

As before: the region's Sales Log lists all of its own, wherever delivered from. The sale and its money belong to the region (its city), so the event's own totals do not go up.
It stands at the date it was ordered, like every pre-order.

Manual step: merge, wait a minute or two for the server, hard-refresh. No extra Cloudflare rows are read or written.

Tests: test/browser-posell566.js. Not tried on a real phone.
