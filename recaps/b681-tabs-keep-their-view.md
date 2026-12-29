# b681: every tab keeps its own view (Practice and Training)

Gita, 29 Dec 2026, 10:07 AM IST: "When I am in training mode, I should be able to open multiple views in multiple tabs and have them stay static ... The inventory tab should not refresh to become a regional seller view."

Cause: a 🎬 Record Training Videos window or tab copied the View as chosen in any other Practice or Training tab, and refreshed into it (built that way in b564). Ordinary View as tabs already kept their own view.

- [ ] 🎬 Record Training Videos (View as bar): the recording keeps the view it was opened with, whatever other tabs choose, also after a refresh. It still shows what is saved in other tabs.
- [ ] In Practice, each recording opens a window of its own; a second one used to replace the first. The message says it keeps its view.
- [ ] A save still waiting to be sent keeps the view it was made in, so another tab never sends it as its own view.

To change the view of a recording: stop it, choose View as, record again.
Live is unchanged. Test: test/browser-tabs681.js. Not tried on a real phone.
