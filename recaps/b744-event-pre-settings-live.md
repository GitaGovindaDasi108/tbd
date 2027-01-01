# b744: an event's own Pre-Settings go live (1 Jan 2027)

Live and practice (Gita, 1 Jan 2027, 3:51 PM IST: "Before other things, make editing the pre-sets an event level possible." "Make it live"):
- [ ] New event: "✎ Edit for this event" under the Pre-Settings question. Courier, receiver, warehouse, how it travels, reconciliation team and free Adventures, for this event only.
- [ ] An event that already exists: Location Admin › Pre-Settings, the same button.
- [ ] A region with nothing set: the question and Edit show too ("Nothing is set for the region yet."), with Yes already chosen.
- [ ] An event that had answered No: editing its settings turns it back to Yes, so that they are used. One undo puts both back.
- [ ] The region's settings do not change.

Switches: EVPRE_ON = true (index.html), setEvPre_(true) outside practiceRules (core.js).
Tests: eventpre742, browser-eventpre742 (LIVE=1 at 320, 390, 412, 1300), preset682, browser-preset682, b617, freeadv741, run-all. Not tested on a real phone.
