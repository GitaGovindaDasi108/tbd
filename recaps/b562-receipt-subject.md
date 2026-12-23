# b562: each emailed receipt arrives as its own email (live)

Gita, 23 Dec 11:41 AM IST: "Receipts need to send distinct emails, rather than globbing onto previous emails when they are sent."

- Gmail puts emails with the same subject from the same sender into one conversation. Emailed receipts had subjects like "Receipt ABC from …", so a receipt sent again (or one without a receipt number) joined the earlier email.
- Now every emailed receipt's subject ends with the moment it was sent, e.g. "Receipt ABC from … · 23 Dec 2026, 11:42:08 am", so each one arrives as its own email.
- Nothing else about the receipt or its PDF changed.

Checked: receipt email browser tests (b470, b475) pass; b472's receipt checks pass (its 4 fails are about the Transfer Stock menu item, not receipts); deploy gate 0 FAIL.
