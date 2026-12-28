# b668: nothing old shows when the app opens, and it opens faster (live and practice)

Gita, 28 Dec 2026: "There was a flash of previous build old data when I loaded the app today. This should NEVER happen."
and "when opening on phones from the "Add to home screen bookmark" it is very slow."

**Cause of the flash:** the page was shown after 4 seconds whether or not the server had answered. On a phone that was last
visit's saved figures, which then changed.
**Cause of the slowness:** about half of the phone's work was one routine (balanced "a · b · c" lines) working out the whole
page's styles again for every line; the saved copy was drawn although nobody may see it; and the server was asked only after all that.

- [ ] Open the app: only the latest figures show. The totals card no longer changes just after opening either.
- [ ] More than 4 seconds: "Opening…" instead of the old page. More than 10: a button, "Open the copy saved on this phone".
- [ ] No signal: the saved copy opens as before, marked Offline. After 25 seconds with no answer it opens by itself.
- [ ] Put away 5 minutes or more and opened again: waits for a small check before it shows (not over an open window).
- [ ] Finance opened at its own address: never the old figures first.
- [ ] Fonts and pictures open from the phone; the newest are fetched behind (sw.js).

Folded in: b667 (PR 385, the cash bar live) and b669 (Refresh to get it opens the new version).
Server: no rule changes; the same requests as before, so no extra rows read or written on an ordinary opening.
Measured on a copy of live's records, computer slowed to a phone's speed (4x), server asleep: first shown about 7.0 s -> 2.5-3.5 s
on ordinary 4G; about 7.4 s -> 5.1-5.6 s on a weak signal.
Tests: test/browser-open668.js (390, 412, 1280; every frame read); page after opening identical, box by box, to before.
Not tested: a real iPhone or Android phone. A phone's own picture of the app, shown by the system while switching apps, is outside the app.
Not changed: changing season, and going into Finance from inside the app, still show the saved figures first.
