# b496: Not Arrived Yet goes live

Gita, 20 Dec 2026, 10:08 AM IST: "Push live. Do this before anything else."

## Live
- [ ] Advanced › 🚚 Not Arrived Yet (built in b494) is now in the live app too: client NOTARR_ON = true, server no longer refuses it on live (core.js NOTARR_ON = true; set it to false to take it back to practice).
- [ ] Same as b494: pick the Add Stock entry, type how many have not arrived, add the courier, Mark in transit. The original entry and its cost split stay as they are; ↶ undoes it.

## Manual steps
- Merge the PR (the server redeploys on merge), then hard-refresh the live app.

## Tests
- test/notarrived494.js (10), test/notarrivedcost494.js (5, live no longer refuses), test/browser-b494.js practice and live at 390/1150 px (28 each): all pass.
- node test/run-all.js: all pass except appup483's row count check (flaky on main too).
- Not tested on a real phone.
