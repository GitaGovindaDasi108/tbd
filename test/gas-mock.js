/* A small stand-in for Google Apps Script + Sheets, so Code.gs can be tested on a computer.
   Like real Sheets, text that looks like a date is turned into a date. */
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
function load() {
  const sheets = new Map(), props = {};
  let tz = 'America/New_York';
  const toCell = v => {
    if (typeof v === 'string' && /^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/.test(v)) {
      const [d, t] = v.split(' '); const [y, m, dd] = d.split('-').map(Number); const [hh, mm] = (t || '00:00').split(':').map(Number);
      return new Date(Date.UTC(y, m - 1, dd, hh, mm) - 330 * 6e4); // sheet is in IST
    }
    if (typeof v === 'string' && v.startsWith("'")) return v.slice(1);
    if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v)) return Number(v);
    return v;
  };
  function Sheet(name) {
    const data = [];
    const s = {
      name, data,
      getLastRow: () => data.length,
      getRange: (r, c, nr, nc) => ({
        setValues(vals) { for (let i = 0; i < (nr || 1); i++) { data[r - 1 + i] = data[r - 1 + i] || []; for (let j = 0; j < (nc || 1); j++) data[r - 1 + i][c - 1 + j] = toCell(vals[i][j]); } return this; },
        getValues() { const out = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) { const v = (data[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined ? '' : v); } out.push(row); } return out; },
        setFontWeight() { return this; }
      }),
      appendRow: row => { data.push(row.map(toCell)); },
      deleteRow: r => { data.splice(r - 1, 1); },
      setFrozenRows() {}
    };
    return s;
  }
  const ss = {
    getSheetByName: n => sheets.get(n) || null,
    insertSheet: n => { const s = Sheet(n); sheets.set(n, s); return s; },
    getSheets: () => [...sheets.values()],
    deleteSheet: s => sheets.delete(s.name),
    setSpreadsheetTimeZone: t => { tz = t; }
  };
  const ctx = {
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); },
      deleteProperty: k => { delete props[k]; }, getProperties: () => Object.assign({}, props) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()].map(b => b > 127 ? b - 256 : b),
      getUuid: () => crypto.randomUUID(), sleep() {},
      formatDate: (d, zone, fmt) => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
        return fmt.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute);
      }
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) }
  };
  ss.insertSheet('Sheet1');
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8'), ctx);
  return {
    ctx, sheets, props,
    // each request is a fresh script run (no memory kept between requests)
    request(body) { vm.runInContext('CACHE_ = {};', ctx); return ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text; }
  };
}
module.exports = { load };
