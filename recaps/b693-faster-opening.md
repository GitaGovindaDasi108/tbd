# b693: the app opens faster on phones (live, Practice and Training)

Gita, 29 Dec 2026, 9:35 PM IST: "The app is still really slow to load on the phone. Please diagnose and fix."

**Causes:** (1) each merged version is the whole app to download again (about 1 MB), and on a weak signal opening waited for all of it;
(2) the page was drawn twice before it showed, and the book cards were measured list by list, each time laying out the whole page again.

- [ ] Same version as last time: opens from the phone after a quick check.
- [ ] New version: opens at once when it arrives within about 3 seconds. On a weak signal the version on the phone opens, with the latest
      records as always, and the new one is ready at the next opening. (Admins still see "Refresh to get it" once it is ready.)
- [ ] ↻ Refresh, "Refresh to get it" and the browser's own refresh always wait for the newest version.
- [ ] The page is drawn once before it shows. What it looks like is unchanged.

Measured (copy of today's live records, computer at a quarter of its speed, server asleep), before -> after:
4G about 4.2-4.3 s -> 2.8-3.2 s; weak signal 4.0-5.1 s -> 3.4-4.3 s; weak signal with a new version about 10 s -> 5.2-5.5 s;
4G with a new version, little change (4.2-5.7 s -> 4.3-4.9 s).
Server: no new requests, no rows written.
The first opening after this merge still goes by the old rules; the gain shows from the second.
Tests: test/browser-newversion693.js, browser-open668.js, browser-season672.js, browser-still675.js; the page compared box by box with the
version before, phone and computer (0 differences). Not tested on a real phone.
