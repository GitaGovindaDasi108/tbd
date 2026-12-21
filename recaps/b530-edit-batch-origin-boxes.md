# b530: Edit Batch in Transit keeps where the batch came from, and its boxes (LIVE fix)

Gita, 21 Dec 2026 10:24 PM IST: "Bug alert - The origin should remain the same" (screenshot: Transfer From empty when
editing a Global Level batch to Bangalore from the Book Tour '27 page).

- Cause: the batch left Danvir's sub-warehouse at Global Level. Seen from a season's page, Global Level is not in that
  season's region list, so the edit could not name Delhi Warehouse (Global) and put the sub-warehouse there, which
  Transfer From does not offer. Now it finds Global Level (and any other season's region) and opens on its warehouse,
  with the sub-warehouse's rows filled in.
- The batch's boxes are filled in too (Itemized Boxes, every line, numbers and box labels), for Transfer and for batches
  from outside the system. Before, editing would have sent the batch again without its boxes.
- Box totals take their books from the shelves the batch left first, so the origin stays the same.
- Checked on today's live data (batch sh_3nd9qpzf, 56 boxes, from Book Tour '27 › Bangalore) at 1400px and 390px:
  origin, sub-warehouse counts, boxes, receiver and sender kept after saving. run-all and browser-transit pass.

## Global Level from every season's page (Gita, 21 Dec 10:30 PM IST: "Global level should be attached to everywhere")
- Names and place lists already showed Global Level everywhere. The season's own region lookup did not, which caused the bug above.
- New anyRegion()/holdersAny(): a batch heading TO Global Level (its warehouse or a Global Level sub-warehouse such as
  Danvir's), seen from a season's page, now lands where it was aimed and Receive lists Global Level's warehouse and
  sub-warehouses. Before, the warehouse line was blank and a batch aimed at a Global Level sub-warehouse would have
  landed on no named place. Also "You sent stock" and stock-request delivery lines name the Global Level warehouse.
- Checked: a test batch from a Book Tour '27 region to Danvir's sub-warehouse, from that season's page.
