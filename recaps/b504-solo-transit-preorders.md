# b504 — Solo training, a smaller Books in Transit box, pre-orders ready to deliver (Gita, 20 Dec 2026)

Combined build: this PR also carries b503 (seasons close by themselves in practice, PR 255, see b503-seasons-auto-close.md).

**Solo training (practice first).** Gita: "in the training space - have two settings: Solo, Group. This way if someone is training solo they can do whatever they want with data without affecting others." She chose "Phone, personal details hidden".
- [ ] 🧪 Practice banner has a 👥 Group | 👤 Solo switch, in the banner's own green. Group is the shared copy, as before.
- [ ] 👤 Solo makes your own copy, kept on this phone only. Saves there write **nothing** to Cloudflare and nobody else sees them. The app's own server code runs in the page (solo.js, vendor/sql-wasm.js).
- [ ] In the Solo copy, customers' and team members' names, phones and emails are stand-ins ("Customer 12", "Team member 3"). Your own name and email stay. Places, books, stock and money are as they are.
- [ ] Banner in Solo: "Start my Solo copy over" (a fresh copy of the shared space) and Leave practice.
- [ ] The copy stays on the phone after a reload; clearing the browser starts it fresh.
- [ ] Goes to 🎓 Training (everyone) when Gita says live: SOLO_ON = PRACTICE in index.html.

**Books in Transit box (live fix).** Gita: "please have that box window be as small as possible, so that the sales log can be as big as possible underneath it."
- [ ] Region page on desktop: Books in Transit is only as tall as its batches; the Sales Log under it takes the rest of the column. (It used to be stretched with empty space and the log squeezed.)

**Pre-orders (Gita: "I just think that '0 available' needs to go away", then chose "Keep them, ask to deliver").**
- [ ] Live: a book card says "N pre-ordered", never "· 0 free".
- [ ] Practice: To Do › Pre-orders rows whose book is on the shelf there show "📦 In stock · deliver now" and come first. The copies stay held for the buyer. The 📋 "Pre-orders — who is waiting" report marks them too.

Checked: node test/run-all.js all clear (test/appup483.js's write count flips between 3 and 4 on main too); test/solo500.js and test/browser-solo500.js (390 px and desktop: copy fetched once, 0 server writes in Solo, details hidden, kept after reload, start over, back to Group, nothing spills); screenshots of the transit box and pre-order rows at 390 px and desktop.
Not tested: Solo on a real phone against the real practice server (it needs this merge, which deploys the copy action); the copy check on Gita's real data was done on a read-only copy of live.

Not in this build yet (waiting on Gita's answers): Developer Override in View as; App Developers in Training.

Manual: merge the PR (the server redeploys by itself), hard-refresh live and practice.
