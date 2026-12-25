# b577: practice is lighter while it's open (practice only)

Gita, 24 Dec 11:43 PM IST: "Yes, please make practice a lighter load, as I have it open quite often"

Practice asks live for the pre-order sheet every 3 minutes while it is open. It went through all the pre-orders each
time, even when nothing had changed.

- [ ] Now it goes through them only when the sheet changed, or something was saved in practice, since the last look.
- [ ] A new, changed or removed line in the sheet still reaches practice on the next look, as before.

Rows read for one look, on a copy of the practice records, the server just woken: 1,728 before, 15 after when nothing
changed (about 34,000 an hour before, about 300 after). Nothing on screen changes, except the build number.

Manual step: merge, wait a minute or two for the server, hard-refresh practice.

Tests: test/pofeed577.js. run-all: the same 20 problems as on main, none new. No screens changed, so no phone or
desktop screen checks were run.
