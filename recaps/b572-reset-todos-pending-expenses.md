# b572: To Dos start over from live, Pending Expenses at Global Level

Gita, 24 Dec 2:28 PM IST: "Notifications/to-dos are not updated when practice resets to the live app: please fix. Also "pending expenses" isn't showing up in the to-do in the dashboard. It should show up here."

Practice and Training:
- [ ] "Start over from the live app" now also brings everyone's own To Dos, Pending Expenses and dismissed low stock alerts from live. Those made only in practice go. Before, practice kept its own old ones.
- [ ] The To Do and the bell show it at once, with no hard-refresh.
- [ ] Starting over sends no email or phone message for the items it brings in.
- [ ] View as therefore shows a person's own live To Dos, as of the last start-over.

Live, Practice and Training:
- [ ] Global Level › To Do Summary: Pending Expenses, with Add cost, Edit and ✕, as on the other pages. Its Show filter and 📋 report have it too.

Pending Expenses are kept with each person, so everyone sees their own.
Cloudflare: only the To Do rows that differ from live are written.

Manual step: merge, wait for the server to deploy, hard-refresh, then press "Start over from the live app" once.

Tests: test/practice.js, test/browser-todoreset572.js (iPhone, Android and computer sizes). Not tried on a real phone.
