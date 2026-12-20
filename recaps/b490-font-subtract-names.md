# b490: title list font, Add Stock only adds, App Developers edit display names

Gita, 20 Dec 2026 (message in the checklist thread).

## Live (fixes and a revert)
- [ ] **Title list font.** Books › Add Stock (and Transfer): the open "Choose a title…" list, and a long language list, now use the same low-profile font as the box above it (Inter, 13 px, semi-bold; section headings like "BIG BOOKS" Inter bold 12 px). Before, the list used the old Marcellus font.
- [ ] **Add Stock only adds.** Books › Add Stock › "Already at the destination": the ＋ no longer flips to −, the "To subtract stock" step is gone, and the column heading reads "Add" (was "Add/Subtract"). The "Set" column is unchanged. Subtracting is done in Advanced › − Subtract Stock, which was never removed and is unchanged.


## Practice only
- [ ] **Edit display names.** People (App Access): App Developers see ✎ beside each person's name. It opens "Display name" with the current name; Save changes the name everyone sees for that person. One row written; undo with ↶; shows in the Activity Log as "Changed a display name to …". The live server refuses it until Gita makes it live.

## Not done
- Signature: already live since b488 (with Receipts); nothing changed here.

## Manual steps
- Merge the PR, then hard-refresh live and practice.

## Tests
- test/names490.js (9 checks): live refuses, only App Developers, empty or unknown refused, ↶ restores.
- test/browser-b490.js at 390 px and 1150 px, practice (30 checks) and live (22): fonts, no ＋/− switch, Subtract Stock still in Advanced, ✎ only in practice, nothing spills.
- browser-b485 updated to lower by Set (36 practice / 26 live pass). browser-addstock updated the same way, but it already stops earlier on main (a selectOption timeout), so its subtract part did not run.
- node test/run-all.js: all pass except appup483's row count check, which is flaky on main too (passes on re-run).
- Not tested on a real phone. The ✎ glyph does not draw in the test browser (font), but the button is there and clickable.
