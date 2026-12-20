# b491: phone notifications turn on with one press (live)

Gita, 20 Dec 2026, 9:20 AM IST: "When I set up push notifications on my phone, it took two presses to turn it on. Should only need one."

- [ ] 🔔 › Notifications: pressing Push the first time now turns it on in one press. Before, the first press could fail while the app's background helper (service worker) was still starting. It now subscribes through the ready helper, and if the phone refuses the first time, it waits a moment and tries once more by itself.

Manual steps: merge, then hard-refresh the live app. To try it on a phone that already has Push on, set it Off first, then press Push once.

Tests: test/browser-b490.js with a stand-in phone that refuses the first try: one press turns Push on (practice 32, live 24 pass). Not tested on a real phone.
