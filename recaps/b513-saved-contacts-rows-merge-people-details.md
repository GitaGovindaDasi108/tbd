# b513: Saved Contacts as one-line rows with Go to ›, Merge with app profile, and editing app people's details (Gita, 20 Dec 2026, 9:24 PM IST)

- [ ] **Saved Contacts: A–Z, one line each** (live): ▸ name, what they are (Courier ×2, Receiver ×1, Sub-warehouse; hidden on a phone to keep one line) and number. Tap a name to open it: every batch they carried or received and every sub-warehouse they keep, each with **Go to … ›**, which closes the window and takes you to that place. ✎ Edit and 🗑 Remove are inside. See: App Development › 📇 Saved Contacts.
- [ ] **🔗 Merge with app profile** (live): pick the person in the app. From then on the contact is only in the app list, with that person's Profile name and number, and drops out of Saved Contacts and the courier and receiver lists as a separate name. Saved batches keep what was typed. It is one row, appears in the Activity Log and can be undone with ↶.
- [ ] **Edit app people's details** (practice, App Developers): Advanced › 👥 App Access › ✎ beside a name opens "App details": Name, WhatsApp Number, Email for Messages (what their own Profile holds). ↶ takes back all three together. The "App Access" link in Saved Contacts opens it.

Manual steps: merge, then hard-refresh live and practice. The server change deploys with the merge.

Tests: `node test/run-all.js` all clear. `test/browser-b510.js` 82/82 and `test/browser-b490.js` 32/32, at 390 px and 1150 px with nothing spilling. `test/names490.js` 15/15 (details editing, refused on live and for non-developers, ↶). Not tested on a real phone.
