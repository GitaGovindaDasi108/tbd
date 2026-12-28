# b674: the screen stays still, and typing goes on where it was

Gita, 28 Dec 2026, 4:42 PM IST: "I've seen twitchy screens on mobile. Please go through and make sure this rule is being followed on
every aspect of the app. When users are entering data, they shouldn't ever have to find where they left off. It should be
intuitive for the data entry to continue."

Live and practice.

- [ ] Any page, scrolled to the bottom: when the app checks for changes, or you save, delete, undo or transfer, the view stays.
      (iPhones before iOS 27 were thrown up the page; Chrome and Android hid it.) Finance pages too.
- [ ] Wide tables keep how far you slid them sideways, and lists how far you scrolled them, when the page refreshes.
- [ ] Typing or choosing in a box on the page: someone else's sale waits until you pause, so no list shuts in your face.
- [ ] New Region › Currencies, then tap a price: the cursor goes into the price (it was lost when the prices were drawn again).
- [ ] Pop-ups: the button or search box you touched stays under your finger when something above it opens, closes or gets shorter
      (Titles & Sections › Search a title, Payment Types › Add, Costs › Add cost, Stock Report).
- [ ] A window that closes and opens again after a save (Payment Types, Sub-Warehouses, Carriers) keeps its place.
- [ ] Closing any window: the page behind is where you left it, also after the iPhone keypad pushed it.
- [ ] Android: the keypad opening no longer lays the whole page out again.
- [ ] Top bar: "Saving…" / "Up to date · 11:14:18" keep one width, so ↶ ↷ don't move.
- [ ] Add Stock, Transfer, Subtract Stock to a place in another season: opens with the latest counts, never last visit's first.

Left as they were: an error message still scrolls into view; a full-screen search list on phones; Payment Pending in a sale hides
the payment type above it, so the buttons move up a line.

Records changed: none. Server reads and writes: none added.
Test: node test/browser-still674.js (iPhone 390, iPhone SE, Android 412, desktop; keypad up and down). Not tried on a real phone.
