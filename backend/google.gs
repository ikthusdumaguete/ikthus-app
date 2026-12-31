/* Ikthus app backend: connects the app to Google Sheets, Drive and email.
   To install: paste backend/Code.gs into script.google.com, run "setup" once, then deploy as a web app. See README.md. */

var APP_URL = 'https://ikthusdumaguete.github.io/ikthus-app/';
var TIME_ZONE = 'Asia/Manila';
var TABLES = {
  People: ['id', 'email', 'name', 'roles', 'createdAt', 'pass'],
  Requests: ['id', 'status', 'createdAt', 'payee', 'description', 'amount', 'type', 'center', 'side', 'area', 'unit', 'kind', 'account', 'fund', 'cvNo', 'cvYear', 'cvDate', 'activityDate',
    'email', 'submittedBy', 'decidedBy', 'decidedAt', 'decisionNote', 'ownApproval', 'releasedOn', 'releasedBy', 'report', 'reportNote', 'actual', 'returned', 'liquidatedAt', 'files', 'formReceipts', 'source', 'auto', 'weeks', 'bills'],
  Bills: ['id', 'name', 'amount', 'per', 'words', 'active'],
  BillMonths: ['id', 'due', 'paid', 'note'],
  Months: ['id', 'readAt', 'data'],
  Messages: ['id', 'requestId', 'at', 'who', 'email', 'team', 'text'],
  Automatic: ['id', 'name', 'payee', 'amount', 'per', 'side', 'area', 'unit', 'center', 'kind', 'account', 'fund', 'nextDate', 'lead', 'active'],
  Log: ['id', 'requestId', 'at', 'who', 'email', 'action', 'note'],
  Sessions: ['id', 'email', 'expires'],
  Settings: ['id', 'value']
};

/* Run this once from the script editor. It is safe to run again. */
function setup() {
  var props = PropertiesService.getScriptProperties(), ss;
  if (props.getProperty('DB')) ss = SpreadsheetApp.openById(props.getProperty('DB'));
  else { ss = SpreadsheetApp.create('Ikthus App Database'); props.setProperty('DB', ss.getId()); }
  Object.keys(TABLES).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name), cols = TABLES[name];
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  var blank = ss.getSheetByName('Sheet1'); if (blank) ss.deleteSheet(blank);
  if (!props.getProperty('RECEIPTS')) props.setProperty('RECEIPTS', DriveApp.createFolder('Ikthus App Receipts').getId());
  var store = googleStore(), owner = Session.getEffectiveUser().getEmail().toLowerCase();
  if (!store.list('People').some(function (p) { return p.email === owner; }))
    store.insert('People', { id: store.uid(), email: owner, name: 'Ikthus Admin', roles: 'finance,admin', createdAt: store.now() });
  if (!store.setting('nextCv')) store.setSetting('nextCv', '327');
  if (!store.setting('requestsSheet')) {
    var f = newestSheetNamed('CASH DISBURSEMENT MONITORING'); if (f) store.setSetting('requestsSheet', f.getUrl());
  }
  // Names and amounts stay out of the public code: they come from an optional second file, private.gs.
  if (typeof PRIVATE_SETUP !== 'undefined') {
    Object.keys(PRIVATE_SETUP.settings || {}).forEach(function (k) { if (!store.setting(k)) store.setSetting(k, PRIVATE_SETUP.settings[k]); });
    if (!store.list('Automatic').length) (PRIVATE_SETUP.automatic || []).forEach(function (a) { store.insert('Automatic', Object.assign({ id: store.uid(), active: 'yes', center: 'N/A', fund: 'General Fund' }, a)); });
    if (!store.list('Bills').length) (PRIVATE_SETUP.bills || []).forEach(function (b) { store.insert('Bills', Object.assign({ id: store.uid(), active: 'yes' }, b)); });
  }
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'everyMorning'; })) ScriptApp.newTrigger('everyMorning').timeBased().everyDays(1).atHour(5).create();
  if (!store.setting('formSince')) store.setSetting('formSince', '2026-12-22');
  var form = (String(store.setting('requestsSheet')).match(/[-\w]{30,}/) || [])[0];
  if (form && !ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'formSent'; })) ScriptApp.newTrigger('formSent').forSpreadsheet(form).onFormSubmit().create();
  everyMorning();
  console.log('Setup finished. Sign in to the app with ' + owner);
}

/* Google runs this each morning to add the weekly payments that are due. */
function everyMorning() { IkthusCore.create(googleStore()).daily(); formSent(); }

