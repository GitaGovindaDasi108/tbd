# b562: each emailed receipt arrives as its own email (live)

Gita, 23 Dec 11:41 AM IST: "Receipts need to send distinct emails, rather than globbing onto previous emails when they are sent."

- Gmail puts emails with the same subject from the same sender into one conversation. Emailed receipts had subjects like "Receipt ABC from …", so a receipt sent again (or one without a receipt number) joined the earlier email.
- Now every emailed receipt's subject ends with the moment it was sent, e.g. "Receipt ABC from … · 23 Dec 2026, 11:42:08 am", so each one arrives as its own email.
- Nothing else about the receipt or its PDF changed.

Checked: receipt email browser tests (b470, b475) pass; b472's receipt checks pass (its 4 fails are about the Transfer Stock menu item, not receipts); deploy gate 0 FAIL.

## Also in this PR: b563, the recording view fills the screen (practice)

Gita, 23 Dec 11:59 AM IST: "My Regional inventory lead video recording view is off." While recording a training video with Developer Override on, the override panel is hidden but the page still kept 440px free for it on the right, so the app stopped short with a blank strip. Now that room goes while recording (html.rec body.has-star), and the app fills the screen as people see it. Outside recording, Override keeps its panel and room as before. Checked at 1600 wide: recording 0px kept, not recording 440px.
