# b604: Big Books sold last year, at each event (26 Dec 2026)

Practice only (App Developers in 🧪 Practice space). The live app is unchanged.

- [ ] **Edit Location, Event tab** (Location Admin menu), and New event: a box "Big Books sold last year". Typed by hand; empty takes it away.
- [ ] **The event's Big Books card**: "Last year: N" under the number sold, only where a number was typed.
- [ ] **📋 WhatsApp report of the event** (book sales): "Last year - N Big Books Sold".
- [ ] **Activity Log**: one line with the name of who typed it; ↶ and ↷ work.
- Edit Location, practice: the Global / Season / Region / Event tabs at the top keep their height. On a small Android screen they were squashed out of sight; live still has this.
- Shown at the event only. Region, season and Global Level totals do not add last year up yet.
- Kept in one setting (`lastYear`). A save wrote 4 rows in the test. No last-year figures are in the code, because the repository is public.
- "Start over from the live app" keeps the numbers (b605).
- Manual step: merge, then hard-refresh practice.
- To go live: LASTYEAR_ON = true (index.html) and app.setLastYearOn_(true) and the `practice &&` in placeMetaSet (server/src/core.js, expenses.js), all together.
- Tests: test/browser-lastyear604.js (iPhone, Android and desktop sizes, keypad up, live unchanged). Not tried on a real phone.

## b605: the numbers filled in by Claude, not typed (26 Dec 2026)

Gita: "I want you to fill it out. I don't want to enter things by hand."

- [ ] Every event of Book Tour '27 with the same name and region as last winter's shows its number by itself, events made later included.
- [ ] A number typed by hand wins; emptied by hand, it stays empty; ↶ and ↷ work.
- Sent by Claude after the merge with the read-only key: `server/read-live.sh lastyear <season id> <list.json>`. The key can now change this one setting, in practice only. Live refuses it. The list stays out of this public repository.
- Going live also needs `lastyear-list` allowed on live (core.js) and the list sent there.
- Test: test/lastyearlist605.js.

## b610: live, and for every seller (26 Dec 2026)

Gita: "All sellers at all levels should be able to see this." "Make this live". This replaces the "practice only" lines above.

- [ ] Live app: "Last year: N" on the event's Big Books card, for everyone who sees that card.
- [ ] Sellers, Regional Sellers and the Sales Screen: "Last year: N Big Books" on the "Whole event" card.
- [ ] Live: the box in Edit Location (Event) and New event, and the line in the event's book sales WhatsApp report.
- [ ] Live: the tabs at the top of Edit Location no longer squash on phones.
- The read-only key can now also replace this one list on live (`server/read-live.sh lastyear`). It can change nothing else new.
- "Start over from the live app" brings live's numbers.
- After the merge: Claude sends the list to live. Until then live shows no numbers.

## b622: no box in New event (27 Dec 2026)

Gita: "Because last year's numbers are filled in by claude, we don't need the field that says, "Last year" when we make a new event."

- [ ] Live and practice: New event no longer has the box "Big Books sold last year". A new event with last year's name still shows its number by itself.
- Edit Location (Event) keeps the box, to correct a number.

Gita, the same day: "make this a checkbox option in the advanced reports, rather than having it be automatically added."

- [ ] Advanced › WhatsApp Reports, "3. Data To Include": a box "Big books sold last year", unticked each time. One line per event with a number, and a total when there is more than one.
- [ ] No report adds last year's line by itself any more. The 📋 report beside an event's sales used to; Advanced › WhatsApp Reports never did (it left the line out for places chosen there, which is why her Noida report had none).
