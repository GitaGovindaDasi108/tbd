# b669: "Refresh to get it" opens the new version (live)

Gita, 28 Dec 2026, 4:42 PM IST: "When the app says, "Refresh to get the new version" the new version should actually load. Right
now ... not happening sometimes. I still get refreshed to the current version."

Cause: the app fetched the new page ahead of time, but the page's keeper on the device (sw.js) falls back to the copy it keeps
as "index.html" when the page takes more than 6 seconds to start arriving, and that copy was still the old one.
- [ ] LIVE + practice: once the new page is fetched, it is also kept as that copy (pageNewCheck in index.html), so the
      refresh opens the new version even on a slow signal.

Tests: pageNewCheck run in a browser with the page's keeper storage: the kept copy becomes the new page. Not tested on a real
phone, or with a real slow signal.
