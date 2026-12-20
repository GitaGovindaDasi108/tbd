# b497: combined build (Gita, 20 Dec 2026)

Folds in b492 (Build Notes + ＋ To Do in the bell, PR 249) and b493 (Multiple Destinations, branch a0zf94). b494 and b496 (Not Arrived Yet) were merged on their own first.

## New in b497
- [ ] 👁 View as › ↕ Arrange shows the section titles (App Development, Sales, Logistics, Finance). Drag a role by ⠿, or use ↑ ↓, within its section. The View as role list keeps the titles, in your order. **Practice** (View as stays practice).
- [ ] Notifications: pressing one Push button changes only that button, like Email. Nothing greys out; if the phone refuses, the choice goes back. **Live** (fix).
- [ ] Contacts: "Did you mean …?" now also knows the app's people. A name that differs only in capitals is fixed without asking. **Practice** (CT_MEAN_ON).
- [ ] Spaces renamed: App Developers see 🧪 Practice space; everyone else sees 🎓 Training space (banner, menu, tab title). "Practice only" roles are now "🎓 Training only" (People, sign-in message). **Live** wording.
- [ ] Re-open on solved help requests. **Live** (client SUP_REOPEN_ON, server gate removed).
- [ ] "A newer version… Refresh to get it" only appears once the new page can really be fetched (checks every 30 s, up to 10 min). **Live** (fix).
- [ ] Sending first, Receiving second, with titles, in Add Stock (not there yet), Multiple Destinations, Not Arrived Yet and Transfer Existing Stock page 2. **Live** layout.

## Steps
- Merge the PR, then hard-refresh live and practice. The server redeploys itself on merge.

## Not tested
- A real phone's push prompt (headless browser, Push setup stubbed).
- Training/Practice wording seen as a real trainee account (checked by flag in the browser test).
- The home-screen app name for practice still says "Practice" (icon/manifest left alone).
- test/browser-transfer.js already stops on main too (not caused by this build).
