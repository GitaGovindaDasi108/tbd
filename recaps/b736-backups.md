# b736: backups

Gita, 31 Dec 2026, 12:22 PM IST: "Let's build both" (the nightly full copy in Google Drive, and Cloudflare's 30-day rewind).

- [ ] **Nightly copy (live, once Code.gs is deployed in Apps Script).** Just after 5:35 AM IST a full copy of the records, settings, people and roles is saved in a new private Google Drive folder, "Book app nightly copies (private)". The newest 14 are kept, older ones go to Drive's trash. Screenshots and receipt pictures are not in it; the copy counts them. It writes one row a night. A failed copy is tried again half an hour later. A copy with far fewer records than the last removes no older one.
- [ ] **App Development › Backups (App Developers only).** Live shows the last copy and a button to its folder. It warns when no copy has been saved for a day and a half.
- [ ] **Load a copy back (practice).** Choose a copy from the folder and practice becomes it, except Build Notes, which stay.
- [ ] **Go back in time (practice).** Everything goes back to a chosen moment in the last 30 days. If Cloudflare does not allow it, the window says so.
- [ ] Both ask first, are listed with who did them, and have Undo where Cloudflare allows the rewind.

Tests: test/backup736.js, test/browser-backup736.js. Not tested: the real rewind on Cloudflare, the real save into Google Drive, real phones.
