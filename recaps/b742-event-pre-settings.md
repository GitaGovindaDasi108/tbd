# b742: an event's own pre-formatted choices (1 Jan 2027)

Practice only (EVPRE_ON in index.html, setEvPre_ in practiceRules, core.js):
- [ ] New event: "✎ Edit for this event" under the region's settings. Warehouse, transfer type, courier, receiver, reconciliation team and free Adventures, for that event alone. Nothing is saved until Create event.
- [ ] What was changed reads "(this event only)". The region's settings stay; anything left alone goes on following them.
- [ ] Later: the event's Location Admin › Pre-Settings has the same Edit (warehouse, transfer type, courier, receiver); team and free Adventures are below it, as before.
- [ ] Transfers, Multiple Destinations and Reconcile at that event use its own choices.
- [ ] One ↶ takes the event and its choices off; Activity Log: "Created event … with Pre-Settings of its own", "Changed the Pre-Settings of … (this event only)".
- [ ] Record sale: the free Adventures box is the checkbox and "Free Adventures". A line shows only when none are in stock. Multiple Book Sale keeps the whole box.
- [ ] An event just made, with no books yet, can set its free Adventures (it said there were no Adventures).

Live and practice:
- [ ] Reconciliation team lists (Pre-Settings): everyone with a whole-app role, Finance, Logistics and Global Seller included.
- [ ] Small phones: a long place name no longer pushes the × off a window.

Rows written: the choices are on the event's own row; one row for each team person chosen.
Tests: eventpre742 (21, real server code), browser-eventpre742 (iPhone 390 and 320, Android 412, desktop; live unchanged), preset682, b617; run-all: no failures that main does not have.
browser-freeadv741 fails the same 8 checks and stops at the same place as on main. Not tested on a real phone.
Cash: nothing changed.
