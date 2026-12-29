# b704: the Transfer Stock button works again (live and practice)

Gita, 29 Dec 2026, 11:22 PM IST: "I'm clicking "Transfer stock button and it isn't working at all" also fix this."

Cause: b702 added a line at the top of the Transfer window that read the places it was opened with before allowing for there being none.
The button names no place, so it stopped with an error and nothing opened, at every level, live and practice.

- [ ] ⇄ Transfer Stock opens the window at Global Level, a season, a region and an event, live and practice.

Nothing else changed. Test: test/browser-xferbutton704.js presses the real button at every level, on iPhone, Android and desktop sizes,
and sends one transfer through. Not tried on a real phone.
