# b515: Gita's Build Notes, round 2 (20 Dec 2026)

## Live (Gita, 20 Dec 10:53 PM IST, "push live"; built in another thread and folded in here)

- [ ] Auto-close of events and regions, Delegate on "You sent stock", 🔔 ＋ To Do, Global Level ＋ To Do and My To Dos, App Access one line per person, App details edit (✎ name, WhatsApp, email), the "Which is the correct pairing?" contact choice, and Search titles in Add Stock.
- Still practice: Did you mean, Multiple Destinations, Page N of M, Transfer in the Books menu.

## Practice only

- [ ] **Merging a saved contact fills in a missing number** (App Development › Saved Contacts › 🔗 Merge with app profile). If the contact has a phone number and the person's app profile has none, the number goes on their profile, and a toast says so. If both have a number (or a name), the profile's stays: what the person entered in the app wins. The number is never given to someone whose profile already uses it.
- [ ] **＋ at the top** beside 🛟 and 📝 opens Add a To Do.
- [ ] **Boxes fill the gaps, on every screen (on a computer).** Each half-width box goes under whichever column is shorter, straight under the box above it, so nothing is stretched and no gap is left under a box (for example, the To Do Summary at Global Level now has Books in Transit and Distribution by Title right under it). Boxes across the page still start below both columns. At a region the shelf and the Sales Log stay side by side, with the log reaching the shelf's foot. The page lays itself out again when a box grows or shrinks. Phones are unchanged: one box per line.

## Practice server (Build Notes)

- [ ] **Built notes move to Built by themselves.** Each build lists the notes it built. When it reaches the practice server (on merge), those notes move to Built, marked "Claude (bNNN)", once. That's one row per note, and nothing is written when there are no notes. A note you put back on To Build stays there. This merge moves b514's five notes and this round's three.

## Tests

- `node test/run-all.js`: all clear (appup483 failed once with 4 vs 3 rows written, then passed on four reruns and on the full rerun).
- New checks in bnote492: notes move to Built in a few rows, and one put back stays.
- Browser tests fold, drag, hq475, hqsw479, bnote492, mytodo387, transit, round7 and arrange give the same results as main (fold, b428 and arrange fail on main too).
- On a copy of the live records: no boxes overlap at Global Level, the Italy region or the season, and the layout doesn't loop. The header ＋ fits at 1150, 390 and 360 px (at 360 px the header buttons run to three lines). The phone-only profile update keeps the name and email.
- Not tested: a real phone.

## Manual steps

- Merge the PR. The Cloudflare server deploys by itself.
- Hard-refresh live and practice.
