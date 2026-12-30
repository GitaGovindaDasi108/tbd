# b723 — build notes round (practice notes, 30 Dec 2026, 10:01-10:14 PM IST)

All practice. Goes to the live app inside b724 (the combined merge from "Push 15 practice features live").

1. The year "Show" box beside the search. Gita: "Can it be inline with the location navigation and the search field?"
   Show sits in the toolbar after the search at every level. Computer: place path, search, Show on one line. Phone: the place
   path on its own line, then search and Show. Narrower box (150 px computer, 124 px phone; Claude's call). Test: browser-yrinline723.js.
2. "Devotees should be organized by their region" (Transfer Stock courier, viewing as Cakori): b721 already did it. Gita, 10:11 PM
   IST: "I see that the grouping i sfixed now". Marked built, no code.
3. Expenses For. Gita: "two boxes up there, Total Expenses (showig what it shows now), and then 'Expenses For' and then have a title
   based on the filter." With any filter (date range, Payment Type, type, status, search) a second tile "Expenses For" shows the
   filtered sum, the title (e.g. "25 Dec 2026 – 27 Dec 2026 · Other: Boxes"), an Expected line like the Total's, and the count.
   Claude's calls: with From/To set, Total Expenses stays the whole total; the title wording joined with " · ". Phone: the tiles
   stack. Flag EXP_FOR_ON. Test: browser-expfor723.js.
4. View as. Gita: "if I start in practice, I should return to practice. - this is an app-developer only feature". Viewing as
   someone shows their Training space, whose "Leave training" went to the live app. While viewing as, it now stops viewing and
   goes back to Practice, as Stop viewing does. Flag VA_LEAVE_ON (App Developer tool, PRACTICE_NEW || VA_TRAINEE). Test:
   browser-valeave723.js.

Checks passed: workergolden, buildtag, auth, bridge, readkey, browser-va717, browser-expfrom722, browser-open668, browser-same713,
browser-overlap715. Not tested on a real phone (emulated iPhone 390, Android 360, iPhone SE 320, computer).
