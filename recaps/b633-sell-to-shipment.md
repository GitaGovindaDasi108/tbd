# b633: Sell to shipment (practice only)

Gita, 27 Dec 2026, 3:46 PM IST: "We have the need for a sell to shipment function ... mark if the buyer paid for shipping or if we
are paying for shipping ... shipping information like we do when we transfer ... or if it's a devotee, the devotee's information ...
the Book in Transit feature should show the book at the warehouse itself ... confirm the buyer has received the book ... a pending
payment flow for invoiced orders. All in practice."

- [ ] Sell, Multiple Book Sale, and Edit on either: tick "Ship to the buyer". Buyer Pays or We Pay, the buyer's address, and the
      courier: a devotee (name, WhatsApp) or a shipping company (tracking number and website). The courier can wait.
- [ ] A sale already made: Sales Log, open the sale, "Ship to Buyer". Later "Edit Shipping" changes any of it, or takes it off.
- [ ] We Pay asks for the cost, as Transfer does (or "I don't know the cost yet", or paid back to you). It is an expense on that sale.
- [ ] Books in Transit shows the parcel at the place it was sold from: event, region, season and Global Level, and in its report.
- [ ] "Buyer Received" on the sale and on the parcel.
- [ ] Paid later: Pending Payment, Pending Delivery, Delivery Complete, Payment Incoming, Sale Complete, on the sale's row; its
      drop-down lists every step with when and who.
- [ ] To Do: "Orders to Ship" and "Invoices to Send", here and in Global Level's To Do Summary, in both reports and in the bell.
- [ ] Each step can be undone and redone on its own, and is in the Activity Log.

How it works: the books leave the shelf when they are sold, so a parcel is never counted as stock. A pre-order is delivered first,
then shipped. "Buyer Pays" and "Invoice Sent" are marks only: no amount is added and no invoice is made. The Inventory role may
assign the courier and mark it received, and sees no payment. An event does not close by itself while a parcel is on its way.
Rows written: one a step. Going live: `SALESHIP_ON = true` in index.html and `setSaleShipOn_(true)` for live in server/src/core.js,
and the bell's `opts.trainee` in server/src/notify.js.

Tests: test/b633.js, test/browser-saleship633.js (320, 360, 390 and 1280 wide). Chromium at phone sizes, not real phones.
