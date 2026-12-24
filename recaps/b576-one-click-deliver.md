# b576: Deliver in one click (live)

Gita, 24 Dec 7:57 PM IST: "When I click "deliver" on an unpaid pre-order, it should automatically ask me for payment type, instead of me having to click twice. Also, if there is stock at an event for a pre-order, when I click deliver, it should just deliver from that stock. I shouldn't have to click twice."

Wherever a pre-order has Deliver (To Do › Pre-Orders, Sales Log), ordinary and from the spreadsheet:
- [ ] Not paid: Deliver opens Choose Payment Type. Choose, press Deliver: delivered and paid in one save, one Activity Log line, one ↶.
- [ ] "Not paid yet" in that window delivers it and leaves it in Pending Payments. Cancel changes nothing.
- [ ] Enough copies at the event: they come off that event's shelf with no window. The message says "Delivered from (event)". Also from the region's or season's page, for a pre-order taken at an event.
- [ ] Not enough there: after the payment type, the usual window asks where the books come from.
- [ ] A pre-order on a payment plan is not asked; it keeps Next payment. A part-paid one is delivered; Settle still asks for the balance.

Gita, 24 Dec 9:30 PM IST, on the card "Let sellers and leads deliver ordinary pre-orders too?": "Yes, at their own places".

- [ ] Sellers and Regional Sellers at their own events, Event Leads, Regional Leads and Season Leads: Deliver works on ordinary pre-orders too (it was shown, but refused). Only off their own shelves, or from outside the system.
- [ ] "Fulfilled from" offers a lead only their own places. Global Level still sees every place.
- [ ] Inventory roles still cannot.
- [ ] Permissions table, "Deliver a pre-order": Seller and Regional Seller start as "own".

Goes with it: delivered straight from the event, the shipping cost question is not asked. It still is when the books come from elsewhere.

Manual step: merge, wait a minute or two for the server, hard-refresh. Fewer Cloudflare rows are written than with two saves.

Tests: test/browser-deliver576.js, test/deliverpay576.js, test/deliverwho576.js, test/browser-posell566.js. Not tried on a real phone.
