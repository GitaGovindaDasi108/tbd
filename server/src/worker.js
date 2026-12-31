/* Transcendental Book Sales on Cloudflare (Phase 2).

   Every request goes to ONE Durable Object, "main". It holds the records in
   its own SQLite database and answers requests one at a time, so two phones
   saving at once can never tread on each other — the job Google's script lock
   did, without the queue. The app talks to it exactly as it talked to Apps
   Script: a POST whose body is the request, a JSON reply. */
import { DurableObject } from 'cloudflare:workers';
import { makeServer } from './core.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};
const HOUR = 3600 * 1000;
const REWIND_HEADER = 'X-Tbs-Rewind';
// Open sockets allowed at once. The tour has a few dozen phones; this is only a
// ceiling against something opening thousands (the oldest are closed first).
const MAX_SOCKETS = 400;

/* The key from the Authorization header, put into a readOnly request as "key". */
function withKey(e, key) {
  if (e.parameter) return e.parameter.action === 'readOnly' ? { parameter: Object.assign({}, e.parameter, { key }) } : e;
  let p;
  try { p = JSON.parse(e.postData.contents || '{}'); } catch (err) { return e; }
  if (!p || p.action !== 'readOnly') return e;
  return { postData: { contents: JSON.stringify(Object.assign(p, { key })) } };
}

export class TbsServer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Keep-alives answered by Cloudflare, without waking this object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.srv = makeServer({
      exec: (sql, ...params) => ctx.storage.sql.exec(sql, ...params).toArray(),
      timeZone: env.TIME_ZONE || 'UTC',
      fetchImpl: (url, init) => fetch(url, init),
      googleClientId: env.GOOGLE_CLIENT_ID || '',
      adminEmails: env.ADMIN_EMAILS || '',
      googleCertsUrl: env.GOOGLE_CERTS_URL || '',    // never set in production
      // Google's side, which still builds the spreadsheets (see core.js, the bridge).
      // Never on the practice server: practice must not touch the real spreadsheets.
      reportUrl: env.PRACTICE ? '' : (env.REPORT_URL || ''),
      reportSecret: env.PRACTICE ? '' : (env.REPORT_SECRET || ''),
      // The practice server (b231): a copy of the live records to try things on.
      practice: !!env.PRACTICE, liveUrl: env.LIVE_URL || '', liveSecret: env.LIVE_SECRET || '',
      // On the live server: the phrase that lets the practice server read a copy.
      practiceSecret: env.PRACTICE ? '' : (env.PRACTICE_SECRET || ''),
      // The read-only key (b253): lets Claude read the records, nothing more.
      readKey: env.READ_KEY || '',
      // Cloudflare's image reader (b360), for UPI statement screenshots: free daily allowance.
      /* Cloudflare's own 30-day rewind (b736): this object's whole database, in place. It happens at the next start,
         so the Worker below restarts it (rewindRestart) and then hands it what must outlive the rewind (rewindFinish). */
      pitr: ctx.storage.getCurrentBookmark ? { mark: () => ctx.storage.getCurrentBookmark(),
        at: t => ctx.storage.getBookmarkForTime(t), restore: b => ctx.storage.onNextSessionRestoreBookmark(b) } : null,
      aiRun: env.AI ? (model, input) => env.AI.run(model, input) : null
    });
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') === 'websocket') return this.openLive();
    let e;
    if (request.method === 'POST') e = { postData: { contents: await request.text() } };
    else e = { parameter: Object.fromEntries(new URL(request.url).searchParams) };
    // The read-only key may come as "Authorization: Bearer <key>" instead (b253).
    const bearer = /^Bearer\s+(.+)$/i.exec(request.headers.get('Authorization') || '');
    if (bearer) e = withKey(e, bearer[1].trim());

    await this.srv.warm();                       // rates in hand before the rules ask
    const text = await this.srv.request(e);      // sign-in check, then the whole request
    const back = this.srv.rewindTake();          // b736: about to go back in time; the Worker takes it from here
    if (back) return new Response(text, { headers: { [REWIND_HEADER]: encodeURIComponent(JSON.stringify(back)) } });
    // Anything the rules wanted from the web and did not have: fetched now, for next time.
    this.ctx.waitUntil(this.srv.fetchWanted());
    this.tellPhones();                            // a save: every open app hears at once
    // The hourly housekeeping, set going on the first request.
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + HOUR);
    return new Response(text, { headers: Object.assign({ 'Content-Type': 'application/json' }, CORS) });
  }

  // b736: called by the Worker below only (never from the web).
  rewindRestart() { this.ctx.abort('Going back in time'); }
  rewindFinish(d) { const r = this.srv.rewindFinish(d); this.tellPhones(); return r; }

  async alarm() {
    await this.srv.warm();
    try { await this.srv.refreshFx(); } catch (e) {}   // today's rates, for the fallback (b267)
    this.srv.housekeeping();
    await this.srv.fetchWanted();                // e.g. historical rates for a closed region
    this.srv.housekeeping();                     // ...used straight away
    this.tellPhones();
    await this.ctx.storage.setAlarm(Date.now() + HOUR);
  }

  /* A phone opens its live line: it is told the revision straight away, so a
     phone that was asleep catches up the moment it wakes. */
  openLive() {
    const open = this.ctx.getWebSockets();
    for (let i = 0; i <= open.length - MAX_SOCKETS; i++) { try { open[i].close(1013, 'Too many'); } catch (e) {} }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    try { pair[1].send(JSON.stringify({ rev: this.srv.rev() })); } catch (e) {}
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  /* Send the revision to every open app, but only when it has changed. */
  tellPhones() {
    let rev;
    try { rev = this.srv.rev(); } catch (e) { return; }
    if (rev === this.lastTold) return;
    this.lastTold = rev;
    const msg = JSON.stringify({ rev });
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(msg); } catch (e) {} }
  }
  // A phone asking outright (it does so when it wakes): the current number.
  webSocketMessage(ws, msg) {
    if (msg === 'rev') { try { ws.send(JSON.stringify({ rev: this.srv.rev() })); } catch (e) {} }
  }
  webSocketClose(ws) { try { ws.close(); } catch (e) {} }
  webSocketError() {}
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/favicon.ico') return new Response(null, { status: 204 });
    const main = () => env.TBS.get(env.TBS.idFromName('main'));
    const res = await main().fetch(request);
    const back = res.headers.get(REWIND_HEADER);
    return back ? goBack(main, await res.text(), JSON.parse(decodeURIComponent(back))) : res;
  }
};

/* b736: restart the object, which comes up in the past, then tell it what it cannot know (the revision to pass,
   who did it, how to undo it). A fresh handle each time: the old one dies with the restart. */
async function goBack(main, text, d) {
  const json = t => new Response(t, { headers: Object.assign({ 'Content-Type': 'application/json' }, CORS) });
  try { await main().rewindRestart(); } catch (err) {}        // the restart itself ends this call
  let why = '';
  for (let i = 0; i < 6; i++) {
    try { await main().rewindFinish(d); return json(text); }
    catch (err) { why = String(err && err.message || err); await new Promise(r => setTimeout(r, 300 * (i + 1))); }
  }
  return json(JSON.stringify({ ok: false, error: 'The app restarted but could not finish going back in time: ' + why }));
}
