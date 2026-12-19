# b484: Practice round 1 (and b483 App Improvement folded in)

Asked by Gita, 19 Dec 2026, 5:44 PM and 5:49 PM IST. This PR also carries b483 (App Improvement, see recaps/b483-app-improvement.md), so there is one PR to merge.

## Now live (in both apps)
- [ ] 1. 🔔 Notifications bell in the top bar
- [ ] 2. 📥 Request More Stock from a shelf or Global Level (Books menu)
- [ ] 3. Request Stock on a waiting pre-order (Sales Log, the pre-order's row)
- [ ] 4. Support requests: the **?** beside every window's ✕, and 🛟 in the top bar
- [ ] 7. Marking a pending sale paid asks how it was paid
- [ ] 8. Installments and payment reminder emails
- [ ] 10. Low Stock Alerts (Review under 250, Critical under 150), in the app and on the live server. The first check after the merge sends one email per level for every title already under the line.
- [ ] 12. ✅ Ready for Sales Team on event shelves
- [ ] 13. No checklist when closing a region, event or season
- [ ] 15. My To Dos
- 14 (undo a transfer undoes what came after) and "Sellers change only their own sales" were already live since b454: nothing to change.

## Changed in practice
- [ ] 6. A computer's receipt has only ✉️ Email and 🖨️ Print: the 💬 WhatsApp button is gone. The emailed PDF is still the picture of the receipt.
- [ ] 9. Saved contacts: a name typed by hand that is now one of the app's people (same name, or same phone) shows the name, phone and email from their Profile, wherever a name box offers contacts or fills the phone. What their Profile leaves blank keeps what was typed. The saved batches and shipments are not rewritten (no Cloudflare rows).
- [ ] 11. Pre-Order Spreadsheet: a column headed like "How did they pay", "Payment method", "Payment type" or "Paid by" becomes the pre-order's payment type (Cash, Card… spelt as the app spells them; anything else as written). On its first visit it only fills in pre-orders that say "Unknown"; after that, a change in the sheet changes the pre-order. The yes/No payment column still decides paid or pending.
- [ ] Practice Only Access (trainees): someone whose every role is Practice Only sees in the practice space only what the live app has (Receipts, Saved contacts, the Pre-Order Spreadsheet, App Improvement, the b482 stock-list changes, and events closing by themselves are hidden for them). Everyone else in practice is unchanged.

## Manual steps
Merge the PR (the Cloudflare server deploys itself on merge), then hard-refresh both the live app and practice.

## Tested
- node test/run-all.js: all clear. New test/howpaid484.js (8 checks for the payment column).
- Browser: the live app at phone 390 px and desktop 1150 px with the new features on, nothing spills; a trainee's practice space has the practice-only switches off; a computer's receipt shows only Email and Print. browser-b482 and browser-appup483 still pass.
- Every browser test was run on main and on this work before b482/b483 were merged in, to compare.

## Not tested
- The real pre-order Google Sheet: I could not open it, so the new column's exact heading is not confirmed.
- Real emails (low stock, installments) and a real phone.
- A real trainee sign-in on the practice server.

Cloudflare: making features live adds no writes by itself. Low stock alerts write one setting only when a title crosses a line. The payment column's first visit updates each paid pre-order still saying "Unknown" once, then only what changes.
