# b702: Reconcile after it is sent for review (practice only)

Gita, 29 Dec 2026, 10:34 PM IST: "Once the reconciliation is submitted for review, there should be no more reconcile button. ... They
just need to see their part of the flow. ... They just see view. They can also see "edit" up until the point the reconcilation person has
accepted the data. ONce the person who is reconciling has passed the data forward, then this whole thing dissappears."

- [ ] Event page, top bar and Event Inventory heading: no Reconcile button once your part is sent for review.
- [ ] The bar shows View, and Edit for whoever sent it, until it is accepted or sent back.
- [ ] Edit opens the same pages as filled out; Submit changes that same submission. One sent before b702 has its numbers changed in a table.
- [ ] Inventory, cash and digital payments people see only their own part, in the bar and in View. "Not sent yet" is only for the person in charge.
- [ ] Accepted: the bar is gone for them. The 🧮 Reconcile button in the Event Inventory heading comes back, for a next count.
- [ ] The person in charge: Review, and no Reconcile until the waiting parts are passed or sent back. If a part was changed while Review was
      open, it says so and shows it again instead of passing it.
- [ ] A shipping cost entered by the sender now waits with the submission (it was recorded at once).

Claude's picks: Regional and Season Leads named for no part still see the differences (short / missing) of their places.
Server: an Edit changes one row. Going live: RC_SENT_ON = true.
Test: test/browser-rcsent702.js. Not tried on a real phone.
