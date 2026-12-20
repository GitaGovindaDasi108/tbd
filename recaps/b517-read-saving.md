# b517: the server reads far less (Cloudflare's daily 5,000,000 rows read)

On 20 Dec at 11:39 PM IST both servers went offline: Cloudflare's free daily limit of 5,000,000 rows read
for Durable Objects ran out (it resets 5:30 AM IST). Cloudflare puts the server to sleep a few seconds after
the last request; the next request wakes a server with an empty memory. Measured on a copy of the live
records (10:03 PM IST), rows read for one request on a just-woken server:

| Request | Before | After |
|---|---|---|
| Waking up | 224 | 2 |
| "Anything new?" check (every open app, once a minute) | ~4,700 | ~7 |
| Google's ask for emails (every minute) | 900+ (more with email turned on) | ~5 |
| The bell (every open app, once a minute) | ~2,100 | ~6 |

What changed (server only; nothing on screen):
- The hourly jobs (auto-close, event rates, the practice pre-order feed) remember when they last ran in one
  setting ("jobsAt"), so a woken server does not run them all again.
- The notification emails are worked out only after a save (or hourly), not on every ping and every minute.
- The bell's answer is kept in one row a person until a save, roles, settings, permissions, low stock lines,
  view as or the hour change it.
- Checking whether a table exists reads one line, not the whole table.

Writes added: one small row when the bell's answer changes for a person, and the jobs setting when a job runs
(well under 1% of the 100,000 daily writes).

Checks: run-all all clear (notify382 updated: a first look keeps one row, a second look writes nothing).
browser-mytodo387, browser-shipdel505 pass. browser-b382 fails the same way on main (before this change).
