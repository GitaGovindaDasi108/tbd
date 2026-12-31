# b737: Backup now

Gita, 31 Dec 2026: "Can we add a "Backup now" option in app developer?"
Live, App Developers only.

- [ ] **App Development › Backups › Backup now** saves a full copy to the same private Google Drive folder at once, and the window then shows it with the name of who pressed it.
- [ ] These copies are named "Book app copy asked for ...". The newest 14 of them are kept, apart from the 14 nightly ones, so pressing it often never removes a nightly copy.
- [ ] The missed-night warning looks at the nightly copies only.

Needs the new Code.gs pasted into Apps Script and deployed as a new version. Not in practice: practice is not connected to Google Drive.
Tests: test/backup736.js, test/browser-backup736.js.
