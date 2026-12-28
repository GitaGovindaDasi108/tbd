# b671: Transfer Cash: tick places or type your own amount (live)

Gita, 28 Dec 2026, 4:44 PM IST: "In the cash tracker. I should be able to choose to transfer pre-filled amounts from the events OR
enter my own amount. Push to live right away."

- [ ] LIVE: Cash Tracker › Transfer: when the cash comes from more than one place, each place is listed with a tick and its amount,
      under its currency. Ticking fills the amount box with the ticked places' total; Transfer Amount then moves exactly those
      places' cash.
- [ ] LIVE: typing in the box clears that currency's ticks, and the typed amount goes as before (oldest first).
- [ ] Transfer All is unchanged. Where there is only one place, nothing new shows.

Tests: on a copy of live, as Sri Kunda Lata, at 390 and 1400 wide: Rohini + Gurugram ticked fills ₹33,700 and sends Rohini 10,000 and
Gurugram 23,700 only; typing clears the ticks; nothing wider than the window; no page errors. test/browser-cashperson619.js (116
checks, desktop, iPhone, iPhone SE, Android). Nothing was sent to the live server. Not tested on a real phone.
