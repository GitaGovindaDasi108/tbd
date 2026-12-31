# b729 — season, region, event in every place drop-down (31 Dec 2026, 9:45 AM IST)

Gita: "Any searchable drop down needs to have proper indentation to show the difference between the hiearchy. It needs to be organzied
by season, region, event - the indentations should follow. ... Please have the title "Event" above the "Events" indentation for clarity",
and "Right now, the activity log has no indentation on mobile."

Live:
- [ ] Phones: every searchable drop-down keeps its indentation. The full-screen list (b358) set its own side space on every row, which
  wiped out the indentation. Seen in Activity Log › Place.

Practice (PP_TREE_ON = PRACTICE_NEW in index.html):
- [ ] Every searchable drop-down with events in it goes season, region, "Event", events, each a step (14px) further in: Activity Log ›
  Place; Transfer, Add Stock and the other place boxes; the path at the top (▾ and "Events…"); Expenses › Where; People › Where; View as;
  WhatsApp Reports; Finance's search, path, Price per Book, Enter Dollars Received, Reimbursement Links.
- [ ] A season or region a list does not offer shows as a heading that cannot be chosen.
- [ ] Sub-warehouses sit under their region, before "Event"; a sub-region's events sit under it, with their own "Event".
- [ ] Under its headings an event shows by its name alone; once chosen the box keeps the full name.
- [ ] Enter takes what was found, not the season or region added over it.

Claude's calls: 14px a step; "Event" small, grey and bold like the app's other list headings; the path and Transfer Sales show only "Event"
over the events, as the season and region stand right beside them; lists of only seasons, or of one season's regions, stay as they were.

How: `ppIndex` / `ppPlace` read what a row is from its own id, so a list made later follows the rule by itself. comboBind, bindPlacePicker
and finBindSearch all draw with `ppTreeHTML`. Worked out only when a list opens; nothing on the server, no rows read or written.
To go live after Gita's yes: PP_TREE_ON = true.

Tests: test/browser-indent729.js (LIVE=1 for live). Not tried on a real phone (iPhone and Android sizes in Chromium).
