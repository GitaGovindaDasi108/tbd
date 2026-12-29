# b710: the app opens faster on phones and computers (live, Practice and Training)

Gita, 29 Dec 2026, 11:06 PM IST: "the opening is still slow. It needs to be instant." and "Opening the app. On web on phone, everywhere."

**What had changed** (older versions run on today's records): up to 25 Dec (b586) the app opened with last visit's figures and changed
them a moment later. Since b668 (28 Dec: old data must NEVER show first) it waits for the server's answer, and everything else came one
after the other: is there a newer version, read the program again, wait for the records, then draw.

- [ ] Opening: the version on the device opens at once; whether there is a newer one is asked at the same time, not first. A newer one
      that comes within 3 seconds is still the one that opens, before anything is seen.
- [ ] Opening: the page is drawn, out of sight, while the server answers. Same records: it only has to be shown. Changed: drawn again first.
- [ ] Opening: the program is kept so that the browser does not read it all again each time.
- [ ] Switching to a season opened before: not drawn twice when nothing in it changed.
- [ ] Old figures still never show first.

Measured (copy of today's live records), b702 -> b710:
computer 1.0 s -> 0.7 s; computer with the server asleep 1.9 s -> 1.4 s; slow phone 3.8 s -> 2.8 s; slow phone, server asleep 3.4 s -> 2.8 s.
What is left on a computer is the server's own answer. Not tested on a real phone.
The first opening after this merge still goes by the old rules; the gain shows from the second or third.
Server: no new requests, no rows written. Tests: test/browser-instant710.js, browser-newversion693.js, browser-open668.js,
browser-season672.js, browser-stuck700.js, browser-offline.js, at iPhone, Android and computer sizes.
