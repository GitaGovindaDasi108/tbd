# b509: printing and shipping histories show real names (live)

Gita, 20 Dec 2:45 PM IST: "ev_4g3qcv is Vrindavana. When Sales get transferred, the name in all transactions needs to transfer with it." (Vrindavana was turned from an event into its own region.)

**Cause.** On 19 Dec the Vrindavana event's sales and books were moved to the new Vrindavana region's warehouse and the event was deleted. Places that no longer exist were shown by their code. The same happened to the old "Gurudeva's Stock" event, and to three shipments that were undone/deleted on 3 Dec.

- [x] A deleted place whose sales were moved now goes by where they went: Finance › Expenses › the Seasons printing card's History at Global Level reads "Transferred 96 books to Vrindavana" (was "ev_4g3qcv"). Live.
- [x] Its cost share moves there too: Vrindavana now carries 90 Seasons copies (≈$350), and there is no more card with no place name. Shares still add up to the whole bill.
- [x] Shipments that were undone or deleted no longer appear as codes in a History (the books never left, so the cost stays put).
- [x] Anywhere else the app names places (transfer log and other lists), such a place now shows where its sales went instead of "A place no longer listed".
- [x] On a copy of today's live records: 28 codes in printing/shipping Histories before, 0 after.
- [x] Test: test/bookcost.js (3 new checks; they fail without the fix). `node test/run-all.js` all clear. Finance › Expenses fits at 390 px and 1150 px (test/browser-b329.js; its other failures are the same on main).
- No rows written: worked out from the existing records each time.
- Manual step: merge (the Cloudflare server redeploys itself), then hard-refresh live.
- Not tested: on a real phone.
