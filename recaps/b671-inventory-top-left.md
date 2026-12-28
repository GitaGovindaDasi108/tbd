# b671: Inventory is always the top left box everywhere (live)

Gita, 28 Dec 2026, 4:49 PM IST: "Change #6 to "Inventory is always the top left box everywhere" - please change this where it
doesn't apply."

- [ ] LIVE + practice › Global Level: Delhi Warehouse (Global) is the top left box, before the To Do Summary, and stays on
      the left as the boxes grow and shrink. First on phones.
- [ ] LIVE + practice › a season: the Warehouse Overview (its inventory; a season has no shelf of its own) is the top left
      box, before the To Do. It was last. First on phones.
- Regions and events: unchanged, already so since b569.
- An order someone arranged for themselves (Location Admin › Arrange Boxes) is kept; "Original order" there gives this one.

Records changed: none. Rows read or written: none.
Tests: browser-invleft569 (61 layouts at each of four levels, 1680, 1280, 390, 360; live and PRACTICE=1), nothing wider than
the screen. The scripts of run-all.js and five browser tests list the same problems as before this change. Not tested on a
real iPhone or Android phone.
