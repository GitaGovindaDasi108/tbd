# b604: Big Books sold last year, at each event (26 Dec 2026)

Practice only (App Developers in 🧪 Practice space). The live app is unchanged.

- [ ] **Edit Location, Event tab** (Location Admin menu), and New event: a box "Big Books sold last year". Typed by hand; empty takes it away.
- [ ] **The event's Big Books card**: "Last year: N" under the number sold, only where a number was typed.
- [ ] **📋 WhatsApp report of the event** (book sales): "Last year - N Big Books Sold".
- [ ] **Activity Log**: one line with the name of who typed it; ↶ and ↷ work.
- Edit Location, practice: the Global / Season / Region / Event tabs at the top keep their height. On a small Android screen they were squashed out of sight; live still has this.
- Shown at the event only. Region, season and Global Level totals do not add last year up yet.
- Kept in one setting (`lastYear`). A save wrote 4 rows in the test. No last-year figures are in the code, because the repository is public.
- "Start over from the live app" clears what was typed in practice.
- Manual step: merge, then hard-refresh practice.
- To go live: LASTYEAR_ON = true (index.html) and app.setLastYearOn_(true) and the `practice &&` in placeMetaSet (server/src/core.js, expenses.js), all together.
- Tests: test/browser-lastyear604.js (iPhone, Android and desktop sizes, keypad up, live unchanged). Not tried on a real phone.
