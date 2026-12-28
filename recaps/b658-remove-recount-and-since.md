# b658: Recount and "sales made after a count" removed from practice

Gita, 28 Dec 2026, 1:46 PM IST: "Remove 2 and 3 from practice" (2 = 🔁 Recount, b616; 3 = sales made after a count on their own line, b599).

- [ ] PRACTICE › an event or warehouse already counted › Reconcile › Books: the 🔁 Recount button is gone. ✏️ Edit reconciliation stays, and so
      does "Count the Books Again" / "Count the Books Still Here" of the new Reconcile pages (b641).
- [ ] PRACTICE › the banner at the top of an event or region: no "Since then: 3 sales…" line, no "Count the new money" / "View" button and
      no New Since the Count window. In Reconcile › Money, no "came in since" line.
- [ ] Practice now counts as live does: a later sale is part of the records, so counting again compares with everything taken so far.
- LIVE is unchanged: neither was ever on there.

Records changed: none. Rows the old feature left in practice stay in the table and are read by nothing.
Rows written: fewer (no extra row for a payment collected or a pre-order handed over after a count).

Known, and the same in live before this: (1) a missing book reads "resolved", and the banner "Reconciled.", once the counted books have been
transferred away; (2) counting one payment type in a separate save drops the open shortage of another. b599 had put both right in practice
only, so they are back there too. Gita is asked whether to fix them in both.

Tests: test/browser-rcremoved658.js (72: 320, 360, 390, 1280; practice says word for word what live says), browser-reconall641,
golive626, golive632, withrasika620, recongroup600, rcsave627, cashperson619, mycash581, b615, b617, b625, b647 and others; run-all has the
same 25 failures as main. Not tested on a real iPhone or Android phone.

Also in this PR: b657, bigger drop-down arrows on phones (its own recap).
