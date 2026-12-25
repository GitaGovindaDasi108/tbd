# b578: Regional Sellers only Deliver the spreadsheet's pre-orders (live)

Gita, 25 Dec 4:03 PM IST: "please remove "Payment PEnding" view from the to-do list for regional sellers for the pre-order spreadsheet. Also, please remove the "paid" button, and only have the deliver button for regional sellers."

For a Regional Seller, at any event of their region:
- [ ] To Do › Pending Payments: no spreadsheet pre-orders. Their events' ordinary unpaid sales are still there, with Paid. The To Do 📋 report matches.
- [ ] To Do › Pre-Orders: spreadsheet pre-orders have no Paid button; Deliver stays, and still asks the payment type.
- [ ] Sales Log: no Paid button on a spreadsheet pre-order delivered unpaid.
- [ ] Hand Over window: the line "use Mark paid once the money is in" is not shown to them.

Unchanged for every other role, and for a Regional Seller who also sells or leads at that event in another role (b568).
One delivered with "Not paid yet" can be marked paid by a Seller or Event Lead of the region's events, or its leads; the Regional Seller cannot.

Manual step: merge, wait a minute or two for the server, hard-refresh. No extra Cloudflare rows.

Tests: test/browser-rsdeliver578.js. Not tried on a real phone.
