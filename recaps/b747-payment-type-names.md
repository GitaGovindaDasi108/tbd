# b747: a payment type's new name no longer clears what was entered (1 Jan 2027, IST)

- [ ] LIVE and practice, Gita ("When I try to edit new payment types - and click save, everything that I've entered disappears"): Edit Payment Types,
  at a region, an event and a season. ✎ › Save changes the name in its place. Types added but not saved yet, ticks, order and half-typed text stay.
  Before, the window opened again from the saved list.
- [ ] A type just added and not saved yet changes its name in the window alone, with nothing to confirm.
- [ ] If the connection drops during a rename, the window stays open (commitSync with keepOpen).
- As before: a type already saved asks first, changes everywhere, and is undone from the Activity Log.
- Found in the live log: 1 Jan, 6:23 and 6:24 PM IST, "0 payments, 0 payment lists". Surat's saved list is complete.
- Tests: browser-payrename747 (25 checks at each of 320, 390, 412 and 1300 wide, and live at 390). The dropped connection was not tested.
- Not tested on a real phone.
