# b745: who cash is transferred to (1 Jan 2027)

Practice only (Gita, 1 Jan 2027, 3:33 PM IST: her rule; 3:41 PM: "There should only be one option."):
- [ ] My cash has one button. At an event with a Cash person in its Pre-Settings: "Transfer to <their name>", for sellers, leads and everyone above.
- [ ] Nobody set: sellers and Event Leads see "Transfer to <Regional Lead's name>"; Regional Lead and above see "Give to Rasika".
- [ ] The Cash person sees "Transfer to reconciliation". It asks whether the cash is in the pile, then the box "Cash in reconciliation" has "Transfer to Rasika".
- [ ] Reconcile shows "✓ You confirmed ₹4000 made it into the cash pile."
- [ ] The bell reminds the Cash person until the cash is with Rasika.
- [ ] ↶ and ↷ work, and the Activity Log names who did it.
- [ ] Region page: one box for each person the cash goes to.

Choices made by Claude: no Regional Lead: the Season Lead; two Regional Leads: "A or B", chosen in the window; Received alone does not put cash in the pile; card and GPay boxes are unchanged.

Switches: CASHTO_ON = PRACTICE_NEW (index.html), setCashTo_ in practiceRules (core.js).
Tests: browser-cashto745 (35 checks at each of 320, 390, 412, 1300), browser-rasikadue684 (live and practice), browser-mycash581, cashperson619, browser-cashperson619, withrasika620, browser-withrasika620, b615, b617, browser-b617, run-all: no failures that main does not have (browser-b457 stops on main too). Not tested on a real phone.
