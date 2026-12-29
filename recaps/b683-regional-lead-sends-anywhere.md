# b683: a Regional Lead sends books to any region or season (Practice and Training)

Gita, 29 Dec 2026, 10:35 AM IST: "as regional lead, he needs to be able to move books to other regions and other seasons. He shouldn't be able to see the information there, just have the option to transfer books from his palce there." and "For everyone." (every Regional Lead)

- [ ] ⇄ Transfer Stock › Transfer To: a Regional Lead's own places come first, then every other open region of the season, then the other open seasons, each with its events and sub-warehouses. Names only.
- [ ] Transfer From still lists only their own places.
- [ ] Both kinds work: Books Are There Now, and Books Need to Travel (courier, receiver, In Transit until the other place marks it arrived).
- [ ] The other place's stock, sales and cash never reach the Regional Lead's phone: the server leaves them out, also the "before → after" counts of the movement.
- [ ] Also kept back from a Regional Lead now (practice): other regions' sub-warehouse phones and notes, consignment groups' amounts, prices and old share links. Live still sends these to a Regional Lead's device, though no page is meant to show them.
- [ ] Movement log, Activity Log, Edit, Delete, ↶ and ↷ work on their own transfers. If the books have already moved on from there, it says so without saying how many are left.
- [ ] Shipping cost: filed under the sender's own region, on the same books.
- [ ] Fixed with it (practice): Books Need to Travel inside a Regional Lead's own region was refused by the server. Live still refuses it.

Unchanged: every other role; live. Not included: Global Level as a destination, and ＋ Multiple Destinations (own places only).
Tests: test/farsend683.js, test/browser-farsend683.js (iPhone, Android and computer sizes). Not tried on a real phone.
