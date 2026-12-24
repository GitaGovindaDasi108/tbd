/* The data store on SQLite — Phase 2 of moving off Google Sheets.

   Code.gs keeps every record behind two small objects, STORE_ (tables of rows)
   and KV_ (settings and short-lived memory); see DATA STORE in Code.gs. This
   file supplies both on a SQLite database, synchronously, which is what a
   Cloudflare Durable Object's own database offers (ctx.storage.sql). So the
   app's rules run unchanged: the same Code.gs, with its records here instead
   of in hidden sheets.

   `exec(sql, ...params)` runs one statement and returns its rows as objects.
   On Cloudflare that is ctx.storage.sql.exec(...).toArray(); in the tests it
   is Node's own SQLite (see test/mini.js, TBS_STORE=sqlite).

   Tables keep the same shape as the sheets did — column names, then rows of
   values in order — because the rules count on that (row positions, column
   order, values as they were written). Each row is stored as JSON; dates are
   kept as dates. Everything is also held in memory once read: the Durable
   Object is the only thing that writes, so what it holds is always current.

   (A module with no imports: the Worker bundles it, and the Node tests load it
   with require.) */

export function makeSqlStore(exec) {
  exec('CREATE TABLE IF NOT EXISTS tbl (name TEXT PRIMARY KEY, cols TEXT NOT NULL)');
  exec('CREATE TABLE IF NOT EXISTS row (t TEXT NOT NULL, seq INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY (t, seq))');
  exec('CREATE TABLE IF NOT EXISTS prop (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  exec('CREATE TABLE IF NOT EXISTS temp (k TEXT PRIMARY KEY, v TEXT NOT NULL, exp INTEGER NOT NULL)');

  /* ---- Values as the sheets gave them back ----
     A date stays a date; nothing is ever null or undefined (a sheet cell is
     '' when empty); numbers and true/false are kept as they are. */
  function enc(v) {
    if (v instanceof Date) return { $d: isNaN(v) ? null : v.toISOString() };
    if (v === null || v === undefined) return '';
    if (typeof v === 'number' && !isFinite(v)) return '';
    return v;
  }
  function dec(v) {
    if (v && typeof v === 'object' && '$d' in v) return v.$d === null ? new Date(NaN) : new Date(v.$d);
    return v;
  }
  const encRow = r => JSON.stringify(r.map(enc));
  const decRow = s => JSON.parse(s).map(dec);
  const pad = (row, n) => { const r = row.slice(); while (r.length < n) r.push(''); return r; };

  /* ---- Tables, held in memory once read ---- */
  const cache = {};          // name -> { cols, seqs: [...], rows: [[...]] }
  function load(t) {
    if (cache[t]) return cache[t];
    const meta = exec('SELECT cols FROM tbl WHERE name = ?', t)[0];
    if (!meta) return null;
    const rs = exec('SELECT seq, v FROM row WHERE t = ? ORDER BY seq', t);
    return (cache[t] = { cols: JSON.parse(meta.cols), seqs: rs.map(r => Number(r.seq)), rows: rs.map(r => decRow(r.v)) });
  }
  const copy = row => row.map(v => (v instanceof Date ? new Date(v.getTime()) : v));
  /* ---- A change that is refused leaves nothing behind (b569) ----
     mark() starts keeping each table and setting as it was before its first write; rewind() puts them back, touching only
     the rows that differ and reading none; settle() forgets them. before(t) is a table as it was, or null if untouched. */
  let kept = null;
  function touch(t) {
    if (!kept || t in kept.tables) return;
    const tb = load(t);
    kept.tables[t] = tb ? { cols: tb.cols.slice(), seqs: tb.seqs.slice(), rows: tb.rows.slice() } : { none: true, cols: [], seqs: [], rows: [] };
  }
  function touchProp(k) {
    if (!kept || k in kept.props) return;
    const r = exec('SELECT v FROM prop WHERE k = ?', k)[0]; kept.props[k] = r ? r.v : null;
  }
  function rewind() {
    const was = kept; kept = null;
    if (!was) return;
    Object.keys(was.tables).forEach(t => {
      const o = was.tables[t], n = load(t);
      if (!n) return;
      if (o.none) { exec('DELETE FROM row WHERE t = ?', t); exec('DELETE FROM tbl WHERE name = ?', t); delete cache[t]; return; }
      const at = new Map(n.seqs.map((s, i) => [s, n.rows[i]]));
      o.seqs.forEach((s, i) => {
        const v = encRow(o.rows[i]);
        if (!at.has(s)) exec('INSERT INTO row (t, seq, v) VALUES (?, ?, ?)', t, s, v);
        else if (at.get(s) !== o.rows[i] && encRow(at.get(s)) !== v) exec('UPDATE row SET v = ? WHERE t = ? AND seq = ?', v, t, s);
        at.delete(s);
      });
      at.forEach((r, s) => exec('DELETE FROM row WHERE t = ? AND seq = ?', t, s));
      if (n.cols.length !== o.cols.length) exec('UPDATE tbl SET cols = ? WHERE name = ?', JSON.stringify(o.cols), t);
      cache[t] = o;
    });
    Object.keys(was.props).forEach(k => { if (was.props[k] === null) exec('DELETE FROM prop WHERE k = ?', k); else kv.setProp(k, was.props[k]); });
  }
  function nextSeq(tb) { return tb.seqs.length ? tb.seqs[tb.seqs.length - 1] + 1 : 1; }

  const store = {
    mark: () => { kept = { tables: {}, props: {} }; }, settle: () => { kept = null; }, rewind,
    before: t => (kept && kept.tables[t]) || null,
    // b517: asking whether a table exists reads its one line in tbl, not the whole table (each server wake-up asked about _meta).
    has: t => !!(cache[t] || exec('SELECT 1 AS x FROM tbl WHERE name = ?', t).length),
    read: t => { const tb = load(t); return { cols: tb.cols.slice(), rows: tb.rows.map(copy) }; },
    create: (t, cols) => {
      touch(t);
      exec('INSERT OR REPLACE INTO tbl (name, cols) VALUES (?, ?)', t, JSON.stringify(cols));
      exec('DELETE FROM row WHERE t = ?', t);
      cache[t] = { cols: cols.slice(), seqs: [], rows: [] };
    },
    addCols: (t, cols) => {
      touch(t);
      const tb = load(t);
      tb.cols = tb.cols.concat(cols);
      exec('UPDATE tbl SET cols = ? WHERE name = ?', JSON.stringify(tb.cols), t);
      // Rows are padded as they are read and written; nothing to rewrite here.
      tb.rows = tb.rows.map(r => pad(r, tb.cols.length));
    },
    append: (t, arrays) => {
      touch(t);
      const tb = load(t);
      arrays.forEach(a => {
        const v = encRow(pad(a, tb.cols.length)), s = nextSeq(tb);
        exec('INSERT INTO row (t, seq, v) VALUES (?, ?, ?)', t, s, v);
        tb.seqs.push(s); tb.rows.push(decRow(v));      // held exactly as stored
      });
    },
    // edits: [{ i: row index, cells: { colIndex: value } }]
    setCells: (t, edits) => {
      touch(t);
      const tb = load(t);
      edits.forEach(e => {
        const r = pad(tb.rows[e.i], tb.cols.length);
        Object.keys(e.cells).forEach(c => { r[Number(c)] = e.cells[c]; });
        const v = encRow(r);
        tb.rows[e.i] = decRow(v);
        exec('UPDATE row SET v = ? WHERE t = ? AND seq = ?', v, t, tb.seqs[e.i]);
      });
    },
    removeRows: (t, indexes) => {
      touch(t);
      const tb = load(t);
      indexes.slice().sort((a, b) => b - a).forEach(i => {
        exec('DELETE FROM row WHERE t = ? AND seq = ?', t, tb.seqs[i]);
        tb.seqs.splice(i, 1); tb.rows.splice(i, 1);
      });
    },
    /* The table made to hold exactly these rows. Only what differs is written
       (b364): rows the same at the start and the end are left alone, rows in
       between are changed in place, and only extra rows are added or removed.
       Before, every row was deleted and written again, and each of those
       counts against Cloudflare's free 100,000 rows written a day: one ↶ of a
       sale rewrote all 1,300 sales (about 5,000 writes). */
    rewrite: (t, cols, arrays) => { touch(t); writeTable(t, cols, arrays.map(a => encRow(pad(a, cols.length)))); },
    // Everything written row by row is cheap here, so callers need never rewrite whole tables to save time.
    rowWise: true
  };
  function writeTable(t, cols, vals) {
    const meta = exec('SELECT cols FROM tbl WHERE name = ?', t)[0];
    const cj = JSON.stringify(cols);
    if (!meta) exec('INSERT INTO tbl (name, cols) VALUES (?, ?)', t, cj);
    else if (meta.cols !== cj) exec('UPDATE tbl SET cols = ? WHERE name = ?', cj, t);
    const old = meta ? exec('SELECT seq, v FROM row WHERE t = ? ORDER BY seq', t) : [];
    const oseq = old.map(r => Number(r.seq)), ov = old.map(r => String(r.v));
    let pre = 0;
    while (pre < ov.length && pre < vals.length && ov[pre] === vals[pre]) pre++;
    let suf = 0;
    while (suf < ov.length - pre && suf < vals.length - pre && ov[ov.length - 1 - suf] === vals[vals.length - 1 - suf]) suf++;
    let a = ov.length - pre - suf, b = vals.length - pre - suf;
    /* More new rows than old ones in the middle, and no room in the numbering
       before the rows kept at the end: those end rows are rewritten too. */
    if (b > a && suf && (oseq[ov.length - suf] - (a ? oseq[pre + a - 1] : (pre ? oseq[pre - 1] : 0)) - 1) < b - a) { a += suf; b += suf; suf = 0; }
    const seqs = oseq.slice(0, pre);
    const both = Math.min(a, b);
    for (let i = 0; i < both; i++) {
      const s = oseq[pre + i];
      if (ov[pre + i] !== vals[pre + i]) exec('UPDATE row SET v = ? WHERE t = ? AND seq = ?', vals[pre + i], t, s);
      seqs.push(s);
    }
    for (let i = both; i < a; i++) exec('DELETE FROM row WHERE t = ? AND seq = ?', t, oseq[pre + i]);
    let next = (seqs.length ? seqs[seqs.length - 1] : (pre ? oseq[pre - 1] : 0)) + 1;
    if (!suf) next = Math.max(next, (oseq.length ? oseq[oseq.length - 1] : 0) + 1);
    for (let i = both; i < b; i++) { exec('INSERT INTO row (t, seq, v) VALUES (?, ?, ?)', t, next, vals[pre + i]); seqs.push(next++); }
    oseq.slice(ov.length - suf).forEach(s => seqs.push(s));
    cache[t] = { cols: cols.slice(), seqs, rows: vals.map(decRow) };
  }

  /* ---- Settings (script properties) and short-lived memory (the cache) ---- */
  const now = () => Date.now();
  /* The app's copies of the whole state (keys "tbs_state…", see cachePut_ in
     Code.gs) are kept in memory only, never in the database (b364). They
     are rebuilt on the next read if the server is restarted, and before every
     save made a new revision, each copy was written again as about five rows
     (and deleted again later): over a hundred counted writes per sale. */
  const MEM_RE = /^tbs_state/, MEM_MAX = 24 * 1024 * 1024;
  const mem = new Map();
  let memSize = 0;
  function memDel(k) { const e = mem.get(k); if (e) { memSize -= e.v.length; mem.delete(k); } }
  function memPut(k, v, exp) {
    memDel(k);
    mem.set(k, { v, exp }); memSize += v.length;
    const t = now();
    for (const [key, e] of mem) { if (memSize <= MEM_MAX && e.exp > t) break; memDel(key); }   // oldest first
  }
  const kv = {
    getProp: k => { const r = exec('SELECT v FROM prop WHERE k = ?', k)[0]; return r ? r.v : null; },
    // Written only when it changes: reading is cheap, every write counts (b364).
    setProp: (k, v) => { if (kv.getProp(k) === String(v)) return; touchProp(k); exec('INSERT OR REPLACE INTO prop (k, v) VALUES (?, ?)', k, String(v)); },
    delProp: k => { touchProp(k); exec('DELETE FROM prop WHERE k = ?', k); },
    allProps: () => { const o = {}; exec('SELECT k, v FROM prop').forEach(r => { o[r.k] = r.v; }); return o; },
    getTemp: k => {
      if (MEM_RE.test(k)) { const e = mem.get(k); return e && e.exp > now() ? e.v : null; }
      const r = exec('SELECT v, exp FROM temp WHERE k = ?', k)[0]; return r && Number(r.exp) > now() ? r.v : null;
    },
    // Apps Script's cache keeps things at most six hours, and 10 minutes when not told.
    putTemp: (k, v, secs) => {
      if (MEM_RE.test(k)) return memPut(k, String(v), now() + 1000 * Math.min(Number(secs) || 600, 21600));
      exec('INSERT OR REPLACE INTO temp (k, v, exp) VALUES (?, ?, ?)', k, String(v), now() + 1000 * Math.min(Number(secs) || 600, 21600));
    },
    delTemp: k => { if (MEM_RE.test(k)) return memDel(k); exec('DELETE FROM temp WHERE k = ?', k); },
    getTempAll: keys => { const o = {}; keys.forEach(k => { const v = kv.getTemp(k); if (v !== null) o[k] = v; }); return o; },
    putTempAll: (obj, secs) => { Object.keys(obj).forEach(k => kv.putTemp(k, obj[k], secs)); },
    delTempAll: keys => { keys.forEach(k => kv.delTemp(k)); },
    // Housekeeping: forget what has run out.
    sweepTemp: () => { exec('DELETE FROM temp WHERE exp <= ?', now()); }
  };

  /* Every table as { head, rows: [{col: value}] } — the shape test/golden.js compares. */
  function dump(norm) {
    const out = {};
    exec('SELECT name FROM tbl ORDER BY name').forEach(({ name }) => {
      const tb = load(name);
      out[name] = { head: tb.cols.map(String), rows: tb.rows.map(r => {
        const o = {};
        tb.cols.forEach((h, i) => { if (h !== '') o[h] = norm(r[i]); });
        return o;
      }) };
    });
    return out;
  }
  /* Forget what is held in memory (the tests use it to prove the database alone is enough). */
  function forget() { Object.keys(cache).forEach(k => delete cache[k]); }

  /* Every table, as stored (dates as {"$d": "…"}), for Google to build the
     spreadsheets from (see reportExport in core.js). */
  function exportAll() {
    const out = {};
    exec('SELECT name FROM tbl ORDER BY name').forEach(({ name }) => {
      const tb = load(name);
      out[name] = { cols: tb.cols.slice(), rows: tb.rows.map(r => JSON.parse(encRow(r))) };
    });
    return out;
  }

  /* Phase 3: every table and setting replaced by a copy from Google (tables
     as exportAll gives them; settings as plain text). Sign-ins, and what the
     server has fetched from the web, are kept; everything else is replaced. */
  function importAll(tables, props) {
    /* Only what differs is written (b364): "Start practice over" used to delete
       and rewrite every row (about 18,000 of Cloudflare's 100,000 daily writes). */
    exec("DELETE FROM temp WHERE k NOT LIKE 'web:%'");
    mem.clear(); memSize = 0;
    forget();
    let rows = 0;
    const want = tables || {};
    exec('SELECT name FROM tbl').forEach(({ name }) => {
      if (!Object.prototype.hasOwnProperty.call(want, name)) { exec('DELETE FROM row WHERE t = ?', name); exec('DELETE FROM tbl WHERE name = ?', name); }
    });
    Object.keys(want).forEach(name => {
      const t = want[name];
      writeTable(name, t.cols, (t.rows || []).map(r => { rows++; return encRow(pad(r.map(dec), t.cols.length)); }));
    });
    const have = kv.allProps(), pr = props || {};
    Object.keys(have).forEach(k => { if (!Object.prototype.hasOwnProperty.call(pr, k)) exec('DELETE FROM prop WHERE k = ?', k); });
    Object.keys(pr).forEach(k => { if (have[k] !== String(pr[k])) exec('INSERT OR REPLACE INTO prop (k, v) VALUES (?, ?)', k, String(pr[k])); });
    forget();
    return { tables: Object.keys(want).length, rows };
  }

  /* b526: some tables only, both ways (Training's "Push my settings" into the Solo copies). A table named in
     importSome is replaced, written only where it differs; the others are left alone. */
  function exportSome(names) {
    const out = {};
    (names || []).forEach(name => {
      if (!exec('SELECT 1 AS x FROM tbl WHERE name = ?', name).length) return;
      const tb = load(name);
      out[name] = { cols: tb.cols.slice(), rows: tb.rows.map(r => JSON.parse(encRow(r))) };
    });
    return out;
  }
  function importSome(tables) {
    mem.clear(); memSize = 0; forget();
    Object.keys(tables || {}).forEach(name => {
      const t = tables[name];
      writeTable(name, t.cols, (t.rows || []).map(r => encRow(pad(r.map(dec), t.cols.length))));
    });
    forget();
  }

  return { store, kv, dump, forget, exportAll, importAll, exportSome, importSome };
}

