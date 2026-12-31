# Who can do what — the permission rules

The single reference for logins and permissions. Decided by the owner in
October 2026 (the Permission Review, then follow-up answers). Build and test
against this file; change it first when a rule changes.

Status: **Stage 1 built** (people, roles, sign-in, delegation, emergency
links, names). Stages 2–4 below are not built yet.

---

## 1. Everyone signs in with Google

- Every person signs in with a Google account. No emailed sign-in links
  (they would need a web domain and an email service; decided against).
- Each person has a **display name**, which they can change. It starts as
  their Google name. The app uses it everywhere a person is named: the sales
  log, the Activity Log, "Hand your cash to **Gita**", and so on.
- **Emergency sales links** stay, for someone who steps in at the last
  minute: a link with **Seller** permissions for one event, no login. It stops
  working when the event closes. Event Leads and above can make one.

## 2. Roles

A person holds **one or more roles**, each tied to its own place — for
example *Seller at Yoga Studio* and *Regional Assistant for Italy*. They may do
whatever any of their roles allows, each only within that role's reach.

**Two or more roles at one place (b568, Gita, 23 Dec 2026: "If I give someone
two roles at a place, it needs to give them effortless and seamless access to
all the permissions in the combined roles").** Roles whose places overlap, one
place being inside the other or the same, work together with nothing to choose:
a Seller at Rome who is also Italy's Inventory sells at Rome and moves its
books, and has the books alone everywhere else in Italy. Each role still
reaches only its own place, and the server checks every change against each of
them. Roles at places apart (Seller in Paris, Inventory in Italy) are chosen
under Profile › Working as. A role that already includes the other (a Regional
Lead who is also a Seller there) gives the higher role's page. Live.

| Role | Short | Reach |
|---|---|---|
| Seller | S | one event |
| Global Seller (b712) | GS | sees and edits their own Global warehouse sales (no sales buttons at Global Level since b732), and sells at every event and region (live, b735); moves books everywhere, as Logistics; no money but their own |
| Regional Seller (b486) | RS | every open event of one region, as a Seller |
| Event Lead | EL | one event |
| Regional Lead | RL | one region and its events |
| Regional Assistant | RA | one region and its events |
| Inventory (b360) | IN | one region and its events: books only (count, forward, transfer, receive), never money or selling |
| Seasonal Lead | SL | one season and everything in it |
| Seasonal Assistant | SA | one season and everything in it |
| All Sales | AS | every sales level (Earthly HQ, every season, region and event), no Finance portal (b354) |
| Finance | F | everything |
| Finance Assistant | FA | everything |
| Universal | U | everything a user does, and can give any login but App Developer |
| App Developer (b458) | AD | Universal, plus the App Development menu |

- **Assistants see everything their lead sees, but change nothing** (with the
  exceptions in the table: recording costs, entering "$ Received").
- **Costs and profit** (cost totals, money after costs) are seen only by
  Finance, the Finance Assistant (view) and Universal. Everyone may *record* a
  cost.
- A role **ends by itself** when its place closes: an event role when the
  event closes, a region role when the region closes, a season role when the
  season closes. Reopening the place brings it back.

**App Developer (b458, Gita, 17 Dec 2026).** Universal "has all the user
functionality"; the App Development menu (Edit Wording, Reorganize Menu with
its Hide, Permissions, View as, Dates & Repeats, Bring Wording & Settings from
Practice) is the App Developer's. The owner (ADMIN_EMAILS) always is one; only
an App Developer gives or removes the role. The server refuses saveLabel,
setMenuOrder, permSet, finCarryIn/Out and View as to anyone else. Everyone
else who may use the practice space sees Practice as its own menu row.
Changing the order of the books (⇅ Arrange, Titles & Sections / Stock Title
Order, Book Order, reorderBooks) is Universal's; others see the shared order.

