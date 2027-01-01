/* Run every regression script, plus a syntax check on both source files.
 *
 *   node test/run-all.js
 *
 * Exits non-zero if anything fails, so it can gate a commit. */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const here = __dirname;
const root = fs.existsSync(path.join(here, '..', 'index.html'))
  ? path.join(here, '..') : here;

const SCRIPTS = ['simtest.js', 'farsend683.js', 'inregion687.js', 'rasikanow684.js', 'editrule676.js', 'b633.js', 'whmove480.js', 'dates603.js', 'bundle.js', 'chg2.js', 'verify.js',
                 'stale.js', 'createtest.js', 'dutchtest.js', 'reptest.js',
                 'payusd.js', 'curtest.js', 'nodefault.js', 'fresh.js', 'hq.js', 'hqfrozen.js', 'truthusd.js', 'truthclient.js', 'hqsheet.js', 'seasondel.js', 'seasondelclient.js', 'labelsbuiltin.js', 'auth.js', 'people.js', 'bridge.js', 'cutover.js', 'transitwhere.js', 'paycur.js', 'seam.js', 'gbpsheet.js', 'countflag.js', 'eventprice.js', 'sharing.js', 'closedorder.js', 'closednotes.js', 'pendingclosed.js', 'delivered339.js', 'carriers345.js', 'undoredo347.js', 'undofin347.js', 'merge350.js', 'allsales354.js', 'qr355.js', 'recon359.js', 'inventory360.js', 'practice.js', 'expenses.js', 'bookcost.js', 'shipedit643.js', 'buildtag.js', 'writes364.js', 'undo361.js', 'undopeople361.js', 'sheets368.js', 'extradon371.js', 'pendtype372.js', 'bookcostinr380.js', 'giftbundle375.js', 'notify382.js', 'mailer385.js', 'season386.js', 'unhide389.js', 'hqname394.js', 'whmovereg398.js', 'hqwords399.js', 'booktitles412.js', 'stockmarks413.js', 'discount416.js', 'regionmove426.js', 'sellerown427.js', 'cascade429.js', 'push430.js', 'stockpeople433.js', 'support455.js', 'support460.js', 'transfer463.js', 'b464.js', 'b465.js', 'b466.js', 'b467.js', 'b468.js', 'b470.js', 'practiceonly472.js', 'b472.js', 'posheet462.js', 'howpaid484.js', 'lowstock459.js', 'boxstd474.js', 'permnew475.js', 'appup483.js', 'howpaid485.js', 'reopen485.js', 'regseller486.js', 'globalseller712.js', 'makereal489.js', 'names490.js', 'notarrived494.js', 'notarrivedcost494.js', 'bnote492.js', 'reopen499.js', 'reopenfix502.js', 'solo500.js', 'b505.js', 'ctpair508.js', 'b519.js', 'solopush526.js', 'pplroles567.js', 'reconextra569.js', 'negstock595.js', 'shipcorrect569.js', 'nevermore569.js', 'combo568.js', 'who570.js', 'actlog573.js', 'pocity574.js', 'deliverpay576.js', 'deliverwho576.js', 'pofeed577.js', 'livefeed606.js', 'multidisc613.js', 'cashperson619.js', 'withrasika620.js', 'reconkeep665.js', 'actas658.js', 'addpeople677.js', 'preset682.js', 'actall692.js', 'expfrom722.js', 'backup736.js', 'eventpre742.js'];

let bad = 0;

/* Both files must parse before anything else is worth running. Code.gs is not a
 * module, so it is checked as a script. */
for (const f of ['index.html', 'Code.gs']) {
  const src = path.join(root, f);
  if (!fs.existsSync(src)) { console.log(`MISSING  ${f}`); bad++; continue; }
  const tmp = path.join(require('os').tmpdir(), 'tbs-check-' + f + '.js');
  let text = fs.readFileSync(src, 'utf8');
  if (f === 'index.html') {
    const blocks = text.match(/<script>([\s\S]*?)<\/script>/g) || [];
    text = blocks.map(b => b.replace(/<\/?script>/g, '')).join('\n;\n');
  }
  fs.writeFileSync(tmp, text);
  try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
        console.log(`OK       ${f} parses`); }
  catch (e) { console.log(`SYNTAX   ${f}\n${e.stderr}`); bad++; }
}

for (const s of SCRIPTS) {
  const file = path.join(here, s);
  if (!fs.existsSync(file)) { console.log(`MISSING  ${s}`); bad++; continue; }
  let out = '';
  try { out = execFileSync(process.execPath, [file], { encoding: 'utf8', stdio: 'pipe' }); }
  catch (e) { console.log(`ERROR    ${s}\n${(e.stdout || '') + (e.stderr || '')}`); bad++; continue; }
  const lines = out.split('\n');
  const fails = lines.filter(l => /\bFAIL\b|: false/.test(l));
  const passes = lines.filter(l => /\bPASS\b|: true/.test(l)).length;
  if (fails.length) { console.log(`FAIL     ${s} — ${fails.length} of ${passes + fails.length}`);
                      fails.forEach(l => console.log('           ' + l.trim())); bad++; }
  else console.log(`OK       ${s}${passes ? ` — ${passes} checks` : ' (prints output; read it)'}`);
}

/* The same code with its records in sheets and in memory must behave
 * identically over every recorded session — the storage layer's contract. */
{
  let out = '';
  try { out = execFileSync(process.execPath, [path.join(here, 'golden.js'), '--base=WORKTREE', '--store=memory'],
                           { encoding: 'utf8', stdio: 'pipe' });
        const n = (out.match(/^PASS/gm) || []).length;
        console.log(`OK       golden.js sheets = memory — ${n} recorded sessions`); }
  catch (e) { console.log(`FAIL     golden.js sheets vs memory\n${(e.stdout || '') + (e.stderr || '')}`); bad++; }
}
/* ...and in SQLite, the Cloudflare server's database, trusting only what is in
 * the database (its memory emptied before every request). */
{
  let out = '';
  try { out = execFileSync(process.execPath, [path.join(here, 'golden.js'), '--base=WORKTREE', '--store=sqlite'],
                           { encoding: 'utf8', stdio: 'pipe',
                             env: Object.assign({}, process.env, { TBS_SQL_COLD: '1', NODE_NO_WARNINGS: '1' }) });
        const n = (out.match(/^PASS/gm) || []).length;
        console.log(`OK       golden.js sheets = SQLite — ${n} recorded sessions`); }
  catch (e) { console.log(`FAIL     golden.js sheets vs SQLite\n${(e.stdout || '') + (e.stderr || '')}`); bad++; }
}

/* The whole Cloudflare server (server/src/core.js) against Google, request by
 * request, over every recorded session (the spreadsheet work left to Google). */
{
  let out = '';
  try { out = execFileSync(process.execPath, [path.join(here, 'workergolden.js')],
                           { encoding: 'utf8', stdio: 'pipe', env: Object.assign({}, process.env, { NODE_NO_WARNINGS: '1' }) });
        const n = (out.match(/^PASS/gm) || []).length;
        console.log(`OK       workergolden.js Google = Cloudflare — ${n} recorded sessions`); }
  catch (e) { console.log(`FAIL     workergolden.js Google vs Cloudflare\n${(e.stdout || '') + (e.stderr || '')}`); bad++; }
}

console.log(bad ? `\n${bad} problem(s).` : '\nAll clear.');
process.exit(bad ? 1 : 0);
