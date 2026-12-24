# b571: Group Training (Training only)

Gita, 24 Dec 1:53 PM IST: "I need to be able to have a "Group Training" setting. I train groups of people to use the app, and I need to be able to see if they're using it correctly. ... When doing a group training, I'd like for everything to show on the summary lines who has done what." and "This should ONLY be for training mode, never in the live app".

Training only. App Developers see the button; it is for their own screen and kept on that device:
- [ ] Green banner in Training, Group: **Group Training: Off / On**.
- [ ] Sales Log and To Do (payments pending, pre-orders, change owed): "Recorded by", "Edited by" and "Delivered by" under each line, without opening it.
- [ ] Books in Transit: "Sent by" on the closed card, and in its WhatsApp report.
- [ ] Global Level's To Do Summary: the same under each item.
- [ ] Pre-orders fulfilled for another region, and the list of other regions' pre-orders.
- [ ] Transfer Log, Activity Log, Track Cash, Expense Log and counts: the names of b570, which were in Practice only.
- [ ] Tap a name: everything that person did (b570).

Not in the live app, Practice, Solo, or a trainee's screen. Turning it on writes nothing to Cloudflare.
Spreadsheet pre-orders carry no name: no person entered them in the app.

Builds on b570 (PR 314), included in the same PR.

Manual step: merge, then hard-refresh Training.

Tests: test/browser-grouptrain571.js (iPhone, Android and computer sizes; event, region, season, Global Level). Not tried on a real phone.
