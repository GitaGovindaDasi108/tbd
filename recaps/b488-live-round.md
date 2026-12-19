# b488: Practice features made live, and Subtract Stock headings fit on a phone

Asked by Gita, 19 Dec 2026: "Shrink it" (7:27 PM IST) and "Everything live except ... reopening solved requests" (7:32 PM IST). On a card, she chose to keep 👁 View as in practice.

## Now live (in both apps)
- [ ] 🧾 Receipts. On a computer they offer only ✉️ Email and 🖨️ Print.
- [ ] Saved contacts with "Did you mean…?". Once a person has a login, the details on their Profile are used.
- [ ] 📥 Pre-Order Spreadsheet (Books menu). Payment type comes from column I, and "gpay" becomes GPay. Pre-orders show plainly in the Sales Log with their city.
- [ ] Add Stock and Transfer › "Add several titles at once" accepts typos and dashes, then asks "Does this look like what you're trying to add / transfer?"
- [ ] Add Stock picks English when you choose a title. Add Stock and Transfer use the compact, low-profile layout.
- [ ] "＋ New sub-warehouse" in Transfer To, and "Which Sub-Warehouse?" on Transfer everything.
- [ ] The pre-order warning shows only when you lower a count. Subtract Stock shows it too.
- [ ] "Request stock for all pre-orders" in Request More Stock.
- [ ] 💡 App Improvement (Support), with the 🔔 App Upgrades section. The server now accepts it on live.
- [ ] The Practice only tick in People (it was already on live; it now also shows in practice).
- People with Practice Only Access already see only what is live, so they now see all of the above too.

## Still practice only
- Re-opening solved requests (Gita's exception).
- 👁 View as, with ↕ Arrange (Gita chose on a card).

## The practice space for everyone (Gita, 19 Dec, 9:17 PM and 9:19 PM IST)
- [ ] Every role can open the practice space: the 🧪 Practice Space link shows for anyone with a role, and practice lets them in. The Permissions row "Use the practice space" no longer changes anything.
- [ ] In practice, everyone except the owner and App Developers sees it the way a trainee does: only what the live app has. Today that hides Re-open on solved requests (View as was already App Development only). Universal (not App Developer) counts as everyone else here.
- [ ] App Developers keep the testing space with every practice feature.

## Also
- [ ] On a phone, the four-column stock tables (Subtract Stock, and Add Stock's "not there yet" table) use slightly smaller headings (8.5 px, no extra spacing). "CURRENT" now fits its column. Live and practice. Desktop is unchanged.

## Manual steps
Merge the PR (the Cloudflare server deploys itself on merge), then hard-refresh both the live app and practice.

## Tested
- test/practice.js: every role comes in, a Regional Lead is a trainee in practice, the owner is not (5 new checks). browser-b472 still passes.
- node test/run-all.js: all clear.
- test/browser-b485.js at phone 390 px and desktop 1150 px: 36 checks in practice and 26 in the live app (the live run stops before View as and Re-open, which stay in practice). Nothing spills, including Subtract Stock.
- In the live app: browser-b482 (28 checks) and browser-appup483 (36). Also passing: browser-b473, b475, hq475, hqsw479 and b426.
- browser-b428, b429 and b431 fail the same way on main (unchanged).
- test/appup483.js "rows written" sometimes reads 4 vs 3 on main as well (timing). It passed on this build.

## Not tested
- Real emails, a real phone, and the real pre-order Google Sheet.

Cloudflare: making features live adds no writes by itself.
