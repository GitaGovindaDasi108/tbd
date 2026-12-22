# b548 — Build Notes round 19 (practice only, BN20_ON = PRACTICE_NEW)

Note numbers are the new Build Notes numbers (#).

- [x] #180 Sending is a title inside Courier 1's box (Choose Courier Type stays above, outside); every added courier's box starts with Sending too. Transfer page 2 and Multiple Destinations pages.
- [x] #179 Transfer page 2: line, Sending and Receiving, then the book count (Add Stock page 2 the same).
- [x] #178 Multiple Destinations: Back from a reimbursement page goes to the reimbursement page before it, then the last destination page. Back from Review goes to the last reimbursement page. ✎ Edit on a reimbursement, then Next, goes on through the pages to Review.
- [x] #177 Review and Submit: orange "Review and Submit", line, blue "Stock Added" ("Stock Transferred" in Transfer), no grey summaries or hint, destination boxes and totals as before, line, blue "Reimbursements", the reimbursement box titles bold.
- [x] #176 fragment ("Stock Being Added (actually make"): moved to Deleted (covered by #177).
- [x] #175 A line between the "Nothing is added to the shelf yet" hint and Note.
- [x] #174 Multiple Destinations pages use the compact layout (Transfer page 2's boxes, side-by-side fields).
- [x] #172 Add Stock column says "Total Stock", one line.
- [x] #171 Check and Confirm shows the tracking website instead of "By a shipping company" (and Review's "Sent by").
- [x] #170 Build Notes are numbered (#1 = first note ever written), the same number in every tab; nothing stored.
- [x] #169 Tracking Number and Tracking Website side by side, the same height as the courier and receiver fields.
- [x] #168 The date field is as tall as the fields above, with its 📅 inside the box, so it ends where WhatsApp Number ends.
- [x] #167 Built notes were stuck in Being Built because server deploys failed from PR 288 to 293 (fixed in PR 294): practice now shows 154 Built.
- [x] #166 Warehouse lines (line view, computer): title and Stored At bubbles one above the other on the left, beside In stock / In transit / Expected. Phone keeps the old layout (the name had no room); card view unchanged.

Tests: workergolden, auth, bridge, readkey, buildtag, undoctx547, transfer463, bnote492, boxstd474: 0 FAIL. browser-transfer (4), browser-addstock (1), browser-bnote492 (2) fail the same as on main.
Checked 1100 and 390 wide: nothing overflows.

## b549 — deleting a sale with a donation (Gita, 22 Dec 4:17 PM IST, folded into this PR)

- [x] "Not saved (deleteBundle) — That action is not available on this link": the server let only the owner-level role delete a sale of several lines (a book with a donation, or several books). Now anyone who may delete a single sale may delete it; a seller only their own (Code.gs SELLER_ACTIONS + SELLER_OWN_). Server-wide fix (live, practice and Training). ↶ brings it back. test/delbundle549.js (9 checks; 5 failed before the fix).
