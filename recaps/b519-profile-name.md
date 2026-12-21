# b519: a new name in Profile saves, and follows you everywhere (LIVE, a fix)

Gita, 21 Dec: "when I went into my profile to change my name in Live, after I clicked save ... it didn't save."

Cause: Profile has two Save buttons. The one under WhatsApp Number and Email saved only those and said "Saved",
so a name typed above it was never sent (live records: no name change was ever saved).

- [ ] Profile (menu › your name › Profile): every Save, Done, and Enter in the name box save whatever changed
      (name and contact details). Toast: "Saved. Your name is now …". Same look as before.
- [ ] A new name is written wherever the app names that person: batches they sent, receive (picked from the app's
      people, or typed with their old name) or carry as courier (typed with their old name), each courier's part
      and receiver, the names of those watching a delegated batch, sub-warehouses named for them, their sales
      (Sold by), expenses, cash handovers, stock requests and calls for help; Saved Contacts follow (pairings and
      merges that named them). Only the rows that change are written. The Activity Log keeps names as they were.
- [ ] The same happens when an App Developer changes someone's name in App Access › ✎.
- [ ] Notifications: anyone with an active request or To Do item that names the person sees
      "Mouli S has changed their name to Syamasundari." on it, marked New (and sent by email/phone by their usual
      settings). The bell's "You sent stock to …" says it too, New until the bell is opened. For 30 days.
- [ ] ↶ takes a name change back: the name and every record it changed, in one step.

Manual steps: merge the PR (the server redeploys itself), then hard-refresh the live app.

Tested: test/b519.js (20 checks, server), test/browser-b519.js (Profile at 390 px; bell at 390 and 1150 px, no
spill), node test/run-all.js all clear, browser-b508/b510 pass. browser-sellers.js fails the same way on main
(not from this change). Not tested: a real phone push.
