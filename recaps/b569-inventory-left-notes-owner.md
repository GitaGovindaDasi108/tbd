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
