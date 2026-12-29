# b713: the page at once, blank until its figures; faster everywhere (live, Practice and Training)

Gita, 29-30 Dec 2026: "Everything in the app from top to bottom should be instant." and "have the boxes hold the form of what they
will likely look like, but just blank until data". Also holds b712 (Global Seller, practice) and Sales to ship only in its own region.

- [ ] Opening: the page shows at once with its own boxes in their real place and size, blank, then the figures fill in. No old name or
      figure shows; nothing moves when they arrive. "Opening…" only if the answer takes over 4 seconds.
- [ ] The same when a season opened before is opened again, and on coming back after a while.
- [ ] Going to a region, an event or a season, and the redraw after a save: less work for the phone.
- [ ] A long Sales Log draws only the lines in view.

Measured on a copy of today's records. Page seen: computer 0.65 s -> 0.5 s; slow phone 2.5 s -> 1.7 s. Figures come when they did in b710.
Slow phone: opening a region 1.45 s -> 0.87 s, an event 0.72 -> 0.36, a season 0.75 -> 0.55.
Not tested on a real phone. Server: no new requests, no rows written.
Tests: browser-open668 (boxes blank and none moves), browser-season672, browser-instant710, browser-stuck700, browser-newversion693,
browser-still675, browser-offline, at iPhone, Android and computer sizes.
