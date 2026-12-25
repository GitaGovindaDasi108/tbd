# b584: seven features go live (with b583, the “My cash” permission)

Gita, 25 Dec 2026, 5:27 PM IST: "Push all this live" (the list of practice features that reach regional roles or below).

Live, everyone:
- [ ] To Do › **Show ▾**: one button with a tick list of the kinds, A to Z, in place of the row of buttons. Region, event and Global Level.
- [ ] 🔔 › On your To Do: your own To Dos, with Edit and ✓ Done. They count on the bell.

Live, whoever does the work:
- [ ] 🔔 › **Costs to enter**: printing and shipping costs you marked as not known yet, with Add cost. They also go to your push and email, if you have those on.
- [ ] **Label Boxes** To Do after you save a batch in boxes, with each box's label number.

Live, names in the logs:
- [ ] Transfer Log, Activity Log, Sales Log (Recorded / Edited / Delivered by), Track Cash, Books in Transit, Consignment and Expense Log. "Name not recorded" where nobody was saved.
- [ ] Region level and up can tap a name for "Everything NAME Did". Event Leads and sellers see plain names, on the logs they have.

Live, Regional Inventory Lead only:
- [ ] 🔔 Books in Transit only for batches they sent, watch, or are named to receive.
- [ ] No Add New Stock. Transfer stays. Someone who also holds a role that adds stock there keeps it.

Training follows live. Still practice only: Global Level's To Do for every region, the on/off ticks in Permissions, View as and its tools.

Cloudflare: names were already being saved, so showing them writes nothing. Label Boxes saves one To Do per batch sent in boxes. The rest only reads what the bell already reads.

Manual step: merge, wait a minute or two for the server, hard-refresh live.

Tests: test/browser-golive584.js (seven roles, four screen sizes, the live app), test/browser-who570.js, test/browser-todoreset572.js, test/browser-hqtodo396.js. Not tried on a real phone.
