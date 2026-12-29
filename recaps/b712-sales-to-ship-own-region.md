# b712: "Sales to ship" only for its own region (live + practice)

Gita, practice Build Note #228, 30 Dec 2026, 12:32 AM IST (screenshot: a bell with "On your To Do: Sales to ship 1, Book Tour
'27 › Ahmedabad"): "This is being shown in notifications for someone who has seller permission for Mumbai. It should not be there."

Found: the person was Mumbai's Regional Inventory Lead (a role that reaches the whole season, to move books between regions). The
Sales to ship To Do went to everyone whose reach covered the place, so every Regional Inventory Lead in Book Tour '27 (Mumbai,
Delhi, Surat) had Ahmedabad's. Live has the same code, so live had it too.
- [ ] LIVE + practice: a Regional Inventory Lead's To Do shows Sales to ship of its own region only.
- [ ] Checked every To Do kind for every person on a copy of practice: this was the only one reaching outside a person's place.
      (Books in transit for Regional Inventory Leads was already limited, b565.)

Tests: test/b712.js (live and practice; fails without the fix); on a copy of practice, every person's notifications: no Regional
Inventory Lead has another region's Sales to ship. b633, gate. Server only: no screen changed.
