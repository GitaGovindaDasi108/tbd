# b532: Build Notes round 8 (practice, BN8_ON = PRACTICE_NEW)

- To Do never full width (region/event To Do and Global To Do Summary keep half the page, folded too).
- To Do sort: one small "Show ▾" button with a tick list of the kinds, A to Z with counts; the kinds below follow A to Z (To Do and Global To Do Summary).
- Drag and drop wherever things are arranged: ⇅ Arrange Boxes, QR code order, Edit Sections / Titles & Sections section list, Payment types (Digital Payments moves as one block). The lists that already dragged (Book Order, Stock Title Order, event/region order, View as roles, Reorganize Menu) are unchanged. ↑ ↓ stay as well.
- Transfer Stock: Subtract-style table, Title and language / Current / Transfer / Updated, a heading per shelf (warehouse, each sub-warehouse).
- Multiple Destinations (Transfer): each destination page is the same table; Current is what the other destinations left.
- Multiple Destinations (Add Stock): each destination page is a table, Current / Add / Updated at that destination.
- Box entry (Transfer and Add Stock): "Standard boxes" table, the number typed is how many standard boxes (12 Big Books, 40 Adventures, 10 Govardhana English/Hindi); under it "Non-standard and mixed boxes" with ＋ Non-standard box and ＋ Mixed box.
- Fix: Add Stock › ＋ Multiple Destinations crashed on open since b529 (EA not defined) when the printing-cost box shows.
- Answered (no build): why tonight's shipments to Book Tour '27 regions are not on the bell's To Do (Universal's bell To Do is Global Level's own; region shipments go to those regions' leads and receivers; the Global To Do Summary lists them all). Developer Override note: Regional Sellers see only their events' stock (Gita's choice).
- Code.gs: SERVER_BUILD b532, BUILT_BY_CLAUDE_.b532 (6 notes).
- Tests: run-all all clear; browser-b510, browser-transit, browser-mytodo387 pass; browser-arrange (2) and browser-addstock (1) fail the same on main.
