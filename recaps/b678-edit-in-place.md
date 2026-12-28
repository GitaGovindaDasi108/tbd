# b678: every Edit changes only what you change

Gita, 28 Dec 2026, 6:31 PM IST: "'Edit' means I am taken to the protocol where I filled out the information. The information that I
originally filled out appears in the protocol as I filled it out. When I change information, only the information I changed is
updated. Nothing else is duplicated, recreated, or deleted. Just what changes, changes."

Live and practice (each opened filled in, saved untouched = nothing written and no log line, then one thing changed)
- [ ] Activity Log › Edit on a transfer or an Add Stock: the same entry changes, its costs stay on it. It used to be taken out and
      written again. A line says what changed ("Edited a transfer ...: Sri Radha 12 → 10"); its Edit opens the same transfer.
- [ ] Books in Transit › Edit: the same batch, with every courier, receiver, date and box filled in. A batch from outside opens
      today's Add Stock pages (it opened the old form, without its couriers).
- [ ] Reconcile › Edit reconciliation: nothing is taken back. The counts, where the books went and who carries them are filled in;
      Submit changes that same count, its differences and the same transfer. Save and Exit is not offered while editing.
      Books that have arrived since, or went in several loads: it says so and changes nothing.
- [ ] Shipping and printing costs changed inside those: the same expense, also when "paid back" is switched.
- [ ] Uncategorized Sales, a donation: the same line; its time stays to the second.
- [ ] A region's name, a partner's title, a batch's short details, dollars received, an expense: only what was changed is sent.
Also in this build: Edit a sale: the donation box, now live too (b676 recap); b677, add people (its own recap, practice).

Not changed
- Edit on a cash transfer still opens the Cash Tracker, not a filled-in form: the other person may have confirmed that money.
- Uncategorized Sales: a number marked Estimated is still worked out again when the amount changes.

How: Code.gs movesFit_ (movements in place), editSay_, reconCountEdit_, EDIT_ONLY_; index.html movesEditLocal, reconEditGo, tsIfChanged.
Tests: test/editrule676.js (42), test/browser-edit676.js (iPhone SE 320, iPhone 390, Android 412, desktop 1280; live and practice).
Not tried on a real iPhone or Android phone.
