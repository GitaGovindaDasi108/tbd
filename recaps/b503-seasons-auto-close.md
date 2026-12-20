# b503 — Seasons close by themselves too, in practice (Gita, 20 Dec 2026, 1:31 PM IST)

Gita: "Seasons should auto close as well, in practice." (Follows b499 / PR 254 and b502 / PR 256. First numbered b500.)

- [ ] **Practice only:** a season closes by itself once every region in it is closed and no books are left in it (on shelves or on the way). These are Close Season's own two rules. Global Level never closes, and neither does a season with no regions.
- [ ] The notice goes to the **Season Lead and higher** (Universal): 🔔 › On your To Do › 🔒 Closed by itself, with Approve / Re-open. A Regional Lead does not get it.
- [ ] Re-open (from the notice, or Reopen Season) opens it, and from then on it is closed only by hand.
- [ ] Activity Log: "Closed season … automatically (every region closed, no books left)". Undo works like any close.
- [ ] Live: nothing changes (the server's auto-close is off on live).

Checked: test/reopen499.js now 28 checks, all pass; node test/run-all.js passes except test/appup483.js's write count, which also fails on main (it flips between 3 and 4); server build OK.
Not tested: the hourly check on the real practice server, a real email or phone push.

Manual: merge the PR (the server redeploys by itself), hard-refresh practice.
