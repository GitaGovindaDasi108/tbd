# b564: Record Training Videos opens in a window of its own (practice)

Gita, 23 Dec 12:06 PM IST: "When I open a video recording screen, it needs to open in a new window, leaving the practice/developer override on another tab so that I can manipulate variables."

- 🎬 Record Training Videos (View as bar) now opens the recording in a new window of its own, the size of the screen, with the same View as, place and page. The tab you pressed it in stays as it was (View as bar, Developer Override panel), not recording.
- The recording window follows that tab: when you save something there (yourself or through Developer Override), the recording window reads again within a moment; when you change View as there, the recording window switches to the same View as.
- The recording window has no Override panel and no room kept for one.
- ⏹ Stop recording in the recording window closes it.

Checked (practice, 1400 wide): the window opens recording with the same View as and no gap; the first tab is not recording; a save in the first tab makes the recording window read again; changing View as in the first tab changes it there; Stop recording closes the window. browser-override519 and browser-viewas417 pass as on main. Not tried with real screen-recording software.

## Also in this PR: b565, Regional Inventory Lead (practice)

Gita, 23 Dec 12:12 PM IST: "Regional Inventory does not need notifications for books in transit unless they have been tagged as a recipient or they have transfered the books themselves. Also, Regional inventory should not be able to add new stock."

- Books in Transit notices (🔔, emails, phone notices): a Regional Inventory Lead is told only of batches they sent (or watch, after a Delegate), or were named to receive. Other batches coming to their regions no longer reach them. Server: noticesFor_ opts.rilOwn, on in practice (notify.js forPerson).
- Add Stock: a Regional Inventory Lead no longer has ＋ Add New Stock in the menu, and Add Stock (one or multiple destinations) says "The Regional Inventory Lead role moves books with Transfer, but does not add new stock." Transfer stays. Client RIL_NOADD_ON = PRACTICE_NEW. (The server still accepts the save underneath Add Stock from them, since Transfer and Subtract Stock use the same one.)

Checked: a batch to an RIL's region that they neither sent nor receive is no longer in their notices; one naming them as receiver still is (live unchanged). Viewing as a Regional Inventory Lead in practice: no Add New Stock, Add Stock refuses, Transfer is there; live unchanged. Gate tests, b464 (Logistics), b470, b472, browser viewas417, override519, b470 pass.
