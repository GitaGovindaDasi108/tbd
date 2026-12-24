# b574: Pre-order spreadsheet: unmatched cities, and each region only its own (live)

Gita, 24 Dec 7:02 PM IST: "if this happens again (a city that is not one of the 6 book tour regions, send me a notification. Just me.)"
Gita, 24 Dec 7:02 PM IST: "everyone with regional access and below should only see pre-orders from this [engine] from their region."

- [ ] 🔔 › On your To Do › 📍 Unmatched cities: the city as written, the buyer, the book and how many. The owner's login only. Go › opens Global Level.
- [ ] By phone and email too, if any of Requests, To Do or Help is turned on for them in Profile › Notifications.
- [ ] A blank city counts. It goes once the city is put right in the sheet, the pre-order is moved, or it is delivered. The Assam one of 20 Dec is left out: already known (its city is now Delhi in the sheet).
- [ ] Any event › To Do › Pre-Orders (and its 📋 report): Regional Leads, Regional Inventory Leads, Inventory, Regional Sellers, Event Leads and Sellers are sent only their own region's spreadsheet pre-orders. The server refuses Paid and Deliver on another region's.
- [ ] Season Leads and Global Level roles still see every region's. A pre-order with no region shows only to them.
- [ ] Regional Sellers of two regions with no open events could be shown each other's region: each now gets only their own.

This narrows b566, where every event listed every city's.
"Region" is the app's own list for the season (7 open in Book Tour '27 on 24 Dec).

Manual step: merge, wait a minute or two for the server, hard-refresh. No extra Cloudflare rows are written.

Tests: test/pocity574.js, test/browser-pocity574.js, test/browser-posell566.js, test/posheet462.js. Not tried on a real phone.
