# b498 — Closing checklist back on live (Gita, 20 Dec 2026, 12:22 PM IST)

Gita: "Move the closed event function back to practice, take it out of live. It doesn't work."
She chose "Closing with no checklist" on the card.

- [ ] **Live:** closing an event, region or season shows the "Before closing" checklist again, and the Close button waits until every box is ticked (as before b484).
      See: an event or region › Close Event / Close Region; season › Close Season.
- [ ] **Practice (App Developers and the owner only):** closing has no checklist, as it was. Trainees in practice see the live way (checklist).
- [ ] Flag: `CLOSE_CHECKS_OFF = PRACTICE_NEW` in index.html. Build b498 (`#bld`, `SERVER_BUILD`).
- [ ] Test updated: test/browser-round7.js now expects the checklist on live.

Checked: node test/run-all.js all clear; browser-round7 and browser-b468 pass; close windows for event and region at 390 px and 1150 px, live and practice: no overflow.
Not changed: server (the checklist was never checked by the server). browser-round3 already stops at the b311 menu check on main (not from this change).

Manual: merge the PR, then hard-refresh live and practice.
