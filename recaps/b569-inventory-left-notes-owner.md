# b569: Inventory always top left, Reconcile notes for Gita only (live)

Gita, 23 Dec 10:51 PM IST: "Yes inventory always top left."
Gita, 23 Dec 10:52 PM IST: "Also, right now, no one needs to see the reconcile notes other than me. This may change."

- [ ] On a computer, Warehouse Inventory (region) and Event Inventory (event) are always the top left box.
- [ ] Global Level keeps its order, and someone who arranged their own boxes (⇅ Arrange Boxes) keeps theirs, with their first box top left.
- [ ] Reconcile, last page: only the app's owner has the Notes box. Everyone else's last page is called "Finish".
- [ ] The words of the notes are not sent to anyone else's phone, and the Activity Log says they changed without the words.
- [ ] Everyone still sees the flag, as before.

Read as: other people neither see nor write these notes. The small "Note (optional)" under the book count stays for whoever counts; nobody else is sent it.

Manual step: merge, then hard-refresh the live app.

Tests: test/browser-invleft569.js, test/browser-reconnotes569.js (iPhone, Android and computer sizes). Not tried on a real phone.

## Added 24 Dec: extra books in Reconcile

Gita, 24 Dec 8:25 AM IST: chose "Add missing titles only" and wrote "Add the extra title, send a note to the person in charge of reconcilation that someone logged an extra sale that needs to be deleted."

- [ ] Reconcile › Books has "＋ Add a title that is here but not listed", also where the app has no books at all. ✕ takes an added title off.
- [ ] Books counted above the records go straight onto the shelf, with no question asked, and travel with a transfer from Reconcile.
- [ ] The person in charge of reconciling gets a 🔔 To Do (push and email as they chose): "Someone logged an extra sale of … that needs to be deleted." With nobody chosen: the Event Lead and the Regional Lead.
- [ ] Deleting that sale does not put its copy on the shelf a second time, and settles the note. ↶ brings both back.
- [ ] No sale to delete: Reconcile › To reconcile › Mark sorted takes the note away and the books stay.
- [ ] Counting again keeps the note and does not double the extras. A place with an extra sale to delete does not close by itself.
- [ ] Fixed: at an event, "Save without moving books" was refused by the server, so the book count was not kept.

Rows written: only the count itself, as before. The note is worked out from it.

Tests: test/reconextra569.js, test/browser-reconextra569.js.
