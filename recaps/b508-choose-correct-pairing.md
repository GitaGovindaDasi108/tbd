# b508: choose the correct name and number pairing (Gita, 20 Dec 2026, 2:21 PM IST, practice)

Gita: "if this happens again, and there are two numbers with two separate names, please build something where you can choose what is correct. I.e. This phone number is already listed as being associated with NAME. Which is the correct pairing? Give options. the newest pairing should not always win. What does always win is whatever the user puts in as their phone number and name in they are in the app itself."

**Practice only (client `CT_PICK_ON = PRACTICE_NEW`, server refuses `ctPair` on live):**
- [ ] On Save, a number already listed under another name opens **"Which is the correct pairing?"**: "This phone number (X) is already listed as being associated with NAME." Options: **NAME · X** or **(typed name) · X**. Cancel goes back to the form.
- [ ] A known name typed with another number: "NAME is already listed with the phone number Y." Options: **NAME · Y** or **NAME · (typed number)**. Choosing the typed number then asks whose that number is if it belongs to someone else.
- [ ] The choice is saved for everyone (one `_meta` row, `ctPair:<last 8 digits>`) and from then on beats every typed pairing, however new. The same choice again writes nothing.
- [ ] Someone's own Profile in the app always wins, with no question: their number brings in their app name, and their app name brings in their number.
- [ ] Shown in the Activity Log ("Chose the right contact: NAME with NUMBER") and undoable with ↶.
- Where to see it: practice, any name + phone box (Not Arrived Yet receiver, Transfer Stock new sub-warehouse, courier boxes), then Save.
- Look: the app's existing pick window (same as "Which Sub-Warehouse?"). Screenshots: project files b508/.

**Live:** unchanged (b506: one name, one number, newest wins, Keep/Use questions).

**Tests:** `node test/run-all.js` all clear (new `ctpair508.js` 8/8: one row, no write for the same choice, undo, log, any role, live refuses). `test/browser-b508.js` 30/30 practice, 4/4 live. `browser-b506.js` and `browser-b497.js` pass. Phone 390 px and desktop 1150 px: nothing spills.
