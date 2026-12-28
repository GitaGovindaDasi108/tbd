# b679: adding people in batches is live

Gita, 28 Dec 2026, 7:56 PM IST: "Make batch add to app permissions live." Everything in b677 goes together, since the batch add uses all of it.

Live, People (App Access)
- [ ] Add several people at once, with "Did you mean?" and one undo for the whole list.
- [ ] Add someone › Role › "No role yet"; they are listed first, under "No role yet".
- [ ] WhatsApp Number on the form, onto their Profile, filled in from Saved Contacts; a number already on a Profile is never changed.
- [ ] Signing in with no role: only the welcome page. Try again opens the app once they have a role.

Switches: PPL_ADD_ON (index.html), ADD_FREE_ON (core.js). Practice is unchanged.
Tests: test/addpeople677.js (56, live and practice), test/browser-addpeople677.js (119 on live, 119 on practice, at 320, 360, 390 and 1280).
The full list has the same 24 problems as before b677. Not tried on a real phone or with a real Google sign-in.
