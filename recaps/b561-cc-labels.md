# b561: "Country Code" and "Phone Number" above the two phone boxes (live)

Gita, 23 Dec 10:48 AM IST: "anywhere that those two fields exist, please have field description of "Country Code" and "Phone Number"".

- Every place with the two phone boxes now has "Country Code" above the + box and "Phone Number" above the number box, in the app's label style (small capitals, grey). The form's own label (e.g. WhatsApp Number) stays above them.
- The + box is a little wider (96px) so "Country Code" fits above it.
- A phone number now has its own line on a computer too (it already did on a phone), e.g. Profile and App details show WhatsApp and Email one under the other, so the number box keeps its room.
- Extra-courier rows (＋ Add another courier): name, the two boxes and ✕ line up along the bottom.

Checked at 390 and 1400: Profile, App details, Record Sale, Ask for Help, Transfer page 2 incl. a second courier. iPhone/Android button tests pass on live; deploy gate 0 FAIL; phone-box browser tests b455 b463 b493 b506 b508 shipdel505 0 FAIL. Not tried on a real phone.
