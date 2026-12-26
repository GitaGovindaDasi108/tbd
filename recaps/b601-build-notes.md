# b601: Build Notes round, 26 Dec 2026 (12:32 PM IST)

All live. Practice #2 (five notification zones) is still waiting for Gita's answers.

- [ ] **Reconcile: no false "Not counted yet: Cash"** (bnmy42ea0kjii6, East of Kailash). Cash left exactly as the handovers filled it in (✓, "The money matches") was never saved, so the page kept asking for it. It is saved now. Cash the handovers cover exactly also counts as counted for counts saved before this, so East of Kailash shows Reconciled without counting again.
- [ ] **Phone icon number** (bnmy3zbjus7p3c). It counts only the messages that came since the bell was last opened. Opening the bell clears the number and takes the old messages off the phone. Before, it counted every message still sitting on the phone.
- [ ] **WhatsApp report, Collections by Payment** (Gita, in the thread). The dollars go in brackets: "Total Collections - ₹59500 (≈ $640.15)", "Expenses - −₹5960 (= −$64.29)". The same applies to Donations, Net Sales, the by-region lines and the consignment total.
- Tests: test/swbadge601.js (phone icon). Reconcile tested on a copy of live: East of Kailash saved its Cash ₹3,500. Gate and the Reconcile, push, button and go-live tests pass. Not tried on a real phone.
