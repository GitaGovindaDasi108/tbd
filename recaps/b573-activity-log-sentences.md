# b573: The Activity Log in plain sentences

Gita, 24 Dec 6:51 PM IST: "I need for the activity log to be much more intelligible. Same thing one line summary - XX books in transit from Publisher to Mumbai marked arrived - then you can click dropdown for more information. Please change and push live"

Live, Practice and Training, side menu › 🗒 Activity Log:
- [ ] Every entry is one short sentence, older entries too: "50 books in transit from Publisher to Delhi Warehouse (Global) marked arrived".
- [ ] A drop-down under it ("▸ 6 titles and details", "▸ Details") holds the rest: titles, full place names, who carried it or the courier and tracking, payment before and now, notes. The sentence itself opens it too. Entries with nothing more to say have none.
- [ ] Names that were missing, where the record kept them: a deleted event or region, the old name of something renamed, which settings of a region changed, which payment types came and went, cash moved from where to where (was "undefined").
- [ ] Search also looks inside the drop-downs.
- [ ] The question before a Delete uses the same short sentence.
- [ ] "Everything ... Did" (a tap on a name, where names can be tapped) reads the same way.

Not changed: Delete, undo, who may see what, and the records themselves. Some old entries never kept a name; their drop-down says so.
Cloudflare: nothing more is written. The log is worded when it is opened.

Manual step: merge, wait a minute or two for the server, hard-refresh.

Tests: test/actlog573.js, test/browser-actlog573.js (iPhone, Android and computer sizes, live and practice). Not tried on a real phone.
