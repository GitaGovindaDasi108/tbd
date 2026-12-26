# b606: lighter on the server and on phones (live)

Gita, 26 Dec 5:02 PM IST: "Yes to both", on the two fixes offered: live's pre-order check, and the payment QR pictures.

**Live's pre-order check**
- [ ] Google still hands in the pre-order sheet every 5 minutes. The app goes through the pre-orders only when the sheet
  changed, or something was saved in the app, since the last look: about 1,800 rows read before, 8 after.
- [ ] Paid or delivered in the app is still written back to the sheet, and tried again until the sheet has it.

**Payment QR pictures** (📱 Digital Payment QRs)
- [ ] The pictures are downloaded once and kept on the phone, not sent again with every refresh. A refresh on the live
  records is about 0.2 to 0.4 MB, not 4.4 MB. They also show with no signal once they have been downloaded.
- [ ] Manage codes, Save: big pictures are made smaller, wherever the same picture is used in that season. Each one is a
  line in the Activity Log ("Made a payment QR picture smaller") with its own ↶.
- [ ] A picture this phone never had, with no signal, says "The picture could not be loaded. Check your signal."

Checked with the 7 QR pictures saved in live, before and after being made smaller: each scans to exactly the same code,
also at the size a phone shows it. Together 4.2 MB before, 1.0 MB after.

Manual steps: merge, wait a minute or two, hard-refresh. Then once, at the region with the big pictures: Digital Payment
QRs › Manage codes › Save, which makes the ones already there smaller.

Tests: test/livefeed606.js, test/browser-qrpics606.js (iPhone, Android and desktop sizes). Not tried on a real phone.
