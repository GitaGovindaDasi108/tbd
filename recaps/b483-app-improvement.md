# b483: App Improvement (practice)

Asked by Gita, 19 Dec 2026, 5:54 PM IST. Everything here is **practice only** until she says to push it live.

- [ ] **Support › 💡 App Improvement** in the side menu, under Help Requests. Anyone signed in can use it (the Logistics menu too, like Help Requests).
- [ ] **Three questions, in her words:** "What isn't working or could be improved?", "Please describe the issue in as much detail as you can." and "Please propose a solution."
- [ ] **All three needed.** Send stays off until all three have words in them (screenshots alone do not count as a description). The server refuses one with a missing answer too.
- [ ] **📎 Add screenshots** under the description: several at once, each shown as a chip with × to remove. They open from the 🔔 like any other attachment.
- [ ] **It always goes to the app's owner** (Gita), whoever sends it.
- [ ] **🔔 › App Upgrades**, a section of its own (between Help and On your To Do), with its own Active / Delegated / Resolved tabs and a jump link at the top. Each shows 💡, who sent it, the three answers under their questions, the screenshots, their WhatsApp and email, Write back, Mark Solved and Delegate. Push and email follow her Notifications settings, the same as calls for help.
- [ ] The sender sees theirs in their own Help Requests and in 🔔 › Your requests. The Activity Log says "Sent an App Improvement to …".

Manual step: merge the PR (the Cloudflare server deploys on merge), then hard-refresh practice.

Tested: node test/run-all.js (all clear), new test/appup483.js (13 checks: all three needed, always to the owner, live refuses it for now, no more rows written than a call for help), new test/browser-appup483.js (36 checks at phone 390 px and desktop 1150 px, nothing spills, long names and ₹ / ₫ numbers). Bell tests b463, b467, b475, b482 still pass.
Not tested: a real phone, a real push or email. test/browser-b455.js already fails on main the same way (it still expects "Pass on", now "Delegate"), unchanged.
My picks, easy to change: the 💡 icon, its place under Support, and the line at the top of the form ("Goes to the app's owner, under App Upgrades. All three are needed.").
Not undoable with ↶ (like calls for help): the sender can Withdraw it, and either side can Mark Solved.
Cloudflare: one row per App Improvement (plus the Activity Log line), the same as a call for help; each screenshot is one row.
