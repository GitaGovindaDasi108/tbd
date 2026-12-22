# b545: Build Notes round 18 (practice, BN18_ON = PRACTICE_NEW)

Folded into the same PR as b544 (fragment Build Notes move to Deleted).

- [ ] Stock cards at a warehouse, card view and line view: In stock, then In transit on its own line, then Expected on its own line.
- [ ] Add Stock › Check and Confirm › Confirm: the window just closes (or shows the end screen); the earlier page no longer flashes while it saves.
- [ ] Add Stock shipping expense and reimbursement read "Shipping N Books to PLACE" (single and Multiple Destinations).
- [ ] Add Stock › Multiple Destinations: with shipping Yes › Multiple shipping costs on page 1, each destination page opens with its shipping question showing and Yes ticked (even after first choosing No or Single).
- [ ] Transfer › Multiple Destinations: "Current" on each destination page is what is left after the other pages (e.g. 368 on page 2, 5 transferred there, 363 on page 3).
- [ ] Transfer › Multiple Destinations page 1, Multiple shipping costs: "Press “Next.” Shipping information will be collected later."
- [ ] Transfer (single and Multiple Destinations) Sending and Receiving: Sending (type, courier, WhatsApp, Expected Arrival), Receiving, then each further courier with its own Expected Arrival, then ＋ Add courier. Each courier's date is saved with the batch and shown on Review.
- [ ] Add Stock page 2: courier name and WhatsApp side by side, receiver and phone side by side, as compact as Transfer's.
- [ ] Box Labels: each line shows "(X of Y Labels)" as numbers are typed; typing more numbers than boxes on that line gives the red shake and "Only N boxes here".

Server: each courier's own expected date (parts[].eta) is kept (Code.gs shipPartsClean_ and the carrier edit); nothing else changes on live.

Tests: buildtag, bnote492, boxstd474, transfer463, undoown539 pass. Browser tests fail only where main fails (transfer 4, addstock 1, bnote492 2). New checks at 1100 and 390: cards, Transfer multi (counts, hint, courier dates, Review), Transfer single (order, dates saved: Solo One 29 Dec, Solo Two 2 Jan), Add Stock page 2 layout, Confirm without flash, Box Labels count and shake, Add/Transfer multi end to end. No overflow, no errors.
