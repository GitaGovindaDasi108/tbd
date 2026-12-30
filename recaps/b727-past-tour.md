# b727: last winter's Book Tour inside the app (practice)

Gita, 30 Dec 2026, 10:55 PM IST: "From the book tour records from 2026 that you have in spreadsheets ... could you generate records here
inside that app?" On her card, 10:59 PM: "Sales, gifts, money and book costs".

Practice only, App Developers (`setPast_` in core.js practiceRules; a trainee is not shown the season). The figures are not in this
repository (it is public): they are sent once with the read-only key, after the merge:
`TBS_URL=https://tbs-practice.gitagovinda.workers.dev/ TBS_READ_KEY=dummy sh server/read-live.sh past <file outside the repo>`

- [ ] A closed season, "Book Tour '26", with its cities, events and dates, opened like any other (Global Level › Choose a season).
- [ ] Every sale, gift, donation, discount and handed-out pre-order in the Sales Log, with the buyer and note where the sheet has them.
- [ ] What the books cost, as one ordinary expense an event ("Other: Cost of books"), so Net Sales is right on the pages and in Finance.
- [ ] It counts in 2026 (Global Level › Show; Finance › Show), never in 2027. Dollars at each event's own last day.
- [ ] Its sales are to look at only: no Edit, Delete, receipt, dollars received or postage. Its closed bar says where it came from.
- [ ] No cash of it in Cash Tracker, My cash or due to Rasika; no To Do, bell notice, pending payment or stock from it.
- [ ] One line in the Activity Log; ↶ takes the whole tour back. "Start practice over" keeps it.

How: `_past` holds one row an event with its sales packed, alike ones counted together, so some fifty rows are read at Global Level and in
that season (nothing extra in any other season), and `_sales` is not touched. The page makes a sale of every copy (`pastIn`).
To go live (after Gita's yes): `setPast_(true)` for live, turn it on in test/mini.js too, then the same command without TBS_URL.

Tests: test/past727.js, test/browser-past727.js (made-up figures).
