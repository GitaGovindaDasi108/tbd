# b582: Permissions with on/off ticks (practice), and no longer cut off (live too)

Gita, 25 Dec 2026, 5:11 PM IST: "When I try to change the permission in practice, this happens [the table cut off half way, blank underneath]. Let's make it on/off check boxes instead of drop downs, for ease. Also ... if this update will in any compromise the read/write limits for cloudflare, please don't do it."

Live and practice:
- [ ] 🔐 Permissions: the whole table shows and the window scrolls; it was squeezed and cut off half way.

Practice only:
- [ ] By level and By person: a tick box on every row. Ticked = they have it.
- [ ] A highlighted box differs from their roles (or, By level, from the standard table). Tap again to go back.
- [ ] "Own only" and "View" are said beside the tick; off and on again gives the same, not more.
- [ ] The list stays still when you tap. Nothing is saved until Save.
- [ ] The table fits a phone, with no sideways scrolling.

Cloudflare: ticking sends nothing. A Save writes the same 2 rows as before (measured on a test copy).

Manual step: merge, wait a minute or two, hard-refresh.

Tests: test/browser-permtick582.js, test/browser-mycash581.js. Not tried on a real phone.
