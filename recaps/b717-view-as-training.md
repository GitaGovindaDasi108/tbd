# b717: View as shows only what the person sees (practice note #229, 30 Dec 2026)

Gita: "When I view as, I should see only what the user sees. No one but the app developer should see anything that isn't pushed
to live. So when I'm viewing as someone I shoudl only see what they actually see in the training space." (screenshot: the 2027
"Show" list, a practice-only feature, while viewing as someone)

- View as in the practice space is now the person's Training space: only what is live (no 2027 "Show" list or other practice-only
  features), and the space is called Training. View as's own tools (Developer Override, its people list and arrange) stay.
  Developer Override's own panel is still the App Developer's practice view. Solo is not offered while viewing as.
- Cause of the wider fault (found 29 Dec, see memory trainee-switch-bug): the page read who you are from the LIVE sign-in before
  switching to the practice one, so nobody was a trainee there and everyone who opened the practice link saw what is still in
  practice. It now reads the practice sign-in. (index.html TRAINEE_FIX_ON, VA_TRAINEE)
- The server treats a View as as a trainee too (core.js VA_TR), so the server-side practice features follow.
- Tests: test/browser-va717.js (9 of its checks fail on b716). Also passing: practice, practiceonly472, solo500, browser-solo500,
  browser-tabs681, browser-actas658, undoctx547, the deploy gate. browser-viewas417, browser-b485 and browser-override519 fail the
  same way on b716 (older tests, not about this change).
- Not tested on a real phone.
