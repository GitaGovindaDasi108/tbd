# b569: Correcting a batch in transit can't create copies (live)

Gita, 24 Dec 10:34 AM IST: "This can't happen again. Seasons has to be very precisely transferred." "Please diagnose and fix."

Cause: Correct Contents took added copies from the sending region's warehouse, even when the batch left from an event and that warehouse had none. Undoing the batch then "returned" them there. On 3 and 5 Dec this made 2 Seasons that never existed.

- [ ] Books in Transit, Correct Contents: added copies leave the shelf the batch was sent from.
- [ ] Titles with a printing cost: if that shelf has too few, the window says how many it has, stays open, and nothing changes.
- [ ] The line under the titles names the shelf copies leave or return to.
- [ ] A batch sent from two shelves: copies taken out, and the rest if the batch is later deleted or edited, each go back to their own shelf.
- [ ] The Activity Log names the right shelf.
- [ ] Titles with a printing cost received from another region's warehouse must be there too (server check; no screen uses it now).

No stock count was changed. Radha Caran's 66 Seasons may really be 64: only a physical count can say.
A batch from outside the app (a printer) and a brand new title can still turn out to hold more, as before.

Manual step: merge, then hard-refresh the live app.

Tests: test/shipcorrect569.js (the count of copies after every step), test/browser-shipcorrect569.js (computer, iPhone and Android sizes). Not tried on a real phone.
