# b525: Developer Override as a "star" (practice)

Gita, 21 Dec 2026, Build Note ("like eating a star in Mario"). On the card she chose "Their screen, my menu beside it".

- [ ] **View as › 🛠 Developer Override** no longer reloads the page as you. Their screen stays exactly theirs, and a panel opens beside it on the right with your own app at the same place: your ☰ menu and your powers. On a phone the panel covers the screen, and ✕ closes it.
- [ ] Anything you save in the panel is saved as you. Their screen is then read again, as them, so you see the change from their side straight away.
- [ ] The View as bar says "🛠 Developer Override is open beside it" and has "Close Developer Override". Stop viewing, or viewing someone else, closes it too.
- How it works: the panel is the app at `?practice&ovr`. In there, everything kept on the device is stored as `practice:ovr:…`, so the panel is never viewing as anyone and doesn't mix its saved screens with theirs. It shares only your sign-in. Practice only (`BN5_ON`).
- Checked:
  - Harness: viewing as Regional Lead · Surat at 1400px and 390px, the panel loads as an App Developer at Surat, a save in it went through as you, and their screen was read again once.
  - `node test/run-all.js` all clear, `browser-viewas417` all clear.
