# b506: one name, one phone number in saved contacts (Gita, 20 Dec 2026)

Madhu Krishna asked for help: "Danvir Nitai Prabhu's number identified as anmol store". Gita: "Make sure these kinds of errors don't happen. There is one name and one phone number."

**Cause (live records, read only):** at 10:24 IST a Not Arrived Yet batch (50 Adventures (English), Delhi Warehouse (Global)) was saved with receiver "Anmol Store" and Danvir's number. Saved contacts kept both pairings, so that number had two names. At 12:31 IST, making Danvir's sub-warehouse in Transfer Stock, "Did you mean" asked "Did you mean Anmol Store and (Danvir's number)?". Anmol Store's own number (9:30 IST batch to Mumbai) is a different one.

**Practice only (flag `CT_ONE_ON = PRACTICE_NEW`):**
- [ ] Saved contacts: each number has one name and each name one number. The newest pairing wins; a person's Profile always wins. Picking "Anmol Store" fills only its own number; Danvir's number shows only under Danvir.
- [ ] A known name typed with a different number asks: "Anmol Store's saved number is X. Use that number?" with **Keep (typed number)** / **Use X**, and the line "If you keep it, it becomes Anmol Store's only number."
- [ ] A number already saved under a clearly different name asks: "X is saved as Danvir Nitai Prabhu's number. Did you mean Danvir Nitai Prabhu?" with **Keep (typed name)** / **Use Danvir Nitai Prabhu**. If both are true, both are asked, one after the other.
- [ ] A name spelt slightly differently still gets the old "Did you mean". Capitals-only are still fixed silently (b497).
- Wording of the two questions is my pick, easy to change.

**Not changed:** no stored record was rewritten (0 Cloudflare rows). The 10:24 IST batch still says "Anmol Store" with Danvir's number until Gita says which name is right. Live behaves as before until she says push live.

**Tests:** `node test/run-all.js` all clear; `test/browser-b506.js` 28/28 practice, 6/6 live (live still shows the old mix-up, as expected); `test/browser-b497.js` 40/40. Phone 390 px and desktop 1150 px: nothing spills. `test/browser-b428.js` times out on main too (old test, not from this change).

Where to see it: practice, any name + phone box (Not Arrived Yet receiver, Transfer Stock new sub-warehouse, Add Stock courier/receiver), press Save.
