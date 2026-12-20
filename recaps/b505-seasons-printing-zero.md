# b505: Seasons printing cost no longer shows $0 (live)

Gita, 20 Dec 2:30 PM IST: "Why does printing seasons say $0. It shouldn't say zero." Fix it live.

**Cause.** At 12:31 PM IST on 20 Dec, 2,320 Seasons (English) were put with Danvir Nitai Prabhu, a devotee storing books for Global Level. The book-cost math treated a devotee storing books as a place of its own, outside Global Level, so the printing's share went with the books to "nobody" and Global Level's Original Printing card fell to $0 (0 books). The same had already happened, in smaller amounts, with Nityananda Rama (23 copies, Global Level) and Radha Caran (68 copies, Vrindavana).

**Fix.** Books with a devotee storing books keep their cost at that devotee's level (region or Global Level). Server only (Code.gs, `bookCostCalc_`). No rows are written: the cost split is worked out afresh each time.

- [x] Finance › Expenses at Global Level: Seasons "Original Printing" shows about ₹8,46,342 / $9,108 for 2,343 books again (worked out on a copy of today's live records; before the fix: $0, 0 books).
- [x] Vrindavana's Seasons printing share now includes Radha Caran's 68 copies (₹25,286 / $272 for 70 books, was ₹722 for 2).
- [x] The shares still add up to the whole bill (₹9,03,054 / $9,718.67).
- [x] Adventures (English) printing from today: Global Level's share includes the 104 copies with Danvir Nitai Prabhu (154 books, ₹32,566).
- [x] No more nameless printing cards for a devotee storing books.
- [x] Test: test/bookcost.js (2 new checks; they fail without the fix). `node test/run-all.js` all clear.
- Not changed: how much each book sold cost (per-copy cost was already right).
- Manual step: merge the PR (the Cloudflare server redeploys itself), then hard-refresh the live app.
- Not tested: on a real phone. Card fit was checked with the existing browser test for these cards (test/browser-b329.js, Finance › Expenses fits at 390 px and 1150 px); its three other failures are the same on main.
