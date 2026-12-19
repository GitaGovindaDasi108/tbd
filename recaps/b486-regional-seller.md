# b486 + b487: Regional Seller role

Asked by Gita, 19 Dec 2026, 7:25 PM IST: "We need a 'regional seller' role. They are sellers who will have access to every event in a region." Its own PR, not folded into any other. **Live and practice**. b486 (PR #242, merged) was practice only; b487 makes it live (Gita, 7:36 PM IST: "push this role live").

- [ ] **1. New role: Regional Seller.** People › Add someone › Role: "Regional Seller", under Sales between Event Lead and Seller. Where: a region. Shown on the person as "Regional Seller · Vietnam · Kartika".
- [ ] **2. Every event in the region.** A Regional Seller signs in as a Seller and can pick any event of their region from the place bar (Region › Event ▾). Events of other regions are never shown. An event added to the region later appears by itself; a closed event drops off.
- [ ] **3. Exactly a Seller's permissions.** Sell, pre-order, donations; My sales / Whole event / My cash tiles; no money totals, no bank, no stock setting, no giving logins.
- [ ] **4. Cash goes to the right Event Lead.** "Hand your cash to …" names the Event Lead of the event they are at (Hanoi → Hari, Saigon → Sita).
- [ ] **5. Who can give it.** Universal (and App Developer), a Seasonal Lead in their season, a Regional Lead in their region.
- [ ] **6. Permissions table.** App Development › Permissions has a "Regional Seller" column next to Seller, starting with the Seller's settings.
- [ ] **7. Live.** The live app offers it and gives it, and so does practice. The Practice only tick works with it like any role.
- [ ] docs/PERMISSIONS.md updated.

## Manual steps
Merge the PR (the Cloudflare server deploys itself on merge), then hard-refresh the live app (and practice).

## Tested
- New test/regseller486.js (19 checks, server: live gives it and they sell as a seller there, practice gives, events of the region only, new event joins, closed drops off, sells at Rome and Milan but not Paris, Regional Lead gives it in their region only, Permissions column).
- New browser test test/browser-b486.js (24 checks at phone 390 px and desktop 1150 px): giving the role in People, signing in as the Regional Seller, both events, tiles, hand-over to the right lead, nothing spilling with VND 1,250,000.
- node test/run-all.js: all pass except appup483's row-count check, which flickers between 3 and 4 the same way on main (timing; unchanged). browser-b472, browser-b475, browser-b485 still pass.

## Found, not changed (older than b486)
- At phone width, a very long event name in the place bar ("Hanoi Ratha-yatra Festival at Hoan Kiem Lake") is cut with "…" but its bar is 9 px wider than the screen, so it can scroll sideways a little.
- People › Emergency sales link: with a very long event name, the drop-down runs past the right edge of the window on a phone.

## Not tested
- A real phone.

Cloudflare: giving the role writes one row, as any role does. Nothing else writes.
