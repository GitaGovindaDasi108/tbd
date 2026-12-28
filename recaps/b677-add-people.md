# b677: add people with no role, several at once, with their phone numbers

Gita, 28 Dec 2026, 7:03 PM IST: "Please allow me to add people to the app without roles, also please allow me to batch add people to
app. Like with the batch add, be flexible and ask, 'did you mean?'", "if I have phone numbers, please auto-fill that in their
profiles", and at 7:06 PM IST the words of the welcome page. Practice first (PPL_ADD_ON in index.html, ADD_FREE_ON in core.js).

Practice, People (App Access)
- [ ] Add someone › Role: "No role yet" is the first choice. Where goes away, the button says "Add to the app".
- [ ] Add someone › WhatsApp Number: goes on their Profile. A number in Saved Contacts for that name fills in by itself.
- [ ] A number someone already has on their Profile is never changed.
- [ ] Add several people at once: one person per line, any order (name, Google address, phone, role, place), or a CSV file.
      "Role if a line has none" and Training only are for the whole list.
- [ ] Check your list: every line in boxes. "Did you mean ...?" with Yes / No for a mistyped address, a person already in the app and a
      similar name in Saved Contacts; a misspelt role or place is worked out and said. Approve ticked or Approve all.
- [ ] People with no role are listed first, under "No role yet": Edit, Delete, Give a role. The first role takes its place.
- [ ] One undo takes back the whole list, one redo puts it back.
- [ ] Signing in with no role: the welcome page in Gita's words, with the App Developer who added them (else the owner) and their
      WhatsApp. The server refuses everything else: no sales, stock, cash or names.

Who: anyone who may give roles. People with no role are seen by Universal, App Developers and whoever added them. They are not offered
for delegating, since they cannot see the app.
Stored as one grant_ row of role 'N', kept out of every list of roles (auth.js). 20 people with phones write about 61 rows.
Tests: test/addpeople677.js (29), test/browser-addpeople677.js (111 at 320, 360, 390 and 1280). The full list has the same 24 problems
as main. Not tried on a real iPhone or Android phone, nor with a real Google sign-in: practice only lets in people who have a role in
the live app, so the welcome page can be met for real only once this is live.
