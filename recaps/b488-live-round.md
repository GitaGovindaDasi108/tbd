# b486: Subtract Stock heading fits on a phone

Asked by Gita, 19 Dec 2026, 7:27 PM IST ("Shrink it").

- [ ] On a phone, the four-column stock tables (Subtract Stock, and Add Stock's "not there yet" table) have column headings in slightly smaller type (8.5 px, no extra letter spacing), so "CURRENT" no longer runs 3 px past its column. Live and practice. Desktop is unchanged.

Manual step: merge the PR, then hard-refresh live and practice.
Tested: test/browser-b485.js measures Subtract Stock at 390 px and 1150 px: nothing spills (36 checks pass).
