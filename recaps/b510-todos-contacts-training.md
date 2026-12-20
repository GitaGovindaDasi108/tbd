# b510: To Do look, Saved Contacts, two registries, Training in the menu, Solo with real details (Gita, 20 Dec 2026)

- [ ] **My To Dos fit the To Do panel** (LIVE): a to-do's subject now uses the same font as the panel's other rows (Inter 13px bold plum), and its description matches a row's note (12.5px muted). The heading's "＋ To Do" is in Inter, not the heading's serif. See: any place › To Do panel › My To Dos.
- [ ] **App Development › 📇 Saved Contacts** (practice, App Developers): the couriers, receivers and sub-warehouse keepers typed into the app, A–Z, with a search box and where each one is used. ✎ Edit changes a name or number, and a number that already belongs to someone else is refused. 🗑 Remove takes a contact off the list. Each change is one row, appears in the Activity Log and can be undone with ↶. Saved batches keep what was typed. People who use the app are not listed: their Profile is always used.
- [ ] **Two registries** (practice): Delegate to, "Who should field it?", support "Goes to" and the payment-plan local contact offer only people who use the app. Courier, receiver and sub-warehouse keeper boxes offer people who use the app plus the typed-in devotees.
- [ ] **🎓 Training is its own App Development item** (practice): the 🧪 Practice | 🎓 Training toggle is gone from the banner. In Practice, App Development › 🎓 Training opens Training. In Training, App Development › 🧪 Practice goes back, and "Leave Training" goes to live. The live app's Training link stays off until you say so (TRAIN_LINK_LIVE).
- [ ] **Solo works exactly like the app** (Training): the Solo copy keeps real names, phones and emails, with no more "Team member 3" or "Customer 74". It still changes only your own copy. A Solo copy made before this still has stand-ins: tap "Start my Solo copy over" once.
- [ ] **Start practice over keeps the Build Notes** (practice; from another thread, folded in).

Manual steps: merge, then hard-refresh live and practice. The server change (Saved Contacts, Solo, practice reset) deploys with the merge.

Tests: node test/run-all.js passes. New test test/browser-b510.js (58/58, 390 px and 1150 px, no overflow). browser-solo500, browser-mytodo387, browser-b492, b497, b506 and b508 all pass. browser-b455 has 2 failures ("a call for help has Mark Solved and Pass on"), and the same 2 fail on main.
Not tested: a real phone.
