/* Package Code.gs for Cloudflare, unchanged.

     node build.cjs       (run by `npm run dev` and `npm run deploy`)

   Code.gs is written for Google Apps Script: one big script whose functions
   all see each other. Cloudflare runs JavaScript modules and does not allow
   code to be built from text while it runs, so the script is wrapped, as it
   is, in one function that returns what the server needs. The Google
   services it calls are handed in as stand-ins (see src/google.js), and its
   records go to the Durable Object's database (src/sqlstore.js) instead of
   hidden sheets.

   The output, src/app.gen.js, is made fresh every time and never edited:
   Code.gs stays the one copy of the app's rules, for Google and Cloudflare
   alike. */
const fs = require('fs'), path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');
const build = (src.match(/var SERVER_BUILD = '([^']+)'/) || [])[1] || '?';

// The wrapping itself is in src/appgen.js (b500), shared with Solo training (solo.js).
const { genApp } = require('./src/appgen.js');
const out = genApp(src, build);
fs.mkdirSync(path.join(__dirname, 'src'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'src', 'app.gen.js'), out);
console.log('Built src/app.gen.js from Code.gs ' + build);
