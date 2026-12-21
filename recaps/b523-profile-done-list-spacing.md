# b523: Profile with only Done, Build Notes in Training, list lines like Books in Transit

Asked by Gita on 21 Dec 2026 (IST).

- [ ] **Profile: no Save buttons, only Done (PRACTICE first).** Flag `PF_DONE_ON = PRACTICE_NEW`. In ☰ › Profile, the name and contact Save buttons are gone. Done saves everything and closes. Enter in the name box still saves.
- [ ] **Build Notes in 🎓 Training (App Developers).** `BNOTE_ON = PRACTICE_NEW || (PRACTICE && DEV_TRAINING)`. The 📝 button and the App Development › Build Notes item show in Training as well as Practice. No server change was needed.
- [ ] **Distribution by Title list view spaced like Books in Transit (LIVE).** The b521 rules moved from practice to live: 38px lines, 5px between lines, and 15px above a line that carries a language label. The data and features on the cards are unchanged.
- Checked:
  - Harness on live data: the list view has 5px gaps at 390px and 1400px, with no overflow.
  - Profile on a 390px phone: only Done shows, the WhatsApp number saved, and the window closed.
  - Training: Build Notes open, and a saved note reads back.
  - `node test/run-all.js` all clear. `browser-b519` and `browser-bnote492` pass.
