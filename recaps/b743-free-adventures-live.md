# b743: free Adventures goes live (1 Jan 2027)

Live and practice (Gita, 1 Jan 2027, 3:42 PM IST: "send the adventures function live. With the one fix"):
- [ ] Location Admin › Pre-Settings, of a region or an event: one checkbox, "Give a free Adventures with every Big Book sold". No heading, title list or explanation. The title given is the Adventures there are most of there.
- [ ] Record sale of a Big Book: checkbox "Free Adventures", ticked where the pre-set is on. Multiple Book Sale has the whole box.
- [ ] Editing a sale can add or take off the free copies; pre-orders and Deliver carry them too.
- [ ] Nothing is given anywhere until the pre-set is ticked.

Switches: FREE_ADV_ON = true (index.html), setFreeAdv_(true) outside practiceRules (core.js).
Tests: freeadv741 (120, every role, live and practice), browser-freeadv741 with LIVE=1 at 320, 390, 412 and 1300 wide, browser-eventpre742, eventpre742; run-all: no failures that main does not have. Not tested on a real phone.
Still practice only: an event's own choices (b742).
