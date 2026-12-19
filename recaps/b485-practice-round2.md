# b485: Practice round 2

Asked by Gita, 19 Dec 2026, 6:43 PM IST (the View as wording at 6:52 PM IST). Everything here is **practice only**, except one fix to the pre-order sheet (item 4), which works wherever the Pre-Order Spreadsheet does (still practice only).

- [ ] **1. Add Stock keeps the new look after you choose a book.** When a title has three languages or fewer, its language box is a plain drop-down, and it kept the old, thinner style. It now matches the new low-profile boxes (same font, same weight). Books › Add Stock › choose a title.
- [ ] **2. No pre-order warning when adding.** Add Stock now warns about pre-orders only for a title whose count you are lowering (the − sign, or a lower Set number). Subtract Stock now shows the same warning as you type a number, for a warehouse whose region has pre-orders.
- [ ] **3. "Request stock for all pre-orders".** Books › Request More Stock, from a place with waiting pre-orders, shows this button. It fills in, for each title, the copies the pre-orders there still need, less what is already on that shelf. A region's warehouse counts every pre-order in its region; an event counts its own. At Global Level the button appears once you choose the place. If the shelf already covers them, it says so.
- [ ] **4. Payment type from the pre-order sheet's "Payment Type" column (I).** This column was already being read, but "gpay" stayed "gpay": the app was not checking the regions' own payment types, so it never matched GPay. Fixed. Pre-orders already saying "gpay" are corrected on the sheet's next visit (only those rows are written). "payment" (H) still decides paid or pending.
- [ ] **5. Practice Only Access in practice.** People › Add someone shows the "Practice only" tick in the practice space too, and the role given there is marked 🧪 Practice only. (A role given in practice lives only in the practice copy.)
- [ ] **6. Rearrange View as.** App Development › View as › "↕ Arrange" beside "A role, at a place": move roles with ↑ ↓, Done. The role list then follows your order (without the category headings); "Back to the original order" brings the categories back. It is your own setting, kept with your login.
- [ ] **7. Re-open a solved request.** Support › Help Requests › Resolved (and your own requests in the 🔔 bell): a solved one has "Re-open". Either the person who asked or the person helping can re-open it, saying why if they like. It goes back to Active, and the other side is told (the reason appears in the conversation as "Re-opened: …"). A withdrawn or answered one cannot be re-opened.

## Manual steps
Merge the PR (the Cloudflare server deploys itself on merge), then hard-refresh practice.

## Tested
- node test/run-all.js: all clear. New: test/howpaid485.js (6 checks, Gita's exact headings and values), test/reopen485.js (14 checks: re-open, who may, notices, rows written, Practice only given in practice, live refuses re-open).
- New browser test test/browser-b485.js: 36 checks at phone 390 px and desktop 1150 px, every new screen measured for spills. browser-b482, browser-appup483 and browser-b472 still pass. browser-b467 fails the same way on main (unchanged).

## Found, not changed
- Subtract Stock at phone width: the "CURRENT" column heading is 3 px wider than its column (already so on main). Asked Gita how to fix it.

## Not tested
- The real pre-order Google Sheet and a real phone.

Cloudflare: re-opening writes the request's one row and one message row; the View as order is one row per save (saved once after the last move); the payment-type fix writes only pre-orders whose type changes.

Also in this PR: test/browser-mytodo387.js and test/browser-round7.js now expect what b484 made live (My To Dos on live; no checklist when closing). browser-cloudflare and browser-pendtype372 fail on main too; unchanged.
