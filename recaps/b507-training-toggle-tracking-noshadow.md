# b507 — Training toggle, Solo in Training only, tracking numbers, no closed-banner shadow (Gita, 20 Dec 2026, 2:18 PM IST)

Gita: "The 'closed but still pending' banner still flashes when you open italy and the UK. Whenever a change is made to anything, there should never be shadows like this of what used to be." / "I need to be able to access the training space ... from practice, and then when it goes live, from live. I should be able to toggle that at will." / "practice doesn't need a solo/group function - only training." / "instead of saying courier on the one-line summary, it should show the courier name and tracking number ... a cool 'copy' thing immediately when you click it."

- [ ] **Live:** "Closed, but still has payments or pre-orders outstanding" (and the ✓ / • marks in the place pickers) shows only once the server has answered for that season in this visit, never from the copy kept on the device. Opening Italy or UK no longer flashes it. (Reproduced with a saved copy from before a re-open: 9–14 flashes before, 0 after.)
- [ ] **Live:** Books in Transit, a shipping-company batch: the one-line summary shows the courier (named from its tracking website, e.g. India Post) and the tracking number. One tap on the number copies it (✓ and "Tracking number copied"); the card does not open. The 📋 transit report names the courier too.
- [ ] **Practice:** App Developers have 🧪 Practice | 🎓 Training on the space banner. Training shows exactly what trainees see (only what is live), and the server treats you as a trainee there. Switch back at will; it stays on this device until you do.
- [ ] **Practice:** 👥 Group | 👤 Solo is now only in 🎓 Training (for App Developers who switched to it, until it goes live for every trainee: SOLO_ON = TRAINEE).
- [ ] Ready, not on: the 🎓 Training link in the live app's menu for App Developers (TRAIN_LINK_LIVE = true when Gita says live).

Checked: node test/run-all.js; test/browser-solo500.js (Practice ⇄ Training, Solo in Training, 390 px and desktop); screenshots of the transit summary with long tracking numbers at 390 px and desktop (nothing spills; an unknown courier's long website name shortens with …).
Not tested: on a real phone.

Manual: merge the PR (the server redeploys by itself), hard-refresh live and practice.
