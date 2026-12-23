# b566: sellers see the spreadsheet pre-orders; no Flag for the inventory roles (live)

Gita, 23 Dec 3:36 PM IST: "Sales people in book tour need to be able to see the spreadsheet pre-orders so that they can deliver them."
Gita, 23 Dec 3:45 PM IST: "Inventory manager - shouldn't have the flag option. in reconciliation"

- [ ] Any Book Tour '27 event › To Do › Pre-Orders: every open pre-order from the spreadsheet, for every city, with the city, name and number. Unpaid ones are also under Pending Payments.
- [ ] **Paid** asks how it was paid. **Deliver** takes the books off this event's own shelf, or "Delivered from outside the system". **Request Stock** asks for the event.
- [ ] The sale and its money stay with the pre-order's own city; it is not added to the event's sales.
- [ ] To Do › 📋: the report lists the same pre-orders, with the city after each name.
- [ ] Location Admin › Reconcile, last page: no Flag button for Inventory, Regional Inventory Lead and Logistics (the server refuses it too). If someone else flagged the place, they still read "Flagged by …". Everyone else keeps the button.

Cause: a seller is sent only their own events' sales, and the spreadsheet's pre-orders sit at each city's warehouse. The separate list that showed them was taken away in b469.

Manual step: merge, then hard-refresh the live app. No extra Cloudflare rows are written.

Tests: test/browser-posell566.js, test/browser-invflag566.js, test/inventory360.js. Not tried on a real phone.
