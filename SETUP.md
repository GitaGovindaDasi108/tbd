# Book Sales: setting it up

A simple book sales app: **Regions › Events**, books and stock, sales, pending
payments, donations and expenses, all in **₹ INR**. Everyone with a login can
do everything.

It needs two free accounts:

- **Google**: one Google Sheet holds every record, and its script answers the app.
- **GitHub**: shows the web page (GitHub Pages).

Nothing else (no Cloudflare). Allow about 20 minutes.

---

## Part A: the Google Sheet and its script

1. Sign in to your **new Google account**, then open **sheets.new** to make a new blank spreadsheet.
2. Give it a name at the top left, for example **Book Sales Records**.
3. In the menu, choose **Extensions › Apps Script**. A new tab opens with a file called `Code.gs`.
4. Delete everything in it. Open `Code.gs` from this folder, copy **all** of it, and paste it in. Press the 💾 **Save** icon.
   (At the top left, click "Untitled project" and call it **Book Sales Server**.)
5. In the bar above the code, pick **setup** in the drop-down list of functions, then press **▶ Run**.
   - Google asks for permission: **Review permissions** › choose your new account.
   - It may say *"Google hasn't verified this app"*. That is normal for your own script: click **Advanced** › **Go to Book Sales Server (unsafe)** › **Allow**.
   - Go back to the spreadsheet tab: it now has tabs called Books, Regions, Events, Sales, Expenses, and so on.
6. Back in Apps Script, press the blue **Deploy** button › **New deployment**.
   - Click the ⚙️ gear next to "Select type" › **Web app**.
   - Description: `Book Sales`
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Press **Deploy** (allow access again if asked).
7. Copy the **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy…/exec`. Keep it for Part B.

## Part B: the web page on GitHub

1. Sign in to your **new GitHub account**. Top right **＋** › **New repository**.
   - Repository name: for example `book-sales`
   - Choose **Public** (free GitHub Pages needs a public repository; the records stay private in your Google Sheet, and there are no passwords in these files).
   - Press **Create repository**.
2. On the new repository's page, click the link **uploading an existing file**.
   Drag in **every file from this folder** (`index.html`, `config.js`, `Code.gs`, `picture-left.svg`, `picture-right.svg`, `favicon.svg`, `apple-touch-icon.png`, `SETUP.md`, and the `test` folder if you like). Press **Commit changes**.
3. Click **config.js** in the file list › the ✏️ pencil (Edit). Replace `PASTE_YOUR_WEB_APP_ADDRESS_HERE` with the Web app URL from Part A, keeping the quote marks around it. Press **Commit changes**.
4. Go to **Settings** (top of the repository) › **Pages** (left side).
   Under *Build and deployment*: Source **Deploy from a branch**, Branch **main**, folder **/ (root)** › **Save**.
5. Wait one or two minutes and refresh that page. It shows your app's address, like
   `https://YOUR-GITHUB-NAME.github.io/book-sales/`. That is the link everyone uses.

## Part C: first use

1. Open the app's address. It says **"Welcome! Create the first login"**. Type your name, a login and a password.
2. **Books** › **＋ Add a Book** (or **＋ Add several** to paste a list: `Title, Language, Price`).
3. **Home** › **＋ Add Region**. Inside the region: **＋ Add Stock**, then **＋ Add Event**.
4. In an event: **⇄ Transfer** books in from the region, then press **Sell** on a book.
5. **People** › **＋ Add a Person** for everyone else. Send them the app link, their login and password.
6. **Settings**: the app's name, book categories, payment types and kinds of expense.

## Pictures

The two header pictures are placeholders. To use your own: in the GitHub repository,
**Add file › Upload files** and upload the two pictures (for example `left.jpg` and `right.jpg`).
Then edit **config.js** and change `LEFT_PICTURE` and `RIGHT_PICTURE` to those file names.

## Later changes to Code.gs

If `Code.gs` ever changes: paste the new version into Apps Script and Save, then
**Deploy › Manage deployments** › ✏️ pencil › Version: **New version** › **Deploy**.
The Web app URL stays the same, so `config.js` doesn't change.

## Good to know

- Every record is a row in the Sheet, so you can read, filter or download it any time. Please don't edit the ID columns.
- The Activity Log (in the app, and the "Activity Log" tab) shows who did what and when.
- Forgotten password: anyone signed in can set a new one on the **People** page.
- Times are in IST.
