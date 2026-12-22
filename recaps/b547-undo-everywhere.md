# b547: ↶ ↷ work again, each in its own space (fix)

Why ↶ said "That action is not available on this link" while viewing as a Regional Seller: the server never got the b539 change that lets every role press ↶ ↷. Every Cloudflare server deploy since PR 288 (22 Dec 8:00 AM IST) stopped at its pre-deploy check: test/workergolden.js compares the server with Google's side request by request, and the two named the person behind each change differently (_activity.whoKey). So live and practice servers are still on b538: server parts of b539–b546 never went out (↶ ↷ for everyone, each courier's own date, Build Notes marked Built / fragments to Deleted).

- [ ] test/workergolden.js names the person on the Cloudflare side the way Google's side does, so the check passes and the server deploys again (checked locally: 0 differences; auth, bridge, readkey pass).
- [ ] ↶ ↷ keep to their context (Gita, 22 Dec 3:20 PM IST): live and practice were already separate servers; now Training (App Developers' 🎓 Training) and each View as (including Developer Override at that View as) reach only what was done there. Before-b539 lines without a name key are reached only in the plain app.
- [ ] New test/undoctx547.js: practice, Training, View as and Developer Override sales, each ↶ / ↷ reaching only its own (10 checks pass). undoown539, undo361, undofin347, undopeople361, undoredo347 still pass.

After merge: the Deploy the Cloudflare server run should go green; then hard-refresh.
