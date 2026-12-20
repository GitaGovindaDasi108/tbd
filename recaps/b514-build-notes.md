# b514: Gita's Build Notes (20 Dec 2026)

Built from Gita's six open Build Notes. She confirmed the list at 10:03 PM IST.

## Live (fixes)

- [ ] **Books in Transit shows at Global Level again.** Since b477 hid the Sales Portal at Global Level, the Books in Transit cards were hidden with it. A batch coming to Global Level (the 50 Adventures (English) from Harper Collins) could not be seen or marked as arrived there, and "Global Level · Go ›" in the To Do Summary led nowhere. The cards now sit under the To Do Summary at Global Level. Where to see it: Global Level, under To Do Summary. The placement was my pick and is easy to move.
- [ ] **A batch's receiver is shown as whoever their phone number belongs to.** The Harper Collins batch was typed as "Anmol Store" with Danvir Nitai Prabhu's number. It now shows Danvir on its card, in its 📋 Books in Transit report, in the 🔔 "You sent stock" line and in App Development › Saved Contacts, where it used to be listed under both names. Anmol Store keeps only the Mumbai batch. Nothing stored is rewritten (0 Cloudflare rows). A batch with no number shows the name typed, as before.

## Practice only (App Developers see it in the practice space)

- [ ] **＋ To Do at Global Level.** The To Do Summary has ＋ To Do, and your own To Dos come first under "My To Dos", with a Show filter and in its 📋 report. Each person sees their own To Dos, as at every other level (they are kept with each login). The season, region and event levels already had ＋ To Do, and I checked that they still do.
- [ ] **App Access, one line per person.** Each line shows ▸ name, role and ✎. Tapping it opens their email, WhatsApp number, each role (with ✕ and the Training only steps), ✎ Edit and ＋ Assign another role. It has the same look as Saved Contacts. Where to see it: App Access.
- [ ] **Build Notes save by themselves.** A note saves about 1.5 seconds after you stop typing, and also when you close the window. "✓ Saved" shows under the box, and "＋ New note" starts the next note. Editing a note saves the same way, with Done to finish. Each save changes only that one row, and only when the words changed.
- [ ] **Build Notes from anywhere.** 📝 sits beside the ? of every window, and beside 🛟 at the top of the page. Build Notes open in their own panel over whatever is open. On a computer the panel sits at the right, and the window behind stays clear and usable: no blur, no dimming, and you can still scroll it. Closing Build Notes leaves that window as it was. The placement and the no-dimming were my picks.

## Tests

- `node test/run-all.js`: all clear.
- Browser tests: browser-transit, mytodo387, hq475, hqsw479, shipdel505, appup483 and bnote492 (updated for autosave and 📝, 58 passed) all pass. browser-hq, browser-hqtodo396 and browser-b428 fail on main too, so those failures were there before this build.
- Checked on a copy of the live records in a real browser, at 390 px and 1150 px: Global Level transit, Saved Contacts for Anmol Store and Danvir, To Do Summary, App Access, and Build Notes over People. Nothing overflows.
- Not tested: a real phone.

## Manual steps

- Merge the PR. The Cloudflare server deploys by itself.
- Hard-refresh live and practice.
