/* Runs the generated Code.gs against small stand-ins for Google's services. */
const test = require('node:test'), A = require('node:assert'), fs = require('fs'), vm = require('vm'), crypto = require('crypto');
function google(extra) {
  let n = 0; const files = {}, props = {}, cache = {}, mails = [];
  class Sheet {
    constructor(name, ss) { this.name = name; this.ss = ss; this.d = []; this.fx = {}; this.rules = {}; this.hidden = false; this.touched = []; }
    cell(r, c) { return (this.d[r - 1] || [])[c - 1] ?? ''; }
    set(r, c, v) { while (this.d.length < r) this.d.push([]); this.d[r - 1][c - 1] = v; }
    getName() { return this.name; } getParent() { return this.ss; } isSheetHidden() { return this.hidden; } getSheetId() { return 7; } setName(x) { this.name = x; } setFrozenRows() {} insertRowsAfter() {} getMaxRows() { return 1000; }
    getLastRow() { let i = this.d.length; while (i && !this.d[i - 1].some(x => x !== '' && x != null)) i--; return i; } getLastColumn() { return Math.max(0, ...this.d.map(r => r.length)); }
    deleteRow(r) { this.d.splice(r - 1, 1); }
    getRange(r, c, h = 1, w = 1) {
      const s = this, each = f => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => f(r + i, c + j))), show = v => v instanceof Date ? v.toLocaleDateString('en-US') : String(v);
      const R = { setNumberFormat: () => R, setFontWeight: () => R, getValues: () => each((a, b) => s.cell(a, b)), getDisplayValues: () => each((a, b) => show(s.cell(a, b))), getFormulas: () => each((a, b) => s.fx[a + ',' + b] || ''),
        setValues: v => { A.equal(v.length, h); A.equal(v[0].length, w); v.forEach((row, i) => row.forEach((x, j) => s.set(r + i, c + j, x))); return R; },
        setValue: v => { const rule = s.rules[c]; if (rule && !rule.includes(v)) throw new Error('violates the data validation rules'); s.set(r, c, v); s.touched.push([r, c]); return R; }, clearContent: () => each((a, b) => s.set(a, b, '')),
        getDataValidation: () => s.rules[c] ? { getCriteriaType: () => 'LIST', getCriteriaValues: () => [s.rules[c]] } : null };
      return R;
    }
  }
  class Book { constructor(name) { this.id = 'spreadsheet-id-number-' + String(++n).padStart(12, '0'); this.name = name; this.sheets = [new Sheet('Sheet1', this)]; this.at = n; files[this.id] = this; } getId() { return this.id; } getName() { return this.name; } getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id + '/edit'; } getSheets() { return this.sheets; } getSheetByName(x) { return this.sheets.find(s => s.name === x) || null; } insertSheet(x) { const s = new Sheet(x, this); this.sheets.push(s); return s; } deleteSheet(s) { this.sheets = this.sheets.filter(x => x !== s); } getSpreadsheetTimeZone() { return 'Asia/Manila'; } getLastUpdated() { return this.at; } }
  const g = { console, Session: { getEffectiveUser: () => ({ getEmail: () => 'Owner@x.co' }) }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) }, CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    SpreadsheetApp: { create: x => new Book(x), openById: id => files[id], flush() {}, DataValidationCriteria: { VALUE_IN_LIST: 'LIST' } }, MailApp: { getRemainingDailyQuota: () => 90, sendEmail: m => mails.push(m) },
    DriveApp: { createFolder: () => ({ getId: () => 'folder' }), searchFiles: q => { const l = Object.values(files).filter(f => q.includes('"' + f.name + '"')); return { hasNext: () => l.length > 0, next: () => l.shift() }; } },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: {}, computeDigest: (_, s) => crypto.createHash('sha256').update(s).digest(), base64Decode: s => Buffer.from(s, 'base64'), newBlob: (d, m, n) => ({ d, m, n }), base64EncodeWebSafe: b => Buffer.from(b).toString('base64url'), formatDate: (d, tz, f) => new Date(d.getTime() + 8 * 36e5).toISOString().slice(0, 10), parseDate: s => new Date(s + 'T00:00:00+08:00') } };
  const triggers = []; g.ScriptApp = { getProjectTriggers: () => triggers, newTrigger: n => { const t = { getHandlerFunction: () => n }, b = { timeBased: () => b, everyDays: () => b, atHour: () => b, forSpreadsheet: () => b, onFormSubmit: () => b, create: () => triggers.push(t) }; return b; } }; g.triggers = triggers; if (extra) g.PRIVATE_SETUP = extra;
  vm.createContext(g); vm.runInContext(fs.readFileSync(__dirname + '/../backend/Code.gs', 'utf8'), g);
  const post = (action, payload, token) => JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
  const signIn = (email, name) => { post('requestCode', { email }); return post('signIn', { email, name, code: mails.at(-1).subject.slice(0, 6) }).data.token; };
  return { g, files, mails, post, signIn, Book, book: x => Object.values(files).find(f => f.name === x) };
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function report(w, rows = 4) {
  const today = w.g.Utilities.formatDate(new Date()), b = new w.Book(MONTHS[+today.slice(5, 7) - 1] + ' ' + today.slice(0, 4) + ' Financial Report'), s = b.sheets[0];
  s.set(18, 6, '100'); s.fx['18,6'] = '=SUM(F4:F17)'; ['DATE', 'CV Numbers', 'ACCOUNT', 'DESCRIPTION', '', 'AMOUNT', 'DESIGNATED FUNDS'].forEach((x, i) => s.set(21, i + 1, x));
  s.set(22, 2, '300'); s.set(22, 4, 'Earlier'); s.set(22, 6, '50'); for (let r = 22; r < 22 + rows; r++) s.set(r, 7, 'General Fund'); s.set(22 + rows, 6, '50'); s.fx[22 + rows + ',6'] = '=SUM(F22:F57)';
  s.rules[3] = w.g.IkthusCore.ACCOUNTS.map(a => a === 'Missional | Special Offering' ? a + ' ' : a); s.rules[7] = w.g.IkthusCore.FUNDS; return s;
}
const REQ = { side: 'Operation', area: 'Evangelism', unit: 'Outreach', kind: 'offering', type: 'Cash Advance', center: 'N/A', payee: 'Ana', description: '=1+1 pledge', amount: '3000', activityDate: '2026-12-31' };
test('the whole process works through the Google backend', () => {
  const w = google(); w.g.setup(); w.g.setup(); const s = report(w), own = w.signIn('owner@x.co');
  A.equal(w.post('savePerson', { email: 'lead@x.co', name: 'Lead', roles: ['approver'] }, own).ok, true); const lead = w.signIn('lead@x.co'), ana = w.signIn('ana@x.co', 'Ana');
  const id = w.post('submit', REQ, ana).data.requests[0].id; A.equal(w.mails.at(-1).to, 'lead@x.co'); A.equal(w.post('decide', { id, approve: true }, ana).ok, false);
  A.ok(w.post('decide', { id, approve: true }, lead).ok); w.post('makeVouchers', { ids: [id] }, own); const r = w.post('release', { ids: [id] }, own).data.requests[0];
  A.equal(r.status, 'released'); A.equal(r.report, 'yes', r.reportNote); A.equal(s.cell(23, 2), Number(r.cvNo)); A.equal(s.cell(23, 3), 'Missional | Special Offering '); A.equal(s.cell(23, 4), "'=1+1 pledge"); A.equal(s.cell(23, 6), 3000); A.equal(s.cell(23, 7), 'General Fund'); A.ok(s.touched.every(([row]) => row === 23));
  A.match(w.g.writeReport({ date: r.releasedOn, cv: r.cvNo, account: 'Meetings', description: 'x', amount: 1, fund: 'General Fund' }).message, /Already/);
});
test('a full, missing or refusing report is explained and left untouched', () => {
  const w = google(); w.g.setup(); const e = { date: w.g.Utilities.formatDate(new Date()), cv: 400, account: 'Meetings', description: 'x', amount: 1, fund: 'General Fund' };
  A.match(w.g.writeReport(e).message, /no report for/); const s = report(w, 1); A.match(w.g.writeReport(e).message, /full/); A.equal(s.touched.length, 0);
  const s2 = report(w, 3); A.match(w.g.writeReport({ ...e, account: 'Nope' }).message, /did not accept/); A.equal(s2.cell(23, 2), '');
});
test('open Google Form rows are found, and marked when released', () => {
  const w = google(), b = new w.Book('CASH DISBURSEMENT MONITORING'), s = b.sheets[0]; s.name = 'CURRENT';
  ['Timestamp', 'Email Address', 'Type of transaction ', 'Pls select which worship center is the request for.', 'Name of requestor', 'Please select which ministry is the request for.', 'Account Type', 'Particulars / Description (x)', 'Purpose of request ', 'Total Amount of Request', 'Date of Activity', 'Pls attach screenshot', 'STATUS', 'CV NO', 'LIQUIDATED?', 'Notes'].forEach((h, i) => s.set(1, i + 1, h));
  const row = (r, amt, st) => [new Date(1.8e12 + r), 'ana@x.co', 'Cash Advance', 'N/A', 'Ana', 'iSwaat', 'Worship Services', 'Snacks', '', amt, new Date('2026-12-22T00:00:00+08:00'), '', st, '', '', ''].forEach((v, i) => s.set(r, i + 1, v)); row(2, '1', ''); row(3, '500', 'DISBURSED'); row(4, 'P 1,300.50', '');
  w.g.setup(); A.deepEqual(w.g.triggers.map(t => t.getHandlerFunction()).sort(), ['everyMorning', 'formSent']); const own = w.signIn('owner@x.co'); A.deepEqual(w.post('load', {}, own).data.requests.map(r => r.amount), [1300.5]); row(5, '', ''); w.g.formSent(); w.g.formSent(); A.deepEqual(w.post('load', {}, own).data.requests.map(r => r.amount), [0, 1300.5]); w.post('savePerson', { email: 'owner@x.co', name: 'Owner', roles: ['approver', 'finance', 'admin'] }, own); A.equal(w.post('formRows', {}, own).data.length, 0); const id = w.post('load', {}, own).data.requests[1].id; w.post('decide', { id, approve: true }, own); w.post('makeVouchers', { ids: [id] }, own); w.post('release', { ids: [id] }, own); A.equal(s.cell(4, 13), 'DISBURSED'); A.equal(typeof s.cell(4, 14), 'number'); A.equal(s.cell(3, 14), ''); A.equal(s.cell(5, 13), '');
});
test('private setup fills the weekly payments once, and a daily run is scheduled once', () => {
  const sun = new Date(Date.now() + 8 * 36e5); sun.setUTCDate(sun.getUTCDate() - sun.getUTCDay());
  const w = google({ settings: { preparedBy: 'OFFICER' }, automatic: [{ name: 'Gift', payee: 'P', amount: '6000', per: 'week', side: 'Administration', area: 'Ikthus Admin', unit: '', kind: 'lovegift', account: 'Personnel | Love Gift Expense', nextDate: sun.toISOString().slice(0, 10), lead: '0' }] });
  w.g.setup(); w.g.setup(); w.g.everyMorning(); A.equal(w.g.triggers.length, 1); const own = w.signIn('owner@x.co'), d = w.post('load', {}, own).data; A.equal(d.requests.length, 1); A.equal(d.requests[0].amount, 6000); A.equal(d.settings.preparedBy, 'OFFICER');
});
test('a monthly report is read: in, out, funds, without transfers', () => {
  const w = google(); w.g.setup(); const s = report(w, 6), put = (r, a) => a.forEach((v, i) => v !== null && s.set(r, i + 1, v));
  put(3, ['', 'Date', 'Account', 'Description', 'No of envelopes', 'Amount', 'Designated Funds']); put(4, ['', '', 'Tithes and Offering', 'South', 60, 1000.5, 'General Fund']); put(5, ['', '', 'Transfers', 'x', '', 500, 'General Fund']); put(6, ['', '', '', 'no account', '', 20, 'Missions']);
  s.set(22, 3, 'Meetings'); s.set(22, 6, 300); put(23, ['', 301, 'Bank deposit', 'x', '', 900, 'General Fund']); put(24, ['', 302, 'Meetings', 'x', '', 50.25, 'General Fund']);
  [['I', 9, 'General Fund Weekly Monitoring', 700.25], ['L', 12, 'Reserves Weekly Monitoring', 100]].forEach(([, c, t, n]) => { s.set(3, c, t); s.set(4, c, 'Beginning Bal. '); s.set(5, c, 'Cash Inflow'); s.set(6, c, 'Cash Outflow'); s.set(7, c, 'Ending Balance'); s.set(7, c + 1, n); });
  const d = w.g.readReport(w.g.Utilities.formatDate(new Date()).slice(0, 7)); A.equal(d.ok, true, d.message); A.equal(d.money_in, 1020.5); A.equal(d.money_out, 350.25); A.equal(d.general, 700.25); A.equal(d.remaining, 800.25); A.deepEqual(Array.from(d.funds, f => f.name), ['General Fund', 'Reserves']);
  const own = w.signIn('owner@x.co'), m = w.post('money', {}, own); A.ok(m.ok, m.error); A.equal(m.data.year.length, 1); w.post('money', {}, own); A.match(w.g.readReport('2031-02').message, /no report for/);
});
test('counts are written in Step 2 of the month tab, corrected and removed, and typed rows are respected', () => {
  const w = google(); w.g.setup(); const b = new w.Book('2027 Financial Report'); b.sheets = []; const tab = n => { const s = b.insertSheet(n); ['', 'Date', 'Account', 'Description', 'No of\n envelopes', 'Amount', 'Designated Funds'].forEach((x, i) => s.set(3, i + 1, x)); s.set(8, 6, 0); s.fx['8,6'] = '=SUM(F4:F7)'; s.set(9, 1, 'x'); return s; }, jan = tab('January 2027'), feb = tab('February 2027');
  const e = (sunday, center, amount, countedOn) => ({ sunday, center, amount, envelopes: 5, countedOn });
  A.match(w.g.writeTithes(e('2026-12-27', 'South', 100, '2027-01-10')).message, /January, row 4/); A.equal(jan.cell(4, 4), 'T&O Weekly Cash count (South)  -  Dec 27'); A.equal(jan.cell(4, 5), 5); A.equal(jan.cell(4, 7), 'General Fund');
  w.g.writeTithes(e('2027-01-10', 'North', 50, '2027-01-10')); A.equal(jan.cell(5, 6), 50);
  A.ok(w.g.writeTithes(e('2026-12-27', 'South', 120, '2027-01-10'), e('2026-12-27', 'South', 100, '2027-01-10')).ok); A.equal(jan.cell(4, 6), 120); A.equal(jan.cell(6, 6), '');
  A.ok(w.g.writeTithes(e('2026-12-27', 'South', 120, '2027-02-07'), e('2026-12-27', 'South', 120, '2027-01-10')).ok); A.equal(jan.cell(4, 6), ''); A.equal(feb.cell(4, 6), 120);
  feb.set(5, 4, 'T&O Weekly Cash count (North) - Feb 7'); feb.set(5, 6, 900); A.match(w.g.writeTithes(e('2027-02-07', 'North', 800, '2027-02-07')).message, /different amount/); A.ok(w.g.writeTithes(e('2027-02-07', 'North', 900, '2027-02-07')).ok); A.equal(feb.cell(5, 5), 5);
  [6, 7].forEach(r => feb.set(r, 6, 1)); A.match(w.g.writeTithes(e('2027-02-14', 'North', 1, '2027-02-14')).message, /full/); A.match(w.g.writeTithes(e('2027-03-07', 'North', 1, '2027-03-07')).message, /no report for March/);
});
test('a deleted request leaves Step 3 without a gap, and later vouchers are renumbered', () => {
  const w = google(); w.g.setup(); const s = report(w, 6), day = w.g.Utilities.formatDate(new Date()), put = (cv, d, a) => A.ok(w.g.writeReport({ date: day, cv, account: 'Meetings', description: d, amount: a, fund: 'General Fund' }).ok);
  put('327', 'one', 10); put('328', '=two', 20); put('329', 'three', 30); A.ok(w.g.unwriteReport({ date: day, cv: '327', amount: 10 }).ok); A.equal(s.cell(23, 2), 328); A.equal(s.cell(23, 4).replace(/^'+/, ''), '=two'); A.equal(s.cell(24, 6), 30); A.equal(s.cell(25, 6), ''); A.equal(s.cell(22, 2), '300');
   A.ok(w.g.unwriteReport({ date: day, cv: '999', amount: 1 }).ok); s.set(25, 2, 329); s.set(25, 6, 30); A.match(w.g.unwriteReport({ date: day, cv: '329', amount: 30 }).message, /more than once/);
  w.g.googleStore().mail(['a@x.co'], 'Hello', ['x <b>'], 'REQ-2026-0001'); const m = w.mails.at(-1); A.ok(m.inlineImages.logo.d.length > 1000); A.match(m.htmlBody, /cid:logo/); A.match(m.htmlBody, /x &lt;b&gt;/); A.match(m.htmlBody, /#REQ-2026-0001/); require('fs').writeFileSync('/tmp/mail.json', JSON.stringify([m.htmlBody, w.mails.find(x => /code/.test(x.subject))?.htmlBody]));
});
test('other money in is written, moved and removed in Step 2, and hand changes are respected', () => {
  const w = google(); w.g.setup(); const b = new w.Book('2027 Financial Report'); b.sheets = []; const tab = n => { const s = b.insertSheet(n); ['', 'Date', 'Account', 'Description', 'No of\n envelopes', 'Amount', 'Designated Funds'].forEach((x, i) => s.set(3, i + 1, x)); s.set(7, 6, 0); s.fx['7,6'] = '=SUM(F4:F6)'; s.set(9, 1, 'x'); return s; }, jan = tab('January 2027'), feb = tab('February 2027');
  const e = (d, a, date, fund = 'Missions') => ({ date, account: 'Returns', fund, description: d, amount: a }), one = e('=gift', 100, '2027-01-10'), two = e('two', 5, '2027-01-10');
  A.match(w.g.writeIncome(one).message, /January, row 4/); jan.set(4, 4, '=gift'); A.equal(jan.cell(4, 7), 'Missions'); A.ok(w.g.writeIncome(two).ok); A.ok(w.g.writeIncome(e('new', 120, '2027-01-11', 'Reserves'), one).ok); A.deepEqual([jan.cell(4, 4), jan.cell(4, 6), jan.cell(4, 7)], ['new', 120, 'Reserves']);
  A.ok(w.g.writeIncome(e('new', 120, '2027-02-01'), e('new', 120, '2027-01-11')).ok); A.equal(jan.cell(4, 6), ''); A.equal(feb.cell(4, 6), 120); A.match(w.g.writeIncome(null, one).message, /by hand/); A.ok(w.g.writeIncome(e('three', 1, '2027-01-12')).ok); A.match(w.g.writeIncome(e('gap', 2, '2027-01-12')).message, /row 4/); A.match(w.g.writeIncome(e('x', 3, '2027-01-12')).message, /full/); A.ok(w.g.writeIncome(null, two).ok); A.equal(jan.cell(5, 6), '');
});
