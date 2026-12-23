# b558 · Buttons in sight on iPhone too (live and practice)

- [ ] iPhone: with the number keypad up, a window ends above it, so Cancel, Transfer and Save stay in sight, and the box
  being typed in stays in sight. Before, the keypad lay over the buttons.
- [ ] Small phones (iPhone SE): the same, with the window as short as 190px. Sideways with the keypad up, scroll to them.
- [ ] Android and computer: as in b557.

Where: ⇄ Transfer Stock, Add Stock and the app's other pop-up windows. Manual step: merge, then hard-refresh.
Tested: test/browser-xfandroid557.js (Transfer pressed through to the end) and test/browser-buttons558.js (29 windows).
Keypads and browser bars are imitated in Chromium: not tried in Safari or on a real phone.
