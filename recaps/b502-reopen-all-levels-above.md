# b502 — Re-opening a place re-opens every level above it; closed places in Edit Location (Gita, 20 Dec 2026, 1:40 PM IST)

Gita: "if a lower-level location re-opens, it has to by nature of the request, re-open all the levels above. If italy
re-opens, then europe tour has to re-open. ... send it live immediately. Also, if a Location is closed, it still needs to
show up in "edit Location" - this is where, if neded, we can re-open things."

All LIVE:
- [ ] **Italy and The Manor put right, once, by themselves.** They were re-opened this morning before b499 went live, so
      Europe Tour '26 and UK stayed closed and hid them from searches (Add Stock, Transfer Stock). On the first request after
      this deploys, the app re-opens the closed levels above every place re-opened since 19 Dec that is still open:
      Europe Tour '26 (because of Italy) and UK (because of The Manor). The other UK events stay closed. Activity Log:
      "Reopened season Europe Tour '26 (Italy was re-opened)", "Reopened UK (The Manor was re-opened)". It runs only once.
- [ ] **From now on (already in b499):** re-opening an event re-opens its region and season; re-opening a region re-opens its season.
- [ ] **Edit Location shows closed places** (they were already in the lists): a closed season, region or event now shows
      "<name> is closed." with **↺ Reopen Season/Region/Event** (Universal and App Developers, like the other Reopen buttons).
      See: ☰ › Edit Location › pick a closed place.

Checked: new test/reopenfix502.js (6 checks) and test/reopen499.js pass; node test/run-all.js passes except test/appup483.js's
write count, which also fails on main (it flips between 3 and 4); server build OK. Browser: Edit Location on a closed event at 390 px and 1150 px,
no overflow; Reopen from there opens it.
Not tested: the one-time repair against the real live records (rehearsed on a copy of the same situation).

Manual: merge the PR (the server redeploys by itself), then hard-refresh live. Europe Tour '26 and UK open on the first use after that.
