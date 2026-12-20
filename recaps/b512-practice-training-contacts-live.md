# b512: Practice and Training as two places; Saved Contacts and app-user-only lists live (Gita, 20 Dec 2026, 8:55 PM IST)

- [ ] **App Development has two distinct items, 🧪 Practice and 🎓 Training** (live). From the live app, each opens its own space in a new tab. Inside one space, the other's item takes you there, and your own item says you are already in it. Training is its own address (?practice&training), and nothing about it is remembered on the device. Each space keeps its own saved screen, so neither flashes the other's data.
- [ ] **Training has 👥 Group | 👤 Solo, and Practice doesn't**: this is for everyone in Training, not only App Developers.
- [ ] **Everyone else** still has Training only (their one menu item, as before).
- [ ] **App Development › 📇 Saved Contacts is live** (App Developers).
- [ ] **Only people with app access** (live): Delegate to, "Who should field it?", support "Goes to" and the payment-plan local contact offer only people in App Access. Typed-in names such as couriers (e.g. Danvir, Giridhari) no longer appear there. Courier, receiver and sub-warehouse boxes still offer both.

Manual steps: merge, then hard-refresh live and practice. The server change (Saved Contacts allowed on live) deploys with the merge.

Tests: test/browser-b510.js passes 64/64 at 390 px and 1150 px with nothing spilling. browser-solo500 passes. run-all has one failure, appup483's row count, which also fails on main about one run in two (it depends on timing). browser-b455 has the same 2 failures as main. Not tested on a real phone.
