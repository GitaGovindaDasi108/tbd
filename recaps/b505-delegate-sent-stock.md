# b505 (ships in combined build b506) — Delegate a batch you sent, for someone else to watch (Gita, 20 Dec 2026, 2:02 PM IST)

Gita: "for tasks I create by doing an operation in the app, I should be able to delegate that task to someone else if I
want. For example, I sent 5 books to vishal, I should be able to give that to someone else for monitoring." Then: "For
delegating a task - allow me to choose. Maybe it's active for both of us for different reasons."

All PRACTICE only (not for trainees; the live server refuses it):
- [ ] **Delegate on "You sent stock to …"** (🔔 › Requests for you › Active). Tap the item: it opens to the books on the way
      and a **Delegate** button.
- [ ] **Delegate these books** window: Delegate to (search the app's people), Note for them (optional), and the tick
      **Keep it in my Active too**. You choose each time.
- [ ] **Ticked:** it stays in your Active and shows "Also watching: NAME"; it is in their Active too.
- [ ] **Not ticked:** it leaves your Active and shows under **Delegated** as "Delegated to NAME".
- [ ] **The person you chose** sees "Gita Govinda sent stock to Vishal." in their Active, with "Delegated by Gita Govinda:
      “your note”", and can Delegate it on in turn.
- [ ] **Once the books are received** it moves to Resolved for everyone.
- [ ] **Activity Log**: "Delegated watching the books sent to Vishal to Rocco (still watching it too): “note”". ↶ undoes it.
- Universal can delegate any batch; everyone else only a batch they are watching.
- Cloudflare: one cell on the batch's own row (5 rows written per delegation, counted in the test, including the Activity Log).

My pick (easy to change): the window title "Delegate these books".
Payment plans already had Delegate (since b468), so they were left alone.

Checked: new test/b505.js (15 checks: delegate, keep or not, refusals, ↶, live refuses) and test/browser-shipdel505.js
(22 checks at 390 px and 1150 px: bell, window, Delegated tab, no overflow, no page errors). node test/run-all.js all clear.
test/browser-b472.js has the same 8 "Transfer Stock" failures as on main.
Not tested: on a real phone; no push or email goes to the new person (the "You sent stock" item never had one).

Manual: merge the PR, then hard-refresh practice.
