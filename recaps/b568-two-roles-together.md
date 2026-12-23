# b568: Two roles at one place work together (live)

Gita, 23 Dec 8:46 PM IST: "If I give someone two roles at a place, it needs to give them effortless and seamless access to all the permissions in the combined roles. Work on it and make it live."

- [ ] Someone with two or more roles whose places overlap has everything those roles allow at once: the menu, the boxes on the page and the buttons. Nothing to switch.
- [ ] Each role still reaches only its own place: Seller at Rome + Inventory for Italy sells at Rome only, and moves books everywhere in Italy.
- [ ] Profile: "Your roles" lists them, with "These work together. There is nothing to switch."
- [ ] Profile › "Working as" shows only when roles are at places apart; roles that work together are listed as one choice.
- [ ] Reconcile: Seller + Inventory counts the books; the money too only if they are in charge of reconciling. Event Lead + Logistics counts both.

Limits: a higher role that already includes the lower one (Regional Lead + Seller) shows the higher role's page, so no "My sales" and "My cash" tiles.

Manual step: merge, then hard-refresh the live app.

Tests: test/combo568.js, test/browser-combo568.js (13 pairs of roles at 5 places; iPhone, Android and computer sizes). Not tried on a real phone.
