# b700: "Opening…" no longer stays for long (live, Practice and Training; computer and phones)

Gita, 29 Dec 2026, 9:53 PM IST, from a computer: "On the desktop app too. It says ... opening for long time. Is this also fixed in this update?"
b693 did not fix this one.

**Cause (reproduced):** the page waited for one request to the server. When that request was never answered (a computer waking up, a
connection that died quietly), "Opening…" stayed for the full 25 seconds. The server itself answers in under a second, about 2 at worst.

- [ ] Opening the app: no answer in 4 seconds, and it asks again and takes the first answer. 25 s -> about 4 s.
- [ ] Back to the tab after 5 minutes or more, nothing saved meanwhile, connection alive: the page shows at once, with no "Opening…".
- [ ] Back after the computer slept: asked again the same way, and a dead live connection is replaced. 25 s -> about 0.4 to 4 s.
- [ ] Switching season or going to Global Level: the same second ask. 27+ s -> about 4 s.
- [ ] Old figures still never show first.

Server: an ordinary opening asks for nothing more than before. A second ask happens only after 4 silent seconds; it writes nothing (a season switch may note the chosen season once more).
Tests: test/browser-stuck700.js (PAGE=an older index.html to compare), browser-open668.js, browser-season672.js, at iPhone, Android and
computer sizes. Not tested on Gita's own computer or a real phone.
