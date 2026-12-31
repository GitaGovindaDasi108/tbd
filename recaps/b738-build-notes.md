# b738: Build Notes round (31 Dec 2026, 12:42 PM IST)

- [ ] LIVE (Gita's live note): a Sell to Ship row in the Sales Log names the buyer, and the payment type is left off it to make room
  (SS_BUYER_ON, logItemHTML). Tested at 320, 360, 390 and desktop: nothing bleeds (test/browser-saleship633.js).
- [ ] LIVE (Gita, 31 Dec, 12:46 PM IST, "Anything in the Book Tour 2027 season shouldn't show in 2026 ... It shouldn't be calculate din
  2026", "It shouldn't have expenses counted in 2026"): at Global Level with Show = 2026, Book Tour '27 is gone from Net Sales by Season,
  Sales by Season, the To Do and Books in Transit (YR_SEASON_ON, yrUnitShown, yrLaterSeason, yrRoadLater). Its sales and expenses were
  already left out of every 2026 figure (pages and Finance), checked on a copy of live. Claude's call: under 2027, the 2026 seasons' rows
  (all zeros there) are left out of those two season tables the same way; the To Do keeps earlier years' items, as her b734 card said.
- [ ] Global Level printing bills (24 Nov, 20 Dec) for books that went to Book Tour '27: on the pages they count as the cost of each book
  when it is sold, so in the year of the sale; in Finance the share of the books sent to Book Tour '27 counts in 2027, the books still
  at Delhi Warehouse (Global) by the bill's date. Unchanged.
- [ ] PRACTICE data, no code (Gita's practice note, and "can you go into the individual spreadsheets"): Book Tour '26 Adventures carry
  their own money from the event sheets, ₹63,200 for 162 copies, taken off the same sub-region's lump sum of the same payment type, so
  Tour Totals are unchanged. Sent by the tour thread as past-tour/tour-totals-26-v3.json.

Tests: browser-saleship633 (292), browser-years716 (255), browser-b731, b734, match728, overlap715, expfor723, past727, globalseller712; gates.
Not tested on a real phone.
