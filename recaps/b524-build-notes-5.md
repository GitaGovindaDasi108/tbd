# b524: Build Notes round 5 (practice first)

From Gita's Build Notes, 21 Dec 2026 (IST). All of this is in 🧪 Practice only (flag `BN5_ON = PRACTICE_NEW`, class `html.bn5`). The note ids are listed in Code.gs `BUILT_BY_CLAUDE_.b524`.

- [ ] **List view, warehouse lines on one line.** Global Level › Delhi Warehouse (Global), set to lines with ▦. Each line is name · Stored At bubbles · stock, 38px tall and 5px apart. Prices are left off these lines, as on the title lines. On a phone the bubbles drop to a second line.
- [ ] **Transfer › ＋ Multiple Destinations.**
  - When From is a warehouse, its sub-warehouses' books count too. Each line has a "taken from" drop-down (warehouse or sub-warehouse, with the copies left), so there is no more "Nothing is on this shelf" dead end.
  - Only books that are actually there are offered.
  - The destination page has a Search titles box, the same one Add Stock uses.
  - Once every language of a title is on a line, that title drops out of the other lines' lists. This works in Add Stock › Multiple Destinations too.
- [ ] **Transfer From lists Global Level's sub-warehouses** (and another season's) under their warehouse.
- [ ] **Review page:** Books says "In Transit" or "Already At The Destination", and each count sits just after its title on a dotted line.
- [ ] **🔔 "You sent stock to …"** also lists batches whose two ends are outside the season you're in, such as a batch sent to Delhi Warehouse (Global). Those were the missing "2 Seasons and 1 Govardhana" to Aman Dua. The place now reads "Delhi Warehouse (Global)".
- [ ] **Transfer log.** A sub-warehouse of Global Level or of another season is named ("Danvir Nitai Prabhu (storing books) to Delhi (Warehouse)", where it used to read "A place no longer listed"). A sub-warehouse or event deleted from now on reads "NAME (No Longer in System)", from a `_meta` row `gone:<id>` written when it is deleted.
- [ ] **Training for everyone.** Viewing as anyone who isn't an App Developer, the menus say 🎓 Training. App Developers keep 🧪 Practice and 🎓 Training.
- [ ] **Recording Training Videos.**
  - There is no App Development in the menu, and no 📝 in the header or in the windows' title bars.
  - ☰ › Profile has ⏹ Stop recording · 📝 Build Notes under the name and contact fields.
  - Viewing as someone without recording keeps Build Notes as before.
- [ ] **View as** starts its Place at where you are standing (your event, region or season). A role viewed at that same place opens right there.
- Not built yet (waiting on Gita's choice on a card): Developer Override as a "star", and pushing settings from Training Group to every training space. The notifications-by-zone note still waits on her answers.
- Checked:
  - Harness on live and practice data, at 390px and 1400px: no overflow in list view or on the Transfer pages.
  - `node test/run-all.js`: all clear.
  - `browser-b493` (wording updated to "Already At The Destination"), `b497`, `b510`, `viewas417`, `transit` and `b492` pass.
  - `browser-b305` and `browser-b310` fail the same way on main.
