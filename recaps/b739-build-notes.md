# b739: Sell to Ship row on two lines (31 Dec 2026, 1:12 PM IST)

- [ ] LIVE (Gita's live note "Can we get all this on two lines?"): a Sell to Ship row in the Sales Log reads, line 1, title, status,
  tracking number and day; line 2, buyer, amount and buttons (SS_TWO_ON, logItemHTML; .li-br). On a phone (560 px or less) the buttons keep
  their own line, as on every row, and a long title can still wrap. The buyer's name is no longer cut short on its own line.
- Tests: browser-saleship633 (296, 320/360/390/desktop, nothing bleeds), browser-overlap715 (225), browser-match728 (49); gates.
- Not tested on a real phone.