/* Google runs this each time someone sends the old request form. The morning run catches anything missed. */
function formSent() { try { IkthusCore.create(googleStore()).fromForm(); } catch (e) { console.error(e.stack || e); } }

function doGet() { return ContentService.createTextOutput('The Ikthus app backend is running.'); }

function doPost(e) {
  var out;
  try {
    var body = JSON.parse(e.postData.contents);
    out = { ok: true, data: IkthusCore.create(googleStore()).handle(String(body.action), body.payload, body.token) };
  } catch (err) {
    if (!err.friendly) console.error(err.stack || err);
    out = { ok: false, signIn: !!err.signIn, error: err.friendly ? err.message : 'Something went wrong. Please try again.' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function newestSheetNamed(name) {
  var it = DriveApp.searchFiles('title = "' + name + '" and mimeType = "application/vnd.google-apps.spreadsheet" and trashed = false'), best = null;
  while (it.hasNext()) { var f = it.next(); if (!best || f.getLastUpdated() > best.getLastUpdated()) best = f; }
  return best;
}

function googleStore() {
  var props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache(), ss = SpreadsheetApp.openById(props.getProperty('DB')), memo = {};
  function sheet(t) { return ss.getSheetByName(t); }
  function rowOf(t, id) { for (var i = 0, l = store.list(t); i < l.length; i++) if (l[i].id === id) return i + 2; throw new Error('No row ' + id + ' in ' + t); }
  function text(v) { return v == null ? '' : String(v); }
  function stamp(f) { return Utilities.formatDate(new Date(), TIME_ZONE, f); }

  var store = {
    lock: function (fn) {
      var lock = LockService.getScriptLock();
      if (!lock.tryLock(25000)) { var e = new Error('The app is busy. Please try again in a moment.'); e.friendly = true; throw e; }
      try { memo = {}; var r = fn(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
    },
    list: function (t) {
      if (!memo[t]) {
        var sh = sheet(t), n = sh.getLastRow() - 1, cols = TABLES[t];
        memo[t] = n < 1 ? [] : sh.getRange(2, 1, n, cols.length).getDisplayValues().map(function (v) { var o = {}; cols.forEach(function (c, i) { o[c] = v[i]; }); return o; });
      }
      return memo[t].map(function (r) { return Object.assign({}, r); });
    },
    insert: function (t, o) {
      var sh = sheet(t), cols = TABLES[t], row = sh.getLastRow() + 1;
      if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 200);
      sh.getRange(row, 1, 1, cols.length).setNumberFormat('@').setValues([cols.map(function (c) { return text(o[c]); })]);
      delete memo[t];
    },
    update: function (t, id, c) {
      var row = rowOf(t, id), cols = TABLES[t], now = store.list(t)[row - 2];
      sheet(t).getRange(row, 1, 1, cols.length).setNumberFormat('@').setValues([cols.map(function (k) { return text(k in c ? c[k] : now[k]); })]);
      delete memo[t];
    },
    remove: function (t, id) { sheet(t).deleteRow(rowOf(t, id)); delete memo[t]; },

    now: function () { return new Date().toISOString(); },
    time: function () { return Date.now(); },
    today: function () { return stamp('yyyy-MM-dd'); },
    uid: function () { return Utilities.getUuid(); },
    token: function () { return Utilities.getUuid() + Utilities.getUuid(); },
    code: function () { return ('00000' + (parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 8), 16) % 1000000)).slice(-6); },
    hash: function (s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s)); },

    setting: function (k) { var r = store.list('Settings').filter(function (x) { return x.id === k; })[0]; return r ? r.value : ''; },
    setSetting: function (k, v) { if (store.list('Settings').some(function (x) { return x.id === k; })) store.update('Settings', k, { value: v }); else store.insert('Settings', { id: k, value: v }); },
    cacheGet: function (k) { return cache.get(k); }, cachePut: function (k, v, s) { cache.put(k, v, s); }, cacheRemove: function (k) { cache.remove(k); },

    // A notice that cannot be sent never stops the work itself. Ten emails a day are kept back for sign-in codes.
    mail: function (to, subject, lines, id) {
      try {
        var link = APP_URL + (id ? '#' + id : '');
        if (MailApp.getRemainingDailyQuota() < 10 + to.length) return;
        MailApp.sendEmail({ to: to.join(','), subject: subject, name: 'Ikthus App', body: lines.join('\n') + '\n\n' + link, htmlBody: letter(lines, '<a href="' + link + '" style="background:#067386;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">Open the app</a>') });
      } catch (e) { console.error(e); }
    },
    sendCode: function (to, code) {
      if (MailApp.getRemainingDailyQuota() < 1) { var e = new Error('The app has reached its email limit for today. Please try again tomorrow.'); e.friendly = true; throw e; }
      MailApp.sendEmail({ to: to, subject: code + ' is your Ikthus app code', name: 'Ikthus App', body: 'Your code is ' + code + '. It works for 10 minutes.', htmlBody: letter(['Enter this code to sign in. It works for 10 minutes.'], '<div style="font-size:30px;font-weight:700;letter-spacing:6px">' + code + '</div>') });
    },

    saveFile: function (f) {
      var file = DriveApp.getFolderById(props.getProperty('RECEIPTS')).createFile(Utilities.newBlob(Utilities.base64Decode(f.data), f.mime, f.name));
      return { id: file.getId(), name: f.name };
    },
    readFile: function (id) { var b = DriveApp.getFileById(id).getBlob(); return { name: b.getName(), mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) }; },

    writeReport: writeReport, readReport: readReport,
    formRows: function () {
      var sh = formSheet(store); if (!sh) { var e = new Error('Add the link of the cash disbursement sheet in Settings first.'); e.friendly = true; throw e; }
      var c = formColumns(sh), n = sh.getLastRow() - 1, out = []; if (n < 1) return [];
      var shown = sh.getRange(2, 1, n, sh.getLastColumn()).getDisplayValues(), raw = sh.getRange(2, 1, n, 1).getValues(), dates = c.activity ? sh.getRange(2, c.activity, n, 1).getValues() : [];
      shown.forEach(function (r, i) {
        var get = function (k) { return c[k] ? r[c[k] - 1] : ''; }, amount = Number(get('amount').replace(/[^\d.]/g, ''));
        if (!(isDate(raw[i][0])) || get('status') || get('cv') || (get('amount').trim() && amount === 1)) return; // an amount of 1 was used for tests
        out.push({ sent: Utilities.formatDate(raw[i][0], sh.getParent().getSpreadsheetTimeZone(), 'yyyy-MM-dd'), source: String(raw[i][0].getTime()) + '|' + get('email').toLowerCase(), submitted: r[0], name: get('name'), email: get('email'), type: get('type'), center: get('center').trim(), ministry: get('ministry'), accountType: get('accountType'),
          description: get('description'), purpose: get('purpose'), amount: amount > 0 ? String(amount) : '', receipts: get('receipts'), activityDate: dates[i] && isDate(dates[i][0]) ? Utilities.formatDate(dates[i][0], sh.getParent().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '' });
      });
      return out.reverse();
    },
    // Keeps the old request list up to date for requests that came from the Google Form.
    markSource: function (r, mark) {
      if (!r.source) return;
      try {
        var sh = formSheet(store), c = formColumns(sh), key = r.source.split('|'), n = sh.getLastRow() - 1, times = sh.getRange(2, 1, n, 1).getValues(), mails = sh.getRange(2, c.email, n, 1).getDisplayValues();
        for (var i = 0; i < n; i++) if (isDate(times[i][0]) && String(times[i][0].getTime()) === key[0] && mails[i][0].toLowerCase() === key[1]) {
          if (mark === 'LIQUIDATED') { if (c.liquidated) sh.getRange(i + 2, c.liquidated).setValue('YES'); }
          else { sh.getRange(i + 2, c.status).setValue(mark); if (r.cvNo) sh.getRange(i + 2, c.cv).setValue(Number(r.cvNo)); }
          return;
        }
      } catch (e) { console.error(e); }
    }
  };
  return store;
}

