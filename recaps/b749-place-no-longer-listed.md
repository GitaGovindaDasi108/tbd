# b749: the page no longer stays at "A place no longer listed" (2 Jan 2027, IST)

- [ ] LIVE and practice, Gita ("Why are the events in surat no longer listed? Fix immediately"): when the event open on the page is not in the records
  after all (a new event the server did not accept, one undone with ↶, one deleted), the page goes to that event's region, where its events are
  listed. Before, it stayed at "A place no longer listed" with everything at zero, and the regular check did not correct it.
- Surat's records were never touched: Tex Story and Govardhana Mahotsav are in the live records, open, with their sales. Nothing in the data was changed.
- Found by repeating it on a copy of the live records: a new event in Surat that is not accepted gives exactly the page in Gita's screenshot.
  Which of these happened on Gita's computer is not known: the live log has no change after 1 Jan, 9:48 PM IST, so it was not an undo or a delete today.
- A change that was not accepted is still kept, under "1 change not saved — tap to see", as before.
- Code: posKeep in index.html, called by derive. Nothing more is read from or written to the server.
- Tests: browser-gone749 (13 checks at each of 320, 360, 390 and 1280 wide; owner and Regional Lead). run-all has the same 27 problems with and without this change.
- Not tested on a real phone.
