# b672: switching season and going into Finance never show old figures first (live and practice)

Gita, 28 Dec 2026, 4:42 PM IST: no old data may ever flash, "on every aspect of the app".

- [ ] Season menu: a season opened before waits for the latest ("Opening…" if that takes a moment); the top bar stays.
      When nothing was saved anywhere since, it still opens at once.
- [ ] Finance Portal: "Adding everything up…" until the latest are in, instead of last time's figures.
- [ ] No signal: the saved copy still opens. After 10 seconds a button offers it; after 25 it opens by itself.

No new kinds of server request. Records changed: none.
Tests: test/browser-season672.js (390, 412, 1280; every frame read; it fails on the build before). Not tested on a real phone.
Not changed: choosing a place in another season inside Add Stock or Transfer still lists the saved counts while the latest load.
