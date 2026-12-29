# b689: Sell to shipping is live

Gita, 29 Dec 2026, 1:37 PM IST: "Push sell to shipping live"

- [ ] Live › Sell, Multiple Book Sale and Edit: the "Ship to the buyer" tick, with Buyer Pays, We Pay or No Shipping Cost.
- [ ] Live › Sales Log: "Ship to Buyer" on a sale already made; the steps from To Ship / Pending Payment to Sale Complete, each with
      when and who; a tint on shipped rows for each step.
- [ ] Live › Books in Transit: the parcel at the place it was sold from, up to Global Level, with Buyer Received.
- [ ] Live › To Do and bell: Orders to Ship, Pending Delivery, Invoices to Send, and Buyer Received for the devotee in charge of
      delivery confirmation.
- [ ] Live › totals card, WhatsApp report and Finance: "Shipping paid by buyers", its own line, in Net and not in Donations.
- [ ] Training has all of it too, as Training shows what is live. Regional Leads and the others now get its bell items.
- [ ] Fixed: the Donation box, and the season's net by region, counted the buyer's shipping as a donation.

Still practice only: the new badge colours for Change owed, Pre-order filled, Declined and Request (b644), which are not shipping.
Switches: SALESHIP_ON (index.html), setSaleShipOn_ (server/src/core.js). Rows written: one a step; the table is made at the first one.
Tests: test/b633.js, b642.js, b644.js, browser-saleship633.js and browser-b676.js, live and practice. Not on real phones.
