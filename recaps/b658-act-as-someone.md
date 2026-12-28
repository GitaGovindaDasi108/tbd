# b658: Act as Someone, for App Developers (practice)

Gita, 28 Dec 2026, 1:55 PM IST: "I need an app developr override where I can actually operate as another user. (Fo rexmaple, I
need ot be able to Do something only Sri Kunda can do, and I need the app to record it as if Sri Kunda did it.)" Asked whether a
note of who really entered it, seen by App Developers only, is all right: "yes".

- [ ] PRACTICE › ☰ › App Development › 🎭 Act as Someone: choose a person (search by name, email or role).
- [ ] The app becomes theirs: their menu, places and permissions. A bar at the top says "Acting as …", with Someone else and
      Stop acting.
- [ ] Everything saved while acting is under their name: sales, cash confirmations, stock, expenses, the Activity Log.
- [ ] App Developers see who really entered it: at the bottom of the same window ("Done while acting as someone") and in the
      Activity Log's drop-down ("Entered by: …, acting as …"). Nobody else is sent it.
- [ ] ↶ ↷ while acting reach only what you did as them. Their own ↶ can also take it back, since it is theirs.
- [ ] A save made with no signal stays theirs, even if it goes out after you press Stop acting.
- Refused by the server: anyone who isn't an App Developer (Universal too), acting as the app's owner, and acting as someone
  without access. Phone notifications can't be switched on for them from your phone. Opening their help messages does not mark
  them as read.
- To go live: ACT_AS_ON = true in index.html and server/src/core.js. Tested switched on for live too.

Records changed: none. Rows: none extra; the note goes on the Activity Log row that is written anyway. Only a change that
writes no such row (a help message, who helps with what, low stock alerts) gets one row.
Tests: test/actas658.js (68, practice and live), test/browser-actas658.js (iPhone, Android, computer sizes; practice and live, 20
each). The app's own test list: 24 scripts fail, the same 24 as before this change. Not tested on a real iPhone or Android phone.
