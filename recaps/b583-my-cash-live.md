# b583: The “My cash” permission is live

Gita, 25 Dec 2026, 5:25 PM IST: "Push this permission live."

Live:
- [ ] ☰ App Development › 🔐 Permissions › By person › choose the person › Money: “My cash” window in the totals bar › "Can" › Save. "No" takes it away, "As their roles" puts it back.
- [ ] That person sees My cash in the totals bar, with only the cash they collected themselves, when they next open or refresh the app.
- [ ] Until it is set, nothing changes: Sellers and Regional Sellers have it, nobody else.
- [ ] Training follows live.

What was set in practice does not carry over: set each person on live.

Still practice only: the on/off ticks in Permissions (b582). On live the rows are drop-downs.

Cloudflare: no added writes; 1 or 2 more rows read when the app checks who someone is.

Manual step: merge, wait a minute or two for the server, hard-refresh live.

Tests: test/browser-mycash581.js, test/browser-permtick582.js. Not tried on a real phone.
