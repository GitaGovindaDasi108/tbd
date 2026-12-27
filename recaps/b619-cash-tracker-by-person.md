# b619: the Cash Tracker by person (practice only)

Gita, 27 Dec 2026, 8:45 AM IST: "Cash tracker needs to be more personal. [...] There should be two columns only. My cash.
Cash with others."

Where: ☰ menu › 💵 Track Cash (region, event, season, Global Level), and 💵 Track Cash in the Finance portal.

- [ ] Two columns: My cash, and Cash with others (one total, with a drop-down by name). Each currency has its own line.
- [ ] Locations and Events: every open event of the season, and the regional warehouses. Cash is here until it is counted.
- [ ] A closed event disappears. One that still holds cash stays until the cash is with Rasika.
- [ ] People: the person who reconciles the cash, and Rasika Siromani. The drop-down shows which events or regional
      warehouses the total came from.
- [ ] Counted cash moves to the person who reconciles it by itself, once their count in Reconcile is saved.
- [ ] Transfer: Transfer All, or type an amount. A warehouse's cash goes to the person who reconciles it; their cash goes
      to Rasika.
- [ ] One ↶ takes back a whole transfer, and the Activity Log says who did it.
- [ ] Permissions: the cash person (any role), leads and Finance. A Finance Assistant looks only.

Choices made while building: cash a count did not find stays at the event as "Not found when it was counted"; cash handed
over but not confirmed says "waiting to be confirmed"; an old sale with only a name counts as mine when it is my name.

Going live: `CT_ON` in index.html and `CASH_PEOPLE_ON` in server/src/core.js. It leans on the Reconcile split, which is
practice only too.

Rows written: one for each event and currency in a transfer, plus the log.

Tests: test/cashperson619.js, test/browser-cashperson619.js (320, 360, 390 and 1280 wide).
