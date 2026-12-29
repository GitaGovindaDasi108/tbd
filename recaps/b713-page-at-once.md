# b713: the page at once, blank until its figures; faster everywhere (live, Practice and Training)

Gita, 29-30 Dec 2026: "Everything in the app from top to bottom should be instant." and "have the boxes hold the form of what they
will likely look like, but just blank until data". Also holds b712 (Global Seller, practice) and Sales to ship only in its own region.

- [ ] Opening: the page shows at once with its own boxes in their real place and size, blank, then the figures fill in. No old name or
      figure shows; nothing moves when they arrive. "Opening…" only if the answer takes over 4 seconds.
- [ ] The same when a season opened before is opened again, and on coming back after a while.
- [ ] Going to a region, an event or a season, and the redraw after a save: less work for the phone.
- [ ] A long Sales Log draws only the lines in view.
- [ ] Computer: boxes no longer lie over one another after the page updates (a season's Distribution by Title over the box under it).
      Found on b586 (25 Dec) too: a box got its place before its cards got their width.
- [ ] A closed region or event opened with nothing new: the "Closed and settled" note and Reopen are there at once (missing since b710).
- [ ] Total Collections after such an opening: Net Sales and expenses are there (missing since b710).

Measured on a copy of today's records. Page seen: computer 0.65 s -> 0.5 s; slow phone 2.5 s -> 1.7 s. Figures come when they did in b710.
Slow phone: opening a region 1.45 s -> 0.87 s, an event 0.72 -> 0.36, a season 0.75 -> 0.55.
Not tested on a real phone. Server: no new requests, no rows written.
Every level drawn again after an unchanged opening, phone and computer: no difference. Tests: browser-same713 (new),
browser-open668 (boxes blank and none moves), browser-season672, browser-instant710, browser-stuck700, browser-newversion693,
browser-still675, browser-offline, at iPhone, Android and computer sizes.
