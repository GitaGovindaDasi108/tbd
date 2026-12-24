# b570: every action names the person who did it

Gita, 24 Dec 1:38 PM IST: "Ever action that is deisplayed in the app needs to be connected ot the person who did it. Transfer log, activity log, everything, We also need to be able to track the action back to the person. Please update"

Saving the name (live and practice, from the merge on, because a name not saved now is lost):
- [ ] Every stock movement, recorded cost, consignment hand-over and pre-order delivery saves who did it. No extra rows are written.
- [ ] Once, older records without a name get the one their own Activity Log line holds. On a copy of the live records: 674 of 1,114 stock movements, 23 of 25 costs and 19 of 29 batches then have a name. About 700 rows, one time.
- [ ] Activity Log: a cash move names both places (it said "from undefined → undefined"). New entries only.

Showing it (practice only, `WHO_ON`):
- [ ] Books › Transfer Log: the name under each line.
- [ ] Activity Log: every line has a name.
- [ ] Laksmi › Track Cash: movement log and withdrawn change.
- [ ] Sales Log, inside a sale: Recorded by, Edited by, Delivered by.
- [ ] Books in Transit: Sent by.
- [ ] Consignment Books and the Expense Log: who recorded each hand-over and cost.
- [ ] Tap a name: "Everything NAME Did", newest first, with a search and ‹ Back to the log. Sales are included, without amounts or buyers. A lead sees only their own region; inventory roles see no sales.
- [ ] A line with no name on record says "Name not recorded". Nothing is guessed.

Can't be recovered: 440 stock movements, 697 sale records and 65 cash movements, nearly all from before people signed in (9 October).

Manual step: merge, then hard-refresh practice.

Tests: test/who570.js, test/browser-who570.js (iPhone, Android and computer sizes; event, region, season, Global Level). Not tried on a real phone.
