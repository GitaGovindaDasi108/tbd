# b518: Gita's Build Notes, round 3 (20 Dec, all practice first)

| Note | What changed | Where to see it (practice) |
|---|---|---|
| "When I click + new note, it should add it to To Build not Built" | Cause: pressing ＋ New note while the last note was still saving let that save take the box back, so the next words replaced the earlier note (which had already moved to Built). Now the box always starts a fresh note; words are never saved into a note that is Built or Deleted; emptying the box starts a new note. | 📝 Build Notes |
| Transfer Existing Stock: courier name and WhatsApp boxes the same height | Name boxes with a list (couriers, receivers) were 30px beside 41px number boxes; now both 41px. | Transfer Stock › Books Need to Travel › Save and Continue |
| Remove "Emergency sales link" from App Access | Gone from App Access; the server makes no more links and no longer works out, at every sign-in, which events each person could make one for. Links already given keep working until their event closes. | App Access |
| No ugly gaps between boxes; less dead space in Distribution by Title cards | Before a full-width box, half-width boxes are shared between the columns so their bottoms come out even (Global Level: a 328px hole down to ~100px; season: ~337px down to ~125px; region: ~40px). Title cards with nothing under their two lines are 87px instead of 119px. | Global Level, a season, a region (computer) |
| Move the Build Notes window and any pop-up, and scroll what's underneath | Drag a window by its title bar. Once moved it floats on its own: the page behind is no longer dimmed and can be scrolled. A new window opens in the middle again. | Any window, 📝 Build Notes |
| Multiple Destinations | Page 1: where from, "These books are a new printing" (with cost), and every destination (no books). Then one page per destination: its books, where they are, couriers with ＋ Add another courier (each with their own receiver when "Same receiver" is unticked, and the books they carry; Courier 1 carries the rest), "Did this require shipping costs?" (with reimbursement), note. Then Review and submit. The printing cost is shared over the destinations by copies. | Add Stock › ＋ Multiple Destinations |

Server: `BUILT_BY_CLAUDE_.b518` lists these six notes, so practice moves them to Built.

Checks: run-all all clear (appup483 passes on its own; it fails now and then in the full run, as before).
browser-b493 (updated for the new pages) 66 passed, browser-bnote492 58 passed, browser-hq475, browser-drag pass.
browser-fold fails the same way on main. Harness on a copy of live data: no overlaps in any box layout; Multiple
Destinations saved 1 batch with 2 couriers (Courier 2 with their own receiver), 1 shelf add, printing 666.67 + 333.33
of 1000, shipping 50; nothing spills at 390px or on a computer.
