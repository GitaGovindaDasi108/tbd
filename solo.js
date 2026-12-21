/* Solo training (b500, Gita, 20 Dec: "in the training space - have two settings: Solo, Group. This way if someone
   is training solo they can do whatever they want with data without affecting others.")

   Group is the shared training copy on the practice server, as before. Solo is the person's own copy, kept on
   this phone only: the app's own server code (server/src/core.js and Code.gs, the very files Cloudflare runs) runs
   here in the page on SQLite (vendor/sql-wasm.js), so a Solo save writes nothing to Cloudflare, and nobody else
   ever sees it. The copy is taken once from the shared training copy, with people's details hidden
   (server/src/solohide.js), and kept in this browser (IndexedDB) until "Start my Solo copy over".

   Loaded only when Solo is switched on; index.html's post() hands its requests here (SOLO.ask). */
(function () {
  const BASE = new URL('./', location.href);
  const IDB = 'tbs-solo', STORE = 'copies';
  let eng = null, starting = null;

  function idb() {
    return new Promise((ok, bad) => {
      const r = indexedDB.open(IDB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
    });
  }
  async function idbDo(mode, fn) {
    const db = await idb();
    return new Promise((ok, bad) => {
      const tx = db.transaction(STORE, mode), st = tx.objectStore(STORE), req = fn(st);
      tx.oncomplete = () => { ok(req && req.result); db.close(); };
      tx.onerror = () => { bad(tx.error); db.close(); };
    });
  }
  const idbGet = k => idbDo('readonly', st => st.get(k));
  const idbPut = (k, v) => idbDo('readwrite', st => st.put(v, k));
  const idbDel = k => idbDo('readwrite', st => st.delete(k));

  function script(src) {
    return new Promise((ok, bad) => {
      if (window.initSqlJs) return ok();
      const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('Could not load ' + src));
      document.head.appendChild(s);
    });
  }
  const text = async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error('Could not load ' + u); return r.text(); };
  const blobUrl = t => URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));

  /* The server's own modules, as served with this page, so the rules are always this page's build. */
  async function loadServer(v) {
    const q = '?v=' + encodeURIComponent(v);
    const at = f => new URL('server/src/' + f + q, BASE).href;
    const [code, core, gen] = await Promise.all([text(new URL('Code.gs' + q, BASE).href), text(at('core.js')), import(at('appgen.js'))]);
    const build = (code.match(/var SERVER_BUILD = '([^']+)'/) || [])[1] || '?';
    const appUrl = blobUrl(gen.genApp(code, build));
    const coreText = core.replace(/from '\.\/app\.gen\.js'/, "from '" + appUrl + "'")
      .replace(/from '\.\/([\w-]+\.js)'/g, (m, f) => "from '" + at(f) + "'");
    return import(blobUrl(coreText));
  }

  /* Only the exchange-rate lookups reach the web from a Solo copy: no phone messages, no emails, no live app. */
  const WEB_OK = /^https:\/\/(api\.frankfurter\.app|open\.er-api\.com|cdn\.jsdelivr\.net\/npm\/@fawazahmed0|[\w-]+\.currency-api\.pages\.dev|latest\.currency-api\.pages\.dev)\//;
  const fetchImpl = (url, init) => WEB_OK.test(String(url)) && !(init && init.method && init.method !== 'GET')
    ? fetch(url, init) : Promise.reject(new Error('Solo training stays on this phone.'));

  async function start(o) {
    await script(new URL('vendor/sql-wasm.js', BASE).href);
    const SQL = await window.initSqlJs({ locateFile: f => new URL('vendor/' + f, BASE).href });
    const key = 'solo:' + o.who.email;
    const kept = await idbGet(key);
    const db = kept && kept.bytes ? new SQL.Database(new Uint8Array(kept.bytes)) : new SQL.Database();
    let changed = 0;
    const exec = (sql, ...p) => {
      const st = db.prepare(sql);
      try {
        st.bind(p.map(x => x === undefined ? null : (typeof x === 'boolean' ? Number(x) : x)));
        const out = []; while (st.step()) out.push(st.getAsObject());
        if (!/^\s*select/i.test(sql)) changed += db.getRowsModified();
        return out;
      } finally { st.free(); }
    };
    const mod = await loadServer(o.build);
    const srv = mod.makeServer({ exec, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', fetchImpl,
      googleClientId: '', adminEmails: '', practice: true, liveUrl: '', liveSecret: '' });
    let info = kept && kept.info || null;
    if (!kept) {
      const copy = await o.fetchCopy();
      srv.soloSeed(copy, o.who.email, o.who.s);
      info = { copiedAt: Date.now(), hidden: !!copy.hidden };
      changed = 1;
    }
    const e = { db, srv, key, info, sessions: new Set(), get changed() { return changed; }, reset() { changed = 0; } };
    if (changed) await save(e);
    return e;
  }
  async function save(e) {
    e.reset();
    await idbPut(e.key, { bytes: e.db.export().buffer, info: e.info, savedAt: Date.now() });
  }

  window.SOLO = {
    /* o: { who: {email, s}, build, fetchCopy() } */
    async ask(payload, o) {
      if (!eng || eng.key !== 'solo:' + o.who.email) { starting = starting || start(o); try { eng = await starting; } finally { starting = null; } }
      // This phone's sign-in, the first time it is seen (a new sign-in brings a new one).
      if (o.who.s && !eng.sessions.has(o.who.s)) { eng.srv.soloSession(o.who.email, o.who.s); eng.sessions.add(o.who.s); }
      await eng.srv.warm();
      const out = await eng.srv.request({ postData: { contents: JSON.stringify(payload) } });
      if (eng.changed) await save(eng);
      const e = eng; e.srv.fetchWanted().then(() => { if (e.changed) return save(e); }).catch(() => {});
      return out;
    },
    /* b526: the setup an App Developer pushed from Training Group, into this copy. */
    async apply(setup, o) {
      if (!eng || eng.key !== 'solo:' + o.who.email) { starting = starting || start(o); try { eng = await starting; } finally { starting = null; } }
      eng.srv.soloApply(setup); eng.info = Object.assign({}, eng.info, { setupAt: setup.at });
      await save(eng);
    },
    info() { return eng ? eng.info : null; },
    async has(email) { try { return !!(await idbGet('solo:' + email)); } catch (e) { return false; } },
    async keptInfo(email) { try { const k = await idbGet('solo:' + email); return k ? k.info : null; } catch (e) { return null; } },
    async forget(email) { if (eng && eng.key === 'solo:' + email) { try { eng.db.close(); } catch (e) {} eng = null; } await idbDel('solo:' + email); }
  };
})();
