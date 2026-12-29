# b716: 2027 starts fresh, 2026 kept (29-30 Dec 2026)

Practice only, for App Developers. Live is unchanged. Built on top of b715: one merge holds b713, b714, b715 and b716.

## What changed, and where to see it
- **"Show" on the sales pages**, over the totals at every level including Global Level: 2027 to begin with, then Current season (Global Level), Last month, Last 3 months, Last 6 months, Last year, All time, 2026. The totals, Distribution by Title, Collections, Sales by region or season, Totals by Payment Type and Sales by Seller follow it. (`yrRun`, `yrBar` in index.html)
- **Pending from 2026** is on its own line in Pending Payments ("From 2026: ..."). The To Do, cash, Reconcile and stock never go by the year.
- **Sales Log** in Year-Round: headings 2027 and 2026, and a Year filter.
- **Finance**: "Overview - 2027" and "Expenses - 2027", with Show beside From and To. Typing dates takes over; choosing under Show clears them. What is still owed or still to pay back from 2026 is named. Reimbursements and Per-Book Calculations are not by the year. The fiscal year starts 1 January.
- **WhatsApp reports and CSV** follow Show and name the year.
- **"See it as 1 January 2027"** in the practice banner, on to begin with, gone on 1 January. While on, what is dated from 30 December counts as 2027.
- **"Year-Round '26" is "Year-Round"** in practice: one row, one Activity Log line, which can be undone.
- **Bell, App Developers only**: one notice per open 2026 season, with its open regions and events. Nothing is closed by it.

## How the year is decided (nothing is stored on any record)
`seasonYear_` in Code.gs: the year of a season's last day (Finance's dates), else the year in its name. Year-Round and Global Level: each sale or expense by its own day, in India. An expense goes by the day it is for.

## Tests
test/years716.js, test/browser-years716.js (320, 360, 390, 820 and 1280 wide). On a copy of live: All time gives the same boxes as with no year at all, 2026 + 2027 add up to All time in Finance, and drawing took the same time. Gate, speed and overlap tests pass; the older tests that fail are the same ones that fail on b715.

Not tested on a real phone (iOS and Android are emulated by size and touch).