function letter(lines, extra) {
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  return '<div style="font-family:Arial,sans-serif;max-width:520px;color:#10323a"><div style="background:#03a3b9;color:#fff;padding:14px 20px;font-size:18px;font-weight:700">Ikthus</div><div style="padding:20px;line-height:1.5">' + lines.map(function (l) { return '<p style="margin:0 0 10px">' + esc(l) + '</p>'; }).join('') + '<div style="margin-top:18px">' + extra + '</div></div></div>';
}

function isDate(v) { return Object.prototype.toString.call(v) === '[object Date]'; }
function formSheet(store) {
  var url = store.setting('requestsSheet'), id = (String(url).match(/[-\w]{30,}/) || [])[0]; if (!id) return null;
  var ss = SpreadsheetApp.openById(id); return ss.getSheetByName('CURRENT') || ss.getSheets()[0];
}
function formColumns(sh) {
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0], find = function (re) { for (var i = 0; i < head.length; i++) if (re.test(head[i].replace(/\s+/g, ' ').trim())) return i + 1; return 0; };
  return { email: find(/^email/i), type: find(/^type of/i), center: find(/worship center/i), name: find(/name of requestor/i), ministry: find(/which ministry/i), accountType: find(/^account type/i), description: find(/^particulars/i), purpose: find(/^purpose/i),
    amount: find(/^total amount/i), activity: find(/^date of activity/i), receipts: find(/attach/i), status: find(/^status/i), cv: find(/^cv no/i), liquidated: find(/^liquidated/i) };
}

