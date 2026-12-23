# b564: Record Training Videos opens in a window of its own (practice)

Gita, 23 Dec 12:06 PM IST: "When I open a video recording screen, it needs to open in a new window, leaving the practice/developer override on another tab so that I can manipulate variables."

- 🎬 Record Training Videos (View as bar) now opens the recording in a new window of its own, the size of the screen, with the same View as, place and page. The tab you pressed it in stays as it was (View as bar, Developer Override panel), not recording.
- The recording window follows that tab: when you save something there (yourself or through Developer Override), the recording window reads again within a moment; when you change View as there, the recording window switches to the same View as.
- The recording window has no Override panel and no room kept for one.
- ⏹ Stop recording in the recording window closes it.

Checked (practice, 1400 wide): the window opens recording with the same View as and no gap; the first tab is not recording; a save in the first tab makes the recording window read again; changing View as in the first tab changes it there; Stop recording closes the window. browser-override519 and browser-viewas417 pass as on main. Not tried with real screen-recording software.
