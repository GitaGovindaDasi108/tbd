# b559: Stock, Sales, Screens and Build Notes go live (To Do stays in practice)

Gita, 23 Dec: "Everything for stock should go live. Everything for sales should go live. Everythign for screens should go live. I would like to have build notes in live and in practice." Then: "No I changed my mind. Hold on the to-do".

Live now
- Stock: new Add Stock with Check and Confirm; new Transfer; ＋ Multiple Destinations; boxes (Itemized/Loose, Pack Loose Books, box labels); shipping and printing costs with "I don't know the cost yet"; several couriers, courier types, tracking site; stock card lines; Transfer log and Books in Transit; red over-max warning (BN4..BN24, MULTI_DEST_ON, PAGE_OF_ON, NO_SENT_ON, BN22_ON, BN23_ON flags true).
- Sales: Multiple Book Sale table with Full Set and Clear (MBT_ON); Settle asks the payment type (SETTLE_TYPE_ON).
- Screens: main-screen boxes order and ⇅ Arrange Boxes; drag ⠿ lists; "Page 1 of 2" and phone Back; Profile with only Done (PF_DONE_ON); Training tag and wider amount box.
- Build Notes: live too, App Developers only (client BNOTE_ON, server BNOTE_ON = true). Live keeps its own notes; practice keeps its own (Start practice over no longer copies live's).
- `server/read-live.sh buildnotes-both` takes the open notes from live and practice; BUILT_BY_CLAUDE_ marks each Built on the server it came from.

Stays in practice
- To Do and 🔔: To Do "Show ▾" list, Global Level's To Do for every region (server GLOBAL_EYE_ON), Costs to enter in the 🔔 (notify pexp), own To Dos in the 🔔 in amber boxes, "Label Boxes" To Do (new client flag TD_ON = PRACTICE_NEW).
- View as, Developer Override, Record Training Videos, Push my settings (VA5_ON = PRACTICE_NEW).

Also folded in: PR 305 (b558, window buttons stay above the iPhone keypad).

Checked
- Deploy gate: workergolden, auth, bridge, readkey, buildtag: 0 FAIL.
- Live Add Stock and Transfer (boxes, Pack Loose Books, labels, Check and Confirm) at 390×844: Back, Cancel, Mark in transit, Confirm all in sight; no Label Boxes To Do on live; no overflow.
- Main screen live at 390 and 1400: no overflow, To Do in the old style.
- Browser tests: same results as main (addstock 1, arrange 2, hqtodo396 2, transfer 4 fail on main too).
