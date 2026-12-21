# b533: Build Notes round 9 (practice, BN9_ON = PRACTICE_NEW, html.bn9)

- Box order at every level (Gita, 22 Dec 12:39 AM IST), until someone arranges their own with ⇅ Arrange Boxes:
  - Global Level: To Do Summary, Delhi Warehouse (Global), Books in Transit, Distribution by Title, Net Sales by Season, Total Collections by Payment, Sales by Season.
  - Season: To Do, Distribution by Title, Books in Transit, Total Collections by Payment, Collections by Region, Sales by Region, Warehouse Overview. (The season's boxes now share one group with the To Do so they can mix.)
  - Region: Warehouse Inventory + Sales Log, To Do, Books in Transit (its own box again, no longer inside the log column), Totals by Payment Type, Distribution by Title, Warehouse Overview, Sales by Seller.
  - Event: Event Inventory, Sales Log, To Do, Totals by Payment Type, Distribution by Title, Sales by Seller.
- No gaps (desktop): every box is half the page at its own smallest height, placed in order under the shorter column; the last box of the shorter column grows to meet the other column, so both columns end level. Gaps between boxes are 16 to 20px on every level. Steady when lists open (the layout chosen for a page is kept).
- Cards 5px apart everywhere (titles, warehouse, sellers), like the warehouse list; only the row with a language's name above it keeps room for the name.
- Sending: "Courier for Books" is now "Choose Courier Type".
- Side-by-side fields are one height, the smallest of the pair (Shipping cost beside Currency, Cash and Donation forms).
- Multiple Destinations (Transfer and Add Stock): "I don't know how much the shipping is yet" tick on the all-shipments page (one Pending Expense on your To Do for all of it) and on each shipment page (one for that shipment).
- Own packing scheme: under Box Labels, a box per line to type the numbers you put on those boxes (e.g. A7, A8); empty keeps the app's number. Kept with the batch and shown wherever its boxes are listed.
- Build Notes: tabs To Build / Being Built / Built / Deleted. When Claude takes your notes to build (read-live.sh buildnotes-take), every To Build note moves to Being Built; a build then moves them to Built.
- Global Level's 🔔 To Do (Universal, practice): covers every region (payments, pre-orders, change, books in transit to receive), not only Global Level's own place. Emails and pushes keep their own reach.
- Code.gs: SERVER_BUILD b533, BUILT_BY_CLAUDE_.b533 (11 notes, two of them answered without a build). Server: buildNotesTake_, 'building' state, box "lab" kept.
