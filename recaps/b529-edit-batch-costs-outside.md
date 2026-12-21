# b529: Edit Batch in Transit, shipping cost and batches from outside (LIVE)

Gita, 21 Dec 2026 10:02 PM IST: "I should be able to edit the shipping cost if this is the problem. ABSOLUTELY EVERYTHING
editable. And why would batches from outside the system be excluded? Include them. Partial arrivals, ok."

- Edit Details on a batch in transit (Transfer Stock form) now shows "Did this require shipping costs?" filled in from the
  cost recorded for the batch. Change the amount or currency, take it off (No), add one, or switch reimbursement.
  The expense is changed in place (same expense, its receipts and notes kept; its description gets the new count and places;
  it moves to where the books now go). Books moved straight to a shelf: the cost goes on those copies (bookLink tx).
- Batches from outside the system open Add Stock, filled in: Coming From, destination (same season), Not there yet,
  every title and number, courier, tracking, receiver, expected arrival, note, shipping cost, printing cost (Finance).
  "Already at the destination" adds the copies straight to the shelf; its costs go on those copies.
- Not Arrived Yet batches open the same form, headed for the shelf they were added to; counts are limited by their
  Add Stock entry; "Already at the destination (it arrived after all)" puts them back on the shelf.
- Partly arrived batches keep the short Edit Details.
- Server: reshipShipment accepts outside sends, `adjust` (outside, straight to shelf) and `arrive` (Not Arrived Yet).
- ↶: the stock change and each cost change are their own Activity Log lines (cost first).
- Tested on the live copy at 1400px and 390px: sh_p2i0yg6c (cost 500 → 650, then off; and moved straight to shelf →
  cost relinked to the copies), sh_7k7oeo0v from outside (tracking, count, cost 40 → 55, then Already there),
  sh_etoahjnp Not Arrived Yet (50 → 40, refused 60, arrived after all, ↶). run-all and browser-transit pass.
