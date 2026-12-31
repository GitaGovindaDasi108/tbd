# b731: Build Notes and Gita's points of 31 Dec 2026 (10:12 AM and later, IST)

Folds in b730 (last year's Book Tour totals, PR 420) and the weak-signal / "Opening…" work (recaps/b730-weak-signal.md).

## Live
- Show drop-down: Current Season, Previous Season, the years, Custom Dates (From and To beside it). The last months are gone.
  Until midnight IST on 31 Dec, pages with no year of their own still open on All time (opening on 2026 would hide Book Tour '27);
  from 1 Jan they open on 2027 and All time leaves the list. (SHOW_ORDER_ON, yrOpen)
- Expense details: Original "₹850 (≈$10.63)" (ORIG_USD_ON). On desktop the Original and Dollars columns already stand side by side.
- Expenses box: "paid" counts only expenses not waiting to be paid back, so it never goes below zero; Expected adds the paybacks in full (EXP_PAID_FIX_ON; Gita's card, 11:10 AM IST).
- App Access: a person is listed once per place, roles after commas (PPL_ONCE_ON).
- Place drop-downs: season, region, "Events", event, live everywhere (PP_TREE_ON = true; heading now "Events").
- Record Training Videos: the new window carries View as, Override and the place in its address (&vh), so a phone's new window has them.
- One ↶ undoes a whole reconciliation submission, one ↷ redoes it (activity column grp; jrnGroupToo_).
- Reconcile notes: App Developers, not only the owner (NOTES_DEV_ON).
- Spreadsheets: Global Level and Year-Round get one file per year ("0 — Global Level 2027 — Book Sales"); today's files are renamed
  2026 and stay up to date. Seasons keep one file. Drawn by Google Apps Script: needs the Apps Script redeploy.

## Practice / training
- "Show in" beside the CSV button on Expenses, Per-Book, Overview, Reimbursements (SHOWIN_HEAD_ON).
- A chosen event reads "Pledge Drive (Hyderabad - Book Tour '26)" (PP_EVT_PAREN_ON).
- Solo practice: "Revert to live app" (server action soloCopyLive).
- Training only: "📦 Add fake stock", a list of books with a number each; undoable (action fakeStock).

## Tests
undo731, sheetyears731, browser-b731 (new); browser-years716, browser-match728, hqsheet updated to the new names and order.
Not tested on a real phone.
