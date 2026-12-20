# b492: add a To Do straight from the 🔔 (practice)

Gita, 20 Dec 9:36 AM IST: "I should be able to add a to-do directly in notifications".

- [ ] 🔔 Notifications › "On your To Do" heading has a **＋ To Do** button on the right (practice only; not for trainees). Where: open the bell in practice.
- [ ] It opens the same **Add a To Do** window (subject line + description). **Add** saves it to My To Dos and brings you back to the bell; **Cancel** also brings you back.
- [ ] The new item shows in the To Do panel › My To Dos, as before.
- [ ] Live: no change (no button).

Checked: browser test `test/browser-b492.js` at 390 px and 1150 px, nothing overflows in the bell. Cloudflare writes: one `setMyPref` row per Add, same as the existing Add a To Do.
Not tested: on a real phone.
Manual steps: merge, then hard-refresh practice.