/* Fills the next blank Step 3 row of "<Month> <Year> Financial Report". It never adds rows, because the fund boxes sit beside them. */
function writeReport(e) {
  var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var name = months[Number(e.date.slice(5, 7)) - 1] + ' ' + e.date.slice(0, 4) + ' Financial Report', file = newestSheetNamed(name);
  if (!file) return { ok: false, message: 'There is no file named "' + name + '" in Drive yet.' };
  var ss = SpreadsheetApp.openById(file.getId()), spots = ss.getSheets().filter(function (s) { return !s.isSheetHidden(); }).map(stepThree).filter(Boolean), i;
  if (!spots.length) return { ok: false, message: 'Step 3 was not found in ' + name + '.' };
  for (i = 0; i < spots.length; i++) if (spots[i].cvs.indexOf(String(e.cv)) >= 0) return { ok: true, message: 'Already in ' + name };
  var open = spots.filter(function (s) { return s.free; }).pop();
  if (!open) return { ok: false, message: 'Step 3 of ' + name + ' is full.' };
  var sh = open.sheet, c = open.cols, row = open.free, cells = [];
  var put = function (col, v) { var cell = sh.getRange(row, col); cells.push(cell); cell.setValue(v); };
  try {
    put(c.date, Utilities.parseDate(e.date, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'));
    put(c.cv, Number(e.cv));
    put(c.account, allowed(sh.getRange(row, c.account), e.account));
    put(c.description, /^[=+\-@]/.test(e.description) ? "'" + e.description : e.description);
    put(c.amount, e.amount);
    put(c.fund, allowed(sh.getRange(row, c.fund), e.fund));
    SpreadsheetApp.flush();
  } catch (err) {
    cells.forEach(function (cell) { try { cell.clearContent(); } catch (x) {} });
    console.error(err); return { ok: false, message: name + ' did not accept the row: ' + err.message };
  }
  return { ok: true, message: name + ', ' + sh.getName() + ', row ' + row };
}
/* Reads one month's report: money in and out without transfers and bank movements, and what each fund has left. */
function readReport(month) {
  var names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], word = names[Number(month.slice(5)) - 1], year = month.slice(0, 4);
  var name = word + ' ' + year + ' Financial Report', file = newestSheetNamed(name), ss = file && SpreadsheetApp.openById(file.getId());
  if (!file) { // one file was named without its year
    file = newestSheetNamed(word + ' Financial Report'); ss = file && SpreadsheetApp.openById(file.getId());
    if (ss && !ss.getSheets().some(function (s) { return !s.isSheetHidden() && s.getRange(1, 1, 60, 2).getValues().some(function (r) { return r.some(function (v) { return isDate(v) && Utilities.formatDate(v, ss.getSpreadsheetTimeZone(), 'yyyy-MM') === month; }); }); })) file = null;
  }
  if (!file) return { ok: false, message: 'There is no file named "' + name + '" in Drive yet.' };
  var tabs = ss.getSheets().filter(function (s) { return !s.isSheetHidden(); }).map(readTab).filter(Boolean);
  if (!tabs.length) return { ok: false, message: 'The tables in ' + name + ' could not be read.' };
  var add = function (key) { var by = {}; tabs.forEach(function (t) { t[key].forEach(function (x) { by[x[0]] = (by[x[0]] || 0) + x[1]; }); }); return Object.keys(by).map(function (k) { return { name: k, amount: Math.round(by[k] * 100) / 100 }; }).sort(function (a, b) { return b.amount - a.amount; }); };
  var inBy = add('income'), outBy = add('spent'), funds = tabs[tabs.length - 1].funds, sum = function (l, k) { return Math.round(l.reduce(function (a, x) { return a + x[k]; }, 0) * 100) / 100; };
  var gen = funds.filter(function (f) { return /^general fund/i.test(f.name); })[0];
  return { ok: true, name: file.getName(), url: file.getUrl(), money_in: sum(inBy, 'amount'), money_out: sum(outBy, 'amount'), inBy: inBy, outBy: outBy, funds: funds, general: gen ? gen.end : null, remaining: sum(funds, 'end') };
}
function readTab(sh) {
  var rows = Math.min(sh.getLastRow(), 75), wide = Math.min(sh.getLastColumn(), 16); if (rows < 10 || wide < 6) return null;
  var r = sh.getRange(1, 1, rows, wide), v = r.getValues(), f = r.getFormulas(), heads = [], i, j;
  for (i = 0; i < rows; i++) { var h = v[i].map(function (x) { return String(x).trim().toUpperCase(); }), a = h.indexOf('ACCOUNT'), d = h.indexOf('DESIGNATED FUNDS'); if (a >= 0 && d > a) heads.push({ row: i, account: a, amount: d - 1 }); }
  if (heads.length < 2) return null;
  var take = function (head) {
    var out = []; for (var k = head.row + 1; k < rows; k++) {
      if (/^=\s*SUM\s*\(/i.test(f[k][head.amount])) break;
      var n = v[k][head.amount], acc = String(v[k][head.account]).trim(); if (typeof n !== 'number' || !n || /^(transfers?|bank)\b/i.test(acc)) continue;
      out.push([acc || 'No account', n]);
    } return out;
  };
  var funds = []; for (i = 4; i < rows; i++) for (j = 6; j < wide - 1; j++) if (String(v[i][j]).trim() === 'Ending Balance' && typeof v[i][j + 1] === 'number') {
    for (var u = i - 1; u >= Math.max(0, i - 5); u--) if (/^Beginning Bal/i.test(String(v[u][j]).trim())) { funds.push({ name: String(v[u - 1][j]).replace(/weekly monitoring/i, '').replace(/\s+/g, ' ').trim(), end: Math.round(v[i][j + 1] * 100) / 100 }); break; }
  }
  return { income: take(heads[0]), spent: take(heads[1]), funds: funds };
}

/* If the passcode is forgotten: choose this function in the script editor and press Run. It signs the account out everywhere. */
function resetPasscode() {
  var st = googleStore(), me = Session.getEffectiveUser().getEmail().toLowerCase();
  st.lock(function () { st.list('People').filter(function (p) { return p.email === me; }).forEach(function (p) { st.update('People', p.id, { pass: '' }); }); st.list('Sessions').filter(function (s) { return s.email === me; }).forEach(function (s) { st.remove('Sessions', s.id); }); });
  console.log('The passcode of ' + me + ' was removed. Sign in and set a new one.');
}
/* The dropdown's own spelling of a value, when only spaces or capitals differ. */
function allowed(cell, value) {
  var rule = cell.getDataValidation(); if (!rule || rule.getCriteriaType() !== SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) return value;
  var same = function (s) { return String(s).toLowerCase().replace(/\s+/g, ''); }, hit = rule.getCriteriaValues()[0].filter(function (v) { return same(v) === same(value); })[0];
  return hit || value;
}
function stepThree(sh) {
  var rows = Math.min(sh.getLastRow(), 150), v = rows ? sh.getRange(1, 1, rows, 8).getDisplayValues() : [], f, head = -1, cols = {}, i;
  for (i = 0; i < v.length && head < 0; i++) {
    var h = v[i].map(function (x) { return x.trim().toUpperCase(); });
    if (h.indexOf('CV NUMBERS') >= 0 && h.indexOf('ACCOUNT') >= 0) { head = i; cols = { date: h.indexOf('DATE') + 1, cv: h.indexOf('CV NUMBERS') + 1, account: h.indexOf('ACCOUNT') + 1, description: h.indexOf('DESCRIPTION') + 1, amount: h.indexOf('AMOUNT') + 1, fund: h.indexOf('DESIGNATED FUNDS') + 1 }; }
  }
  if (head < 0 || Object.keys(cols).some(function (k) { return !cols[k]; })) return null;
  f = sh.getRange(1, cols.amount, rows, 1).getFormulas();
  var end = -1; for (i = head + 1; i < rows; i++) if (/^=\s*SUM/i.test(f[i][0])) { end = i; break; }
  if (end < 0) return null;
  var last = head, cvs = [];
  for (i = head + 1; i < end; i++) {
    if (v[i][cols.cv - 1]) cvs.push(v[i][cols.cv - 1].trim());
    if (['date', 'cv', 'account', 'description', 'amount'].some(function (k) { return v[i][cols[k] - 1].trim(); })) last = i;
  }
  return { sheet: sh, cols: cols, cvs: cvs, free: last + 1 < end ? last + 2 : 0 };
}
