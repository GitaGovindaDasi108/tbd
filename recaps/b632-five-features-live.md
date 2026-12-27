# b632: five practice features live

Gita, 27 Dec 2026, 4:08 PM IST: "Make 3, 4, 5, 6, 8 live".

- [ ] 3. Save and Exit in Reconcile, for whoever does the books, the cash and the digital payments of a place. Location Admin ›
      Reconcile, on every page; the bar then says "Reconcile saved, not finished".
- [ ] 4. Someone who does only Cash or only Digital payments gets one page with its own Submit. Location Admin › Reconcile.
- [ ] 5. A Reconcile flag goes onto the To Do of the person in charge (nobody chosen: the leads). 🔔 › Flagged reconciliations.
      Fixed on the way, live and practice: with Submit for Review the flag was kept back until the review was passed, and the
      review did not show it. It now goes as soon as Submit is pressed.
- [ ] 6. "Your cash here" with ✓ Confirm my cash, on the cash page of Reconcile.
- [ ] 8. A person's roles at places apart work together, with nothing to switch in Profile. Each role keeps to its own places.

Still practice only: Recount, sales made after a count, Exhibition Books, sell to shipment (b633, in the same pull request),
and "Move all the cash in my possession" in the cash window (CASH_MINE_ON, not on the list Gita chose from).

Manual step: merge, then hard-refresh live. The server deploys by itself.

Tests: test/browser-golive632.js, test/browser-rcsave627.js, test/browser-b625.js (now run on live; PRACTICE=1 for practice),
test/b625.js, test/b629.js. Chromium at 320, 360, 390 and 1280 wide, not real phones.
