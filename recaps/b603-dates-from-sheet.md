# b603: the dates from Gita's sheet, 26 Dec 2026

Live only, once, right after the merge. This PR also holds b602 (rupees with paise): see b602-rupees-with-paise.md.

- [ ] **App Development › 📅 Dates & Repeats** (live): 46 seasons, regions and events have the dates from the sheet. 43 had none; India '26 is now 1 Jan to 31 Dec 2026, Russia (Year-Round '26) 1 Jan to 31 Dec 2026, Hyderabad 21 to 24 Jan 2027. The other 27 were already right.
- [ ] **Activity Log** (live): one line, "Filled in the dates of 46 seasons, regions and events, from the dates sheet". ↶ takes all of it back at once.
- Dates changed in the app after the sheet was made are kept as they are in the app.
- Practice keeps its own dates. "Start over from the live app" brings the new ones.
- What follows by itself (b470): 20 past events with no rates of their own get the exchange rates of their last day, at most 10 an hour, so their dollar totals can move a little. ↶ on the dates does not take those rates back.
- Server: 3 rows written for the dates, then about 2 for each of the 20 events.
- Manual step: merge, then hard-refresh.
- Tests: test/dates603.js, and a copy of the live records compared with all 73 rows of the sheet. Nothing on a screen changed, so no phone check for b603.
