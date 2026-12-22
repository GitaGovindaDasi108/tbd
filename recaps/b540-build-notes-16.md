# b540 · Build Notes round 16 (practice only, BN16_ON = PRACTICE_NEW)

- [ ] Add Stock asks "Are these books already in the app? Go to Transfer Existing Stock ›", and Transfer asks "Are these books new to the app? Go to Add Stock ›".
- [ ] Transfer › ＋ Multiple Destinations: a reimbursement page for each shipping cost with Yes (after the last destination), Review shows each with ✎ Edit, Submit sends them with the books (linked to each batch), and the end screen lists every destination and reimbursement. Nothing is saved before Submit.
- [ ] Multiple Destinations transfer pages ask "What kind of transfer is this?" like the single transfer.
- [ ] Multiple Destinations transfer, shipping Yes + reimbursement Yes: "Click “Next.” Reimbursement information will be collected later in the process."
- [ ] Transfer: "Are you 108% sure you've counted everything correctly?" comes when leaving the stock page, not after the courier page.
- [ ] Shipping and reimbursement currency lists: local currency first, a line, then the currencies used in the app (Add Stock, Transfer, Multiple Destinations, Deliver, Expenses). Sale payments unchanged.
- [ ] Box labels: "Box N is used twice" leaves after 2.5 seconds; the red border stays.
- [ ] Check and Confirm: Books shows Origin → Destination, each title's count and Total Book Count; Sending and Receiving shows phone numbers.
- [ ] Add Stock: switching between "At The Destination" and "Books Need to Travel" clears the shipping answers and the reimbursement, as if they never happened.
- Also on this branch: test/undoown539.js now checks Event Lead, Regional Seller, Regional Lead and the rows read per ↶ ↷ (16 read, 6 written).
