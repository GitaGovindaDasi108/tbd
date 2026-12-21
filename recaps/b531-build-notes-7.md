# b531: Build Notes round 7 (practice first, BN7_ON = PRACTICE_NEW)

Gita, 21 Dec 2026 ~10:36 PM IST: "build my build notes."

- [ ] Books in Transit: Carriers and Correct Contents are gone from batches in transit (Edit Details does both). A batch
      partly arrived keeps them, as its edit is the short one.
- [ ] Transfer Existing Stock: "Page 1 of 2" sits in the title bar beside the title (as Multiple Destinations shows it).
- [ ] Multiple Destinations › "Taken from": the count comes first, then the warehouse ("104 · Danvir Nitai Prabhu (sub-warehouse)").
- [ ] Every page: the To Do box is first (at the top). At a region or event it goes across the page, with the shelf and
      the Sales Log side by side under it.
- [ ] A box that opens or grows (a sub-warehouse opened, a list shown) no longer reshuffles the other boxes: the order
      and columns are kept while the same boxes are on the page. A refresh keeps them too.
- [ ] Location Admin › ⇅ Arrange Boxes: the boxes on this page, ↑ ↓ to move, Save. Kept with your login for that kind of
      page (Global Level summary, a season, a region/event). "Original order" puts it back. Pref boxOrder.
- [ ] Global Level: the screen no longer jumps on a refresh. Cause found: while the boxes were measured for laying out,
      the page was shorter for a moment and the browser pulled the view to the top. The view is now kept.
- Build Notes screenshots: once a note is Built, its screenshots are deleted from practice storage (core.js
  bnFilesSweep, once per note, prop bnFilesGone). Opening one after that says it is no longer kept.
- Answers (no build): shipping split; "In transit (sent)" at the sender (b306, 24 Oct); Developer Override (card).
- Tests: run-all clear, browser-transit/b510/mytodo387 pass; browser-b328 (1) and browser-sellers (2) fail the same
  on main without these changes.

## Made LIVE (Gita, 21 Dec 11:03 PM IST: "Make it live"), flag STEADY_ON = true
- Boxes keep their order and columns when one opens or grows, and on a refresh (MAS_KEEP).
- The view never jumps when the boxes are laid out again (foldRows keeps the scroll position).
- Still practice: To Do first, ⇅ Arrange Boxes, and the rest of round 7.
- Checked on the live app with today's live data: Global Level kept its place through a refresh, columns unchanged after opening a box.
