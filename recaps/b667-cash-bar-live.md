# b667: the "cash transactions to be accepted" bar goes live

Gita, 28 Dec 2026, 4:35 PM IST: "Make the cash confirmation buttons at the top live."

- [ ] LIVE › top of an event, region or season page, under the Reconcile bar: "There are X cash transactions to be accepted."
      Tap to open; each handover with Received / Not received. Only for the person who answers that cash; gone when nothing waits.
      (RECV_BOX_ON + RECV_BAR_ON = true; the old "Cash to confirm" tile stays off.)

Records changed: none. Rows: one handover row per answer, as before.
Tests: browser on a copy of today's live at Rohini, 390 and 1400 (2 waiting → Received → 1, list stays open, no overflow);
workergolden, auth, bridge, readkey, buildtag. Not tested on a real iPhone or Android phone.
