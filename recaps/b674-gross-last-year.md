# b674: gross sales compared with last year, in WhatsApp Reports (28 Dec 2026, practice only)

Gita: "I want to also be able to generate a last years gross sales comparison. This does not need to show anywhere but in whats app reports at this moment."

- [ ] Advanced › WhatsApp Reports, "3. Data To Include": a box "Gross sales compared with last year", under Collections by payment. Unticked each time.
- [ ] The report: for each event, Last year, This year and Difference (with %). An event with no sales yet says so.
- [ ] A region, sub-region, season or several places: every event, then a total of the events with sales in both years. New events with no figure for last year are named at the end.
- On no other screen. Only for those who can open WhatsApp Reports and see money; no seller, lead or inventory role is sent the figures.
- This year's figure is the report's own Total Collections: money in hand, all titles, donations included; not consignment, nothing still owed.
- Last year's is worked out the same way from the sheets, line by line, and includes pre-orders handed out at the event.
- Money in other currencies is counted in rupees at the event's rate, marked ≈.
- Nothing is typed: Claude sends the list to practice after the merge (`server/read-live.sh lastyear`, a `gross` beside each `sold`). The figures are not in this public repository.
- "Start over from the live app" keeps them. No new writes in daily use; one setting when the list is sent.
- To go live: LYGROSS_ON = true (index.html), app.setLyGrossOn_(true) always (server/src/core.js), then send the list to live.
- Tests: test/browser-lygross674.js (iPhone, Android and desktop sizes), test/lastyearlist605.js, test/browser-lastyear604.js. Not tried on a real phone.
