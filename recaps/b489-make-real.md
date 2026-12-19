# b489: Let Practice only roles into the real app

Asked by Gita, 19 Dec 2026, 9:34 PM IST: "I need a way to transform practice-only permissions to real permissions. Now that a batch has gone through the training, they are ready to be let into the real app."

- [ ] **One at a time.** In People (Advanced › People, or App Access), each role marked 🧪 Practice only has a **Let into the real app** button. It asks first, then makes it a real role, with the same role at the same place. The person can use the real app straight away.
- [ ] **The whole batch.** At the top of People, a box says how many Practice only roles there are, with **Let all N into the real app**. It asks first, then makes every one real.
- [ ] Undoable with ↶ (the role goes back to Practice only), and listed in the Activity Log.
- Who can do it: whoever could give that role at that place, the same rule as giving a role. Someone who already had the same real role keeps just one.
- Button wording, box and placement are my picks and easy to change.

## Manual steps
Merge the PR (the Cloudflare server deploys itself on merge), then hard-refresh the live app.

## Tested
- node test/run-all.js: all clear apart from test/appup483.js's "rows written" check, which sometimes reads 4 vs 3 on main as well (timing). It passed when run again. New: test/makereal489.js, 10 checks: one role, undo, the whole batch, duplicates, who may, and the trainee getting into the real app afterwards.
- test/browser-b489.js at phone 390 px and desktop 1150 px: the buttons show, nothing spills, and the "asks first" step. browser-b472 still passes.

## Not tested
- A real trainee signing in to the live app.

Cloudflare: one row per role let in.
