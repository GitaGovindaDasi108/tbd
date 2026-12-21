# b520 — 🛠 Developer Override in View as (Gita, 20–21 Dec 2026)

Gita: "When I view as ... I need the ability to change the circumstances in that view as to be different than the live app ... Can you put a 'Developer Override' within the 'view as' feature." Design agreed 21 Dec 11:49 AM IST: "Yes. and before everything else."

- [ ] **Practice only** (View as is practice only): the 👁 View as bar has 🛠 Developer Override.
- [ ] Override on: you get your own menu and powers back, standing at the same place you were viewing (e.g. Vishal's event), so you can Add Stock, transfer, etc. to set things up. The bar turns gold-brown: "🛠 Developer Override — You, with your own powers, at Vishal Seller's place".
- [ ] "Back to Vishal Seller's view" switches it off: you are in their exact view again, seeing what you set up. "Stop viewing" ends both.
- [ ] Nothing from one identity lingers under the other (the saved copy is cleared on each switch; no shadows).
- [ ] Also: the page now starts below the View as bar however many lines it wraps to on a phone, so the bar no longer covers the header.
- [ ] Works the same in your 🎓 Training Solo copy (only on your phone).

My style pick (easy to change): the gold-brown colour of the bar while Override is on.

Checked: test/browser-override519.js at 390 px and desktop (seller sees an empty shelf and can't add stock; Override adds 7 at the seller's event; back in the seller's view the 7 are there; Stop viewing clears it; bars don't spill); node test/run-all.js.
Not tested: on a real phone.

Manual: merge the PR, hard-refresh practice.
