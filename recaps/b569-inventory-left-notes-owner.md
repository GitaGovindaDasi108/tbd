# b569: Extra books from Reconcile, Inventory always top left, Reconcile notes for Gita only (live)

Gita, 23 Dec 10:51 PM IST: "Yes inventory always top left."
Gita, 23 Dec 10:52 PM IST: "Also, right now, no one needs to see the reconcile notes other than me. This may change."

- [ ] On a computer, Warehouse Inventory (region) and Event Inventory (event) are always the top left box.
- [ ] Global Level keeps its order, and someone who arranged their own boxes (⇅ Arrange Boxes) keeps theirs, with their first box top left.
- [ ] Reconcile, last page: only the app's owner has the Notes box. Everyone else's last page is called "Finish".
- [ ] The words of the notes are not sent to anyone else's phone, and the Activity Log says they changed without the words.
- [ ] Everyone still sees the flag, as before.

## Extra books at an event

Gita, 24 Dec 9:36 AM IST: "If the events says there are 2 Sri Radhas, but my physical inventory count says there are three, I should be able to transfer 3 even though "current" only says 2." 10:21 AM IST: only from Reconcile. 10:25 AM IST: the note's wording.

- [ ] A transfer started from Reconcile can send every book counted, even above Current. Current stays 2, Updated shows 0, and "1 more than the app has" is under the title.
- [ ] An ordinary transfer still stops at Current.
- [ ] The person in charge of reconciling gets a 🔔 To Do: "Possible logging error for Sri Radha. Please investigate if one entry needs to be deleted." Nobody chosen: the Event Lead and the Regional Lead get it. The event's Reconcile window says the same.
- [ ] "Delete extra sale" beside it lists that title's sales there. The chosen sale and its payment go, no book goes back on the shelf, and the note clears. "None of these" clears the note only. ↶ brings it back.
- [ ] Only the person in charge and the leads above can use it. Delete in the Sales Log still puts the book back.
- [ ] "Save without moving books" at an event now saves. The server refused it before.
- [ ] From Reconcile, taking off the second of ＋ Multiple Destinations keeps the counted numbers.

Known: on the ＋ Multiple Destinations pages, Current shows the counted number, without the small line.

Read as: other people neither see nor write these notes. The small "Note (optional)" under the book count stays for whoever counts; nobody else is sent it.

Manual step: merge, then hard-refresh the live app.

Tests: test/browser-invleft569.js, test/browser-reconnotes569.js, test/reconextra569.js, test/browser-reconextra569.js (iPhone, Android and computer sizes). Not tried on a real phone.