**Regional Seller (b486, Gita, 19 Dec 2026: "They are sellers who will have
access to every event in a region").** A Seller, given for a region: every event
of that region that is still open (one added later joins by itself, a closed
one drops off), with a Seller's permissions and nothing above the events. They
hand their cash to the Event Lead of the event they are at. Universal, the
Seasonal Lead and the Regional Lead give it; its Permissions column starts as
the Seller's. Live (Gita, 19 Dec 2026 19:36 IST: "push this role live").

**Global Seller (b712, Gita, 30 Dec 2026: "transfer books anywhere", sell from
the Global warehouse, "I don't want him to see all the money stuff").** Two
parts working together: Logistics' books everywhere, and a seller at the Global
warehouse and its sub-warehouses. They are sent their own sales and their own
cash there, never anyone else's sale, no totals, costs or Cash Tracker. How many
books each place sold still shows. They hand their cash to the owner or someone
with Universal. App Developers and Universal give it. Live
since b720 (Gita, 30 Dec 2026: "Push global seller live").

**All Sales (b354, Gita, 6 Dec 2026).** Works the whole sales app as Universal
does, Earthly HQ down to every event, but never sees the Finance portal (no
Finance, Expenses or Reimbursements screens, no Finance figures) and none of
Universal's own setup: Edit Wording, Reorganize Menu, Edit Sections,
Permissions, People, Sales Links, spreadsheets, merging payment types. Only
Universal gives it. Its column in the Permissions table starts as Universal's
on the sales side, with "money after costs", Edit Wording, logins and the
practice space set to no.

## 3. Giving and removing logins

- You may give **any role below your own**, at a place **within your reach**:
  - Universal → any role, anywhere.
  - Seasonal Lead → Seasonal Assistant, Regional Lead, Regional Assistant,
    Event Lead, Regional Seller, Seller — within their season.
  - Regional Lead → Regional Assistant, Inventory, Event Lead, Regional Seller, Seller — within their region.
  - Event Lead → Seller — at their own event.
  - Assistants and Finance roles give no logins (assistants can see who has access).
- Removing: the same people, for roles they could give. An Event Lead removes
  only Sellers they added themselves.
- Someone who signs in with no role leaves a **request**. Anyone who can give
  logins sees it and can give them a role within their own limits, or decline.
- The owners listed in Cloudflare's `ADMIN_EMAILS` are always Universal and
  cannot be removed in the app, so nobody can be locked out.

## 4. The permission table

**✓** can, within their reach · **own** only their own entries / own event ·
**view** see but not change · **–** no

| Action | S | EL | RL | RA | SL | SA | F | FA | U |
|---|---|---|---|---|---|---|---|---|---|
| **Selling** | | | | | | | | | |
| Sell books, take pre-orders, record donations | ✓ | ✓ | ✓ | view | ✓ | view | view | view | ✓ |
| Edit or delete a sale | own | ✓ | ✓ | – | ✓ | – | – | – | ✓ |
| Deliver a pre-order | own | ✓ | ✓ | – | ✓ | – | – | – | ✓ |
| Mark a pending payment as paid | own | ✓ | ✓ | – | ✓ | – | – | – | ✓ |
| Hand over change owed to a customer | own | ✓ | ✓ | – | ✓ | – | – | – | ✓ |
| Accept or decline another region’s pre-order request | – | – | ✓ | – | ✓ | – | – | – | ✓ |
| “My sales” tile on the top bar | ✓ | – | – | – | – | – | – | – | – |
| **Money** | | | | | | | | | |
| See money totals | own | ✓ | ✓ | view | ✓ | view | ✓ | ✓ | ✓ |
| “My cash” window in the totals bar: the cash they collected themselves (b581; live) | ✓ | – | – | – | – | – | – | – | – |
| Deliver cash to the Event Lead (two taps) | ✓ | ✓ | – | – | – | – | – | – | – |
| Cash Tracker | – | ✓ | ✓ | view | ✓ | view | ✓ | view | ✓ |
| Change owed and Pending Payments lists | own | ✓ | ✓ | view | ✓ | view | view | view | ✓ |
| “$ Received”: the dollars that actually arrived | – | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Record a cost | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Record an expense (for the records or to be paid back), with receipts | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| See every expense and the Finance To do; record one for someone else | – | – | – | – | – | – | ✓ | ✓ | ✓ |
| Pay back or decline an expense; Reimbursement Settings | – | – | – | – | – | – | ✓ | view | ✓ |
| Finance section: overview, reports, compare | – | – | – | – | – | – | ✓ | ✓ | ✓ |
| Regroup seasons, regions and events for Compare | – | – | – | – | – | – | ✓ | – | ✓ |
| View as (practice space only) | – | – | – | – | – | – | – | – | ✓ |
| Act as Someone (App Developers only; live since b662) | – | – | – | – | – | – | – | – | App Developers |
| See cost totals and money after costs | – | – | – | – | – | – | ✓ | view | ✓ |
| **Stock** | | | | | | | | | |
| See stock in their region | – | view | view | view | view | view | view | view | view |
| See stock in every warehouse, everywhere | – | – | view | view | view | view | view | view | view |
| Transfer between the region’s warehouse and its events | – | own | ✓ | view | ✓ | view | view | view | ✓ |
| Move stock between warehouses (regions, seasons, Earthly HQ) | – | – | ✓ | view | ✓ | view | view | view | ✓ |
| Receive books in transit | – | own | ✓ | view | ✓ | view | view | view | ✓ |
| Add Stock from outside the tour | – | – | ✓ | view | ✓ | view | view | view | ✓ |
| Set a count outright; correct or delete a shipment | – | – | – | – | – | – | – | – | ✓ |
| Closing counts | – | own | ✓ | view | ✓ | view | view | view | ✓ |
| Devotee storage (sub-warehouses) | – | own | ✓ | view | ✓ | view | view | view | ✓ |
| **Setup** | | | | | | | | | |
| Create places | – | – | ✓ | view | ✓ | view | view | view | ✓ |
| Close or reopen places | – | own | ✓ | view | ✓ | view | – | – | ✓ |
| Add new book titles | – | – | ✓ | view | ✓ | view | – | – | ✓ |
| Prices and currencies | – | own | ✓ | view | ✓ | view | view | view | ✓ |
| Payment types | – | own | ✓ | view | ✓ | view | view | view | ✓ |
| Payment QR codes | – | own | ✓ | view | ✓ | view | view | view | ✓ |
| Edit Book Display | – | own | ✓ | view | ✓ | view | view | view | ✓ |
| Consignment: groups, books, prices, payouts | – | own | ✓ | view | ✓ | view | view | view | ✓ |
| Sell consignment books | ✓ | ✓ | ✓ | view | ✓ | view | view | view | ✓ |
| Edit Wording | – | – | – | – | – | – | – | – | ✓ |
| **People** | | | | | | | | | |
| Give logins | – | ✓ | ✓ | view | ✓ | view | – | – | ✓ |
| Emergency sales links | – | ✓ | ✓ | – | ✓ | – | – | – | ✓ |
| Remove someone’s access | – | own | ✓ | view | ✓ | view | – | – | ✓ |
| **Records** | | | | | | | | | |
| WhatsApp and Speciality Reports | – | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| See the Activity Log | own | ✓ | ✓ | view | ✓ | view | view | view | ✓ |
| Undo from the Activity Log | own | ✓ | ✓ | – | ✓ | – | – | – | ✓ |
| Google spreadsheets | – | – | view | view | view | view | view | view | ✓ |

Notes on the table:
- **Expenses** (b238) are enforced by the server already (server/src/expenses.js),
  ahead of Stage 2, and work for every role, including those that still see
  "Not quite yet". Not yet rows in the 🔐 Permissions window. For now they and
  the Finance section work **only in the practice space**; the live server
  refuses them.
- **Deliver a pre-order**: Sellers at their own events, leads at their own places,
  off their own shelves or from outside the system (Gita, 24 Dec 2026).
- **“My cash” window** (b581, Gita, 25 Dec 2026) is followed by the app: the
  window Sellers have in the totals bar, with that person's own cash, for anyone
  it is given to, at every level they work at. Set for a role or for one person;
  a person's own setting wins at all their places. Only Sellers have the "Hand
  your cash" button in it. Inventory roles, who never sell, do not have it.
- **Set a count outright** is Universal only. A **closing count that does not
  match** is not written over the records: it is flagged (see 5.4).
- **Cash Tracker by person** (b619, Gita, 27 Dec 2026, practice first): "Person in charge of cash reconciliation
  needs cash tracker. Leads need access to cash tracker. Finance needs access to cash tracker." The person named for
  the cash at a place (Reconcile) has it for the places whose cash they count, whatever their role, and can transfer
  what they hold from there. The leads who can move cash today, and Finance, can transfer too. A Finance Assistant
  looks only.
- **Already with Rasika** (b620, Gita, 27 Dec 2026, practice first): on a cash sale or donation, for the leads and
  above. A Seller does not have it; they hand their cash to the Event Lead as before.
- **Deliver cash** is only between a Seller and their Event Lead, two taps (the
  Seller hands over, the Event Lead confirms). Everything beyond that is the
  Cash Tracker.
- For a Seller, **money totals** means only the cash they collected themselves.
- **Create places**: a Regional Lead creates events, a Seasonal Lead regions,
  Universal seasons — each only below themselves. **Close**: an Event Lead
  closes their own event; anyone higher closes anything below them.
- **Event Leads may move books into devotee storage** (sub-warehouses).
- **Spreadsheets** are view-only for everyone but Universal; view-only still
  allows *File → Make a copy*. Event-level people have no file of their own.

## 5. New features that come with this

1. **"My sales"** — a Seller's top bar shows the books they sold, in place of
   the money tiles.
2. **Cash handover** — "Hand your cash to *Gita*" (the Event Lead by name; a
   choice when there are several); Gita confirms.
3. **Sales by seller** — a panel in the regional section: each seller's books
   sold, cash collected, cash handed to their Event Lead, cash still with them;
   opens into a per-event breakdown. Seen by leads, assistants, Finance,
   Universal.
4. **Count mismatches flagged up** — at closing, a count that differs from the
   records leaves the records as they are and raises a mismatch ("Festival:
   expected 12 Sri Radha (English), counted 10") to the next person up: an
   event's to its Regional Lead, a region's to the Seasonal Lead, a season's to
   Universal. The counter may add a note. That person accepts the count (stock
   changes, with their name and reason) or finds the error and closes it with a
   note. An event may close with a mismatch open ("• Closed, with a count to
   look into"); its region cannot close fully until all are resolved.
5. **Event-level prices and consignment** — an event's own price overrides the
   region's, for that event only; consignment groups can belong to an event.
6. **Names everywhere** (see 1).
7. **Every spreadsheet** carries at the top: *"If you wish to edit this sheet,
   please make a copy. Note that this sheet is being created from the app. If
   you wish for any changes you make to be reflected permanently, you must
   change them in the app itself."*

## 6. Stages

| Stage | What | Status |
|---|---|---|
| 0 | This file | done |
| 1 | People and sign-in: People panel, several roles per person, giving and removing within your limits, requests, display names, emergency links, roles ending when their place closes | **built** — see below for what each role can use yet |
| 2 | Every rule in section 4 enforced by the server; each person sees only what their roles allow | to do |
| 3 | Section 5 features 1–5 | **built** (b223–b225) — see below |
| 4 | Spreadsheets: the note at the top, per-person view-only sharing, each person's own files listed | **built** (b226) — see below |
| later | Payment emails matched automatically; the printing-to-warehouse work merged in | not planned yet |

### What Stage 1 lets each role do, until Stage 2

Stage 1 gives people their logins before the full rules exist, so each role
works through the nearest permission set the app already had, **never a wider
one**:

| Role | Works as, until Stage 2 |
|---|---|
| Universal | the full app (as admins did) |
| Regional Lead | a regional link for their region |
| Event Lead | a sales link for their event, plus the People panel (add Sellers, emergency links) |
| Seller | a sales link for their event |
| Regional / Seasonal Assistant, Seasonal Lead, Finance, Finance Assistant | can sign in and be given roles, but see "your access starts with the next update" |

### Stages 3 and 4, as built

- **My sales, My cash, cash handover, Sales by Seller** (b223): as in section 5.
- **Count mismatches** (b224): an event's go to its Regional Lead; a region's
  go to Universal until the Seasonal Lead can sign in (Stage 2).
- **Event prices and event consignment** (b225): set by Universal and the
  Regional Lead. An Event Lead's "own" comes with Stage 2.
- **Spreadsheets** (b226): the note is the first line of every tab. Each file
  is shared in Google Drive with the people whose roles reach it — Universal
  as editors, everyone else as viewers (they can use *File › Make a copy*):
  Finance and Finance Assistant every file; Seasonal Lead and Assistant their
  season's; Regional Lead and Assistant their region's and its consignment
  groups'; Event Leads and Sellers none. This already applies to the roles
  that cannot use the app yet: they find their files under "Shared with me" in
  Google Drive. Taking a role away takes its access away on the next minute;
  anyone a file was shared with by hand is left alone. A role keeps its view
  after its place closes. **Spreadsheet Links** in the app shows a person only
  their own files (no folders); "Rebuild spreadsheets now" (Universal only)
  replaces the old Sync sheet button.

## 7. For the printing-to-warehouse work

Both halves use this one permission system. The inventory areas above
(Stock) are where printing-to-warehouse joins: books from the printer arrive
either at Earthly HQ's warehouse or straight at a regional warehouse. New
actions for that work should be added to section 4 with a row of their own,
using the same nine roles.

## Live since b725 (30 Dec 2026)
- **Regional Leads** send books from their own places to any open region or season, seeing only the names there (b683). On their
  region's page, "Due to Rasika" boxes stand in place of the money totals (b684).
- **Deleting a sub-warehouse**: Season Leads (their own season) and Global Level roles only (b688).
- **My cash** for whoever logged the sale; **Cash owed by others** for Regional and Season Leads (b686).
