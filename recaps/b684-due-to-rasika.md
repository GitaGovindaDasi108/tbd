# b684: a Regional Lead sees what is due to Rasika, not the sales totals (Practice and Training)

Gita, 29 Dec 2026, 10:47 to 10:50 AM IST: "regional lead doesn't need to see the sales totals for their region, just what needs to be transferred to Rasika." "There should be a box for every payment type due to rasika ... with a button." "if rasika siromani is ever chosen as the person who receives the cash, then everything in the cash tracker, etc, immediately updates."

- [ ] A Regional Lead's region page: Total Collections, Pending Payments and Total Collections by Payment are gone, also from the region's report. The counts of books sold stay.
- [ ] In their place, one box for each payment type due to Rasika (Cash, Card, a GPay …), each with a Transfer button.
- [ ] Cash › Transfer opens Transfer Cash, to Rasika. Any other type › Transfer lists the places; tick them and press Transferred. ↶ brings a box back.
- [ ] No box for accounts marked In-house in Payment Accounts, nor for any whose name starts with Rasika.
- [ ] Cash handed to Rasika by name is with her at once: no waiting to confirm, the Cash Tracker and My cash follow, and one ↶ takes it back. The same for a warehouse's cash when she is its Cash person.

Unchanged: every other role's totals, a Regional Lead's event pages, live.
Not included: cash an event has counted while Rasika is its Cash person still needs Transfer in the Cash Tracker.
Tests: test/rasikanow684.js, test/browser-rasikadue684.js (iPhone, Android and computer sizes). Not tried on a real phone.
