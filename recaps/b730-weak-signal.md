# b730: opening on a weak signal (Gita, 31 Dec 2026, 10:12 AM IST)

"A new version no longer holds up opening on a weak signal": "It's still sluggish. Please test and fix."
"A stuck "Opening…" takes about 4 seconds": "can we get this down to even less?"

What held it up, measured on a copy of the live records on slowed signals:
- `config.js` was asked from the network at every opening, up to 6 seconds, and the whole app waited for it. Now opened from the phone, the newest fetched behind (`sw.js`).
- A new version (about 1 MB) came down at the same time as the records. Now only "is there a newer one?" is asked (HEAD); on a weak signal it is fetched once the records are here. An opening waits for it at most 1 second (was 3).
- All the records were sent at every opening (20 to 80 KB). The phone now sends a short mark of each part it has (`stateMarks`), and the server leaves out the parts that are the same (`onlyNews` in `server/src/core.js`). Nothing extra is read or written there. If a kept part is not as marked, the whole is asked for.
- The activity log (117 KB) is fetched ahead only when something was saved since.
- A silent request is asked again after 1.5 seconds and once more at 4 (was 4, once).

Seconds until the figures show (phone-size browser on a computer, not a real phone):

| Signal | b728 | b730 |
|---|---|---|
| Weak, nothing saved since | 2.8 | 1.3 |
| Weak, something saved since | 2.9 | 1.5 |
| Weak, a new version waiting | 4.5 | 1.8 |
| Very weak, nothing saved since | 7.4 | 2.9 |
| Very weak, a new version waiting | 12.4 | 2.9 |
| Weak, the first request lost | 6.6 | 2.6 |

Tests: `test/browser-weak730.js` (new), `browser-stuck700`, `browser-newversion693`, `browser-open668`.
