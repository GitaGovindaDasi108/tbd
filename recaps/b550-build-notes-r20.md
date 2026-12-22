# b550: Build Notes round 20 + Multiple Book Sale table (practice)

Flags: `BN21_ON = PRACTICE_NEW` (html.bn21), `MBT_ON = PRACTICE_NEW`. Server: notify.js pending-expense notices (practice only).

- #186 (bnmxylcjsh0fge) Transfer Existing Stock page 1 (single destination): orange headings "Choose the Origin and Destination",
  "Choose Transfer Type", "Choose the Packing Scheme" (only when books travel; two blue checkboxes Itemized Boxes / Individual Books
  replace the drop-down; the own/suggest choice sits under them), "Enter Your Box Labels" or "Suggested Box Labels",
  "Enter Shipping Costs". Transfer's ＋ Multiple Destinations pages take the same headings and checkboxes.
- #185 (bnmxyl6rm5uzsw) Pending printing/shipping costs now reach the 🔔 notices ("🧾 Costs to enter", Add cost button); the bell
  refreshes right after one is saved. Before, they only showed on To Do › Pending Expenses.
- #184 (bnmxyl4q2a413u) Multiple Destinations Review: "1. Reimbursement · place", "2. …", bold; ✎ Edit stays on one line.
- Gita, 22 Dec 4:54 PM IST: Multiple Book Sale is a table of the shelf's titles (In Stock, Buy, Pre-order boxes), with
  Full Set (+1 each of Seasons, Govardhana, Western, Eastern, Sri Radha; bought if in stock, else pre-ordered) and Clear.
- b551 (own PR, after PR 297 merged). Gita, 22 Dec 5:06 PM IST: Settle (part-paid sale) asks "How is the balance being paid?" and records the balance as a payment
  of that type (e.g. Cash 1,000 + Zelle 1,500), in single and multi-book sales. `SETTLE_TYPE_ON = PRACTICE_NEW`; server
  markPaid/markPaidBundle take `setType` (test/settle550.js, 7 checks). Without it, settling works as before.
