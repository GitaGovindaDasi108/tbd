# b546: three round 18 changes copied to the other form (practice, BN19_ON = PRACTICE_NEW)

Gita chose "Yes, all three" (22 Dec 3:09 PM IST) under her Add Stock ⇄ Transfer rule.

- [ ] Add Stock › Multiple Destinations page 1, Yes › Multiple shipping costs: "Press “Next.” Shipping information will be collected later."
- [ ] Add Stock › Multiple Destinations, a destination where books travel: Expected Arrival under Sending, then Receiving, then each extra courier with their own Expected Arrival, then ＋ Add another courier. Each courier's date is saved with the batch (tested: A One 31 Dec, A Two 3 Jan).
- [ ] Transfer's shipping expenses and reimbursements (one destination and Multiple Destinations) read "Shipping N Books to PLACE". Editing an older batch's cost still finds its old "Shipping: N books from … to …" line.

Tests: bnote492, boxstd474, transfer463, undoown539 pass; browser tests fail only where main fails (transfer 4, addstock 1). Add and Transfer Multiple Destinations end to end at 1100 and 390: no overflow, no errors.
