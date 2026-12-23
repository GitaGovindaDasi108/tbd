# b567: App Access: edit everything, delete roles, listed by location (live)

Gita, 23 Dec 8:36 PM IST: "I need to be able delete roles for people in app access. I need to be able to edit the roles/locations I've given. New Rule: When I ask for an edit function, it means I need to be able to edit everything."
Gita, 23 Dec 8:40 PM IST: "Also, please organize roles by location, then by role."

- [ ] App Access: people are listed under each location (Everywhere, then season › region › event), then by role, then by name. Someone with roles in two places is under both.
- [ ] Open a person: each role has **Edit** and **Delete** (Delete asks first).
- [ ] ✎: one window with name, WhatsApp number, email for messages and every role: change the role, the location or Training only, delete it, or ＋ Add a role. Save keeps it all as one change; one ↶ takes it all back.
- [ ] Fixed: on live, ✎ opened with the WhatsApp number and email empty, and saving would have erased them.

Limits: nobody changes their own role. Leads change only roles they could give and remove already. The Google address a person signs in with is not editable.

Manual step: merge, then hard-refresh the live app.

Tests: test/pplroles567.js, test/browser-pplroles567.js. Not tried on a real phone.
