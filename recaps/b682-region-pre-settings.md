# b682: a region's Pre-Settings for transfers and the reconciliation team (practice)

Gita, 29 Dec 2026: one warehouse, one courier, one receiver set once for a region; go straight to confirm, with Edit; only between
the regional warehouse and events; the reconciliation team too; one place in the menu; asked when an event is set up. "Yes to
transfer, no to add stock."

- [ ] PRACTICE: Location Admin › ⚙️ Pre-Settings, in place of Reconcile Settings. At a region (admins): warehouse, transfer type,
      courier, receiver, and the Reconciliation Team (the same records as Reconcile Settings).
- [ ] PRACTICE: Transfer between the region's warehouse and its events, either way, starts filled in and goes from the books straight
      to Check and Confirm. ✎ Edit there opens the couriers page for that transfer only. Reconcile's transfer does the same.
- [ ] PRACTICE: Multiple Destinations: each covered destination's page starts filled in (books and couriers share that page).
- [ ] PRACTICE: New event asks "Do you want to use the pre-formatted settings for this region?" once the region has any set.
- [ ] PRACTICE: the answer is changed at the event, Location Admin › ⚙️ Pre-Settings. Events made before the question use the settings.
- [ ] PRACTICE: undo, redo and the Activity Log cover all of it. Saving writes 2 rows.
- [ ] Live, and Add Stock, are unchanged.

A blank courier or receiver: the couriers page is asked, with the rest filled in. Regional Leads choose the team; the transfer details are
for admins. Storage: `_regions.xferPre` (JSON), `_events.pre` ('yes' / 'no').

Tests: test/preset682.js, test/browser-preset682.js (iPhone, iPhone SE, Android, desktop; LIVE=1). Not tried on a real phone.
Known, there before (b681 too): on a 320 px phone the books table in Transfer is 11 px wider than its window.
