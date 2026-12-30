# b728 — build notes round (30 Dec 2026, 11:04 PM IST: "Build all build notes.")

Live notes (built live):
1. Edit Multiple. "Just above Dec 2026 ... you can choose "Edit Multiple" edit multipel makes the check boxes show, and for now, the
   only option is to cahnge the payment account." Finance › Expenses: the ticks (b722) are hidden until Edit Multiple, which sits just
   above the first month. Ticking shows the Payment Account bar (Rasika, SSF, + Add an account). "✓ Done" hides the ticks again and
   lets go of what was ticked. Flag EXP_MULTI_ON. Claude's calls: the word "Done" for the button when on; it stays on after marking.
2. Finance's search "round to match the round search box in the sales portal": the same round box, 31px high.
3. "Anywhere where ther are two search fields on the same horizontal plane, make them match, choose the smaller": Name and Language
   over the stock (43 → 41), the change we owe and its money in a sale (43 → 41), the navigation line (path drop-downs 34 → 31, the
   search's 31), Finance's boxes over its lists. A sweep of every level, every menu item's window, a sale, a pre-order and every
   Finance section finds none left (test/browser-match728.js).
4. The search and Show "round to match one another": Show is now the search's round box, 31px high.
   CSS under html.m728 (MATCH728_ON).

Practice note:
5. "Expesnes need a show in (Currency) box": Overview's Show in beside From and To (the same choice); the column reads the currency
   (EXP_CUR_ON = PRACTICE_NEW). "make the boxes in overview and expenses uniform ... rounded edges ... the height of the From/To boxes":
   every box over Finance's lists is 30px high with the app's 10px rounded corners. Claude's calls: 30px (From/To were 25px, plain);
   this styling goes live too, since live note 3 asks for one height there.

Checks: browser-match728 (49), expfor723, expfrom722, yrinline723, open668, same713, skel714, overlap715, workergolden, buildtag,
auth, bridge, readkey. Not tested on a real phone (emulated iPhone SE 320, Android 360, iPhone 390, computer 1280).
