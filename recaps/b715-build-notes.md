# b715: the rest of Gita's Build Notes (29-30 Dec 2026)

Built on top of b714 (speed work, b713 with practice #228). One merge holds b713, b714 and b715.

## Live notes
- **#37** "App access says Cash With People": the Cash Tracker's own headings (People, Locations and Events, Cash with others, My cash) no longer carry her wording to every other "People" in the app. App access reads "People" again; the Cash Tracker keeps her labels. (`LBL_HERE_ONLY` in index.html)
- **#38** Tracking numbers: one tap copies the number and, when a tracking website is known, opens it in a new tab, so she only has to paste. Works on Books in Transit cards, a sale's drop-down and transfers. A shipped sale's own line in the sales log now shows its tracking number. (`TRK_OPEN_ON`, `SS_TRK_LINE_ON`)
- **#39** Books in Transit lay over Distribution by Title: reproduced on a copy of live (Remote Sales, computer width, after a redraw); b713 had already fixed the cause (boxes were packed before the cards had their final size). The rule "no box may ever lie over another" is now a standing check, `test/browser-overlap715.js`: every level, 2 phones and 7 computer widths, on arriving, after a redraw, after an update, after folding boxes and opening a transit card. Also swept every open place of the live copy (42) and practice copy (44): none overlap.

## Practice notes (built for live and practice)
- **#223** Cash Tracker: with nobody chosen to reconcile cash, the People row says "Me", in the My cash column, with no hint. (`CT_ME_ON`)
- **#224** People: a "Search names" box over the list. (`PPL_FIND_ON`)
- **#225** Ship to Buyer: the devotee in charge of delivery confirmation must be chosen; "To Be Assigned" is a choice, which puts "Assign who confirms delivery: …" on the To Do of whoever entered it. The person named is told "Please confirm when BUYER has received BOOK" (or "N books"). (`SS_TBA_ON`; Code.gs `ssassign` kind)
- **#226** ↶ ↷ for every role: Inventory, Regional Inventory Lead, Logistics, Global Seller (server refused them) and Finance / Finance Assistant (no buttons in Finance, server refused) now undo and redo their own changes. Still only their own. (Code.gs `INVENTORY_ACTIONS`, core.js `ownUndo`, index.html `undoBarShow`)

## Tests
test/b715.js, test/b715undo.js, test/browser-undo715.js, test/browser-ctme715.js, test/browser-overlap715.js, test/browser-saleship633.js (tracking + To Be Assigned), test/b642.js (wording). Gate: workergolden, auth, bridge, readkey, buildtag. Speed: browser-open668, browser-same713, browser-skel714.

Not tested on a real phone (iOS and Android are emulated by size, touch and user agent).
