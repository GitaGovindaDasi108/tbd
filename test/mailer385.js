/* b385 (Gita): the notification emails come from a separate account, through
   mailer/Mailer.gs. Runs it with stand-ins for Google's services. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'mailer', 'Mailer.gs'), 'utf8');
const t = [];
function run(props, quota, reply) {
  const sent = [], asked = [], triggers = [];
  const ctx = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null }) },
    MailApp: { getRemainingDailyQuota: () => quota, sendEmail: m => sent.push(m) },
    UrlFetchApp: { fetch: (url, o) => { asked.push({ url, body: JSON.parse(o.payload) }); return { getContentText: () => JSON.stringify(reply) }; } },
    ScriptApp: { getProjectTriggers: () => triggers, deleteTrigger: x => triggers.splice(triggers.indexOf(x), 1),
      newTrigger: h => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => triggers.push({ getHandlerFunction: () => h }) }) }) }) },
    console
  };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  return { ctx, sent, asked, triggers };
}
const P = { CF_URL: 'https://x.example/', CF_SECRET: 'sh' };
let r = run(P, 100, { ok: true, result: [{ to: 'a@example.com', subject: 'S', body: 'B' }] });
r.ctx.sendQueuedEmails();
t.push(['takes the waiting emails with the secret', r.asked.length === 1 && r.asked[0].body.action === 'mailTake' && r.asked[0].body.secret === 'sh' && r.asked[0].body.max === 40]);
t.push(['sends them from this account', r.sent.length === 1 && r.sent[0].to === 'a@example.com' && r.sent[0].name === 'Transcendental Book Sales']);
r = run(P, 0, { ok: true, result: [] }); r.ctx.sendQueuedEmails();
t.push(['asks for nothing once the day\'s allowance is used', r.asked.length === 0]);
r = run({}, 100, { ok: true, result: [] });
t.push(['says what is missing without the settings', (() => { try { r.ctx.sendQueuedEmails(); return false; } catch (e) { return /CF_URL/.test(e.message); } })()]);
r = run(P, 100, { ok: true, result: [] }); r.ctx.setUp(); r.ctx.setUp();
t.push(['setUp makes one every-minute timer, however often it is run', r.triggers.length === 1]);
const code = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');
t.push(['the main script sends only when SEND_EMAILS is yes', /if \(String\(propGet_\('SEND_EMAILS'\) \|\| ''\) === 'yes'\) \{ try \{ cfMail_\(cfg\)/.test(code)]);
let fails = 0;
t.forEach(([n, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });
console.log(fails ? fails + ' FAILED' : 'mailer385: all ' + t.length + ' passed');
process.exit(fails ? 1 : 0);
