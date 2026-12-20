# b492: Build Notes for App Developers (practice)

Gita, 20 Dec 9:34 to 9:47 AM IST: "I need a special communication line with you that is just me to you." "I want it to be in the app so I'm not having to switch screens to do it. And it's an App-Developer role feature." "When I like a suggestion from a user and it doesn't need editing, I'd like to be able to push it straight to this feature." She chose **Practice first** on the card.

- [ ] **App Development › 📝 Build Notes** in the side menu (first item). Only App Developers see it; Universal and everyone else do not. It opens over whatever screen you are on.
- [ ] A box "What should be built or fixed?" with **📎 Add screenshots** (several at once) and **＋ Add to Build Notes**. Add stays off until there are words.
- [ ] Three tabs: **To Build** (with a count), **Built**, **Deleted**. Each note shows its words, screenshots as chips, who wrote it and when.
- [ ] On a To Build note: **✎ Edit**, **✓ Mark Built**, **🗑 Delete**. Built and Deleted notes have **↺ Back to To Build** / **↺ Put back**.
- [ ] **📝 To Build Notes** on every App Improvement, in 🔔 › App Upgrades and in Support › Help Requests. It copies the three answers and the screenshots as they are, saying whose it was. Pressed twice, it is added only once.
- [ ] Every App Developer sees every App Developer's notes (one shared list).
- [ ] Activity Log: "Added a build note", "Edited a build note", "Marked a build note built", "Deleted a build note", "Put an App Improvement from … in the build notes". The note's words are never in the log, so Universal users reading the log do not see them. ↶ / ↷ take each one back.
- [ ] Live: no change (no menu item, no button; the live server refuses Build Notes for now).
- [ ] For Claude: `server/read-live.sh buildnotes` reads the notes, and `server/read-live.sh file n_…` reads a screenshot named in a note (no other file). Read only.

Manual steps: merge the PR (the Cloudflare server deploys on merge), then hard-refresh practice.
So Claude can read practice notes (once): Cloudflare › Workers & Pages › **tbs-practice** › Settings › Variables and Secrets › add a **Secret** named `READ_KEY` (the same phrase as on tbs-server is fine). Then, in the Claude project's cloud environment, allow `tbs-practice.gitagovinda.workers.dev` and save the same key for it as a network secret (Authorization: Bearer), like tbs-server has. Until then, Claude cannot read notes written in practice.

Tested: new test/bnote492.js (22 checks: App Developers only, one row per change, unchanged saves write no note row and no log line, ↶ / ↷, App Improvement added once, the read-only key reads only notes and their screenshots, live refuses). New test/browser-bnote492.js (48 checks at 390 px and 1150 px with long names and ₹ / ₫ numbers: nothing overflows, menu row fits, add / edit / built / delete / put back, the 🔔 and Help Requests buttons). Also passed: browser-appup483, browser-b458, browser-b492 (bell To Do), readkey. node test/run-all.js: everything passes except appup483's "no more rows written than a call for help", which flips between 4 vs 4 and 4 vs 3 from run to run on main too (a timing-dependent setting write), unchanged by this build.
Not tested: a real phone; reading practice notes with the key (needs the Cloudflare step above).
Cloudflare: one row per note added or changed, plus its Activity Log line. Opening the list writes nothing. Each screenshot is stored as before (one row per part).
My picks, easy to change: the 📝 icon and name "Build Notes", its place first in App Development, the line at the top ("Only App Developers see these. When you are ready, tell Claude "build my notes"."), the three tab names, and that deleted notes are kept under Deleted.
