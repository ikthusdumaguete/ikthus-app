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
  Tithes: ['id', 'sunday', 'center', 'amount', 'envelopes', 'countedOn', 'countedBy', 'savedBy', 'savedAt', 'report', 'reportNote', 'cash'],
  Income: ['id', 'date', 'account', 'fund', 'way', 'description', 'amount', 'savedBy', 'savedAt', 'report', 'reportNote'],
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
  if (!store.setting('tithesFrom')) store.setSetting('tithesFrom', '2026-12-20'); // the first Sunday not yet counted when the app started
  if (!store.setting('formSince')) store.setSetting('formSince', '2026-12-22');
  var form = (String(store.setting('requestsSheet')).match(/[-\w]{30,}/) || [])[0];
  if (form && !ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'formSent'; })) ScriptApp.newTrigger('formSent').forSpreadsheet(form).onFormSubmit().create();
  everyMorning();
  console.log('Setup finished. Sign in to the app with ' + owner);
}

/* Google runs this each morning to add the weekly payments that are due. */
function everyMorning() {
  IkthusCore.create(googleStore()).daily(); formSent();
  var today = Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM'), year = Number(today.slice(0, 4));
  try { if (year >= 2027) prepareYear(year); if (today.slice(5) === '12') prepareYear(year + 1); carryOver(today.slice(5) === '12' ? year + 1 : year); } catch (e) { console.error(e.stack || e); }
  IkthusCore.create(googleStore()).lateTithes();
}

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
  function follow(date) { if (date.slice(5, 7) === '12') try { carryOver(Number(date.slice(0, 4)) + 1); } catch (x) { console.error(x); } }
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

    unwriteReport: function (e) { var r = unwriteReport(e); follow(e.date); return r; },
    trashFile: function (id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { console.error(e); } },
    // A notice that cannot be sent never stops the work itself. Ten emails a day are kept back for sign-in codes.
    mail: function (to, subject, lines, id) {
      try {
        var link = APP_URL + (id ? '#' + id : '');
        if (MailApp.getRemainingDailyQuota() < 10 + to.length) return;
        sendLetter({ to: to.join(','), subject: subject, body: lines.join('\n') + '\n\n' + link, htmlBody: letter(subject, lines, '<a href="' + link + '" style="display:inline-block;background:#067386;color:#ffffff;font-weight:bold;padding:12px 22px;border-radius:8px;text-decoration:none">Open the app</a>', 'This was sent by the Ikthus app about a finance request. To reply, please open the app instead of answering this email.') });
      } catch (e) { console.error(e); }
    },
    sendCode: function (to, code) {
      if (MailApp.getRemainingDailyQuota() < 1) { var e = new Error('The app has reached its email limit for today. Please try again tomorrow.'); e.friendly = true; throw e; }
      sendLetter({ to: to, subject: code + ' is your Ikthus app code', body: 'Your code is ' + code + '. It works for 10 minutes. If you did not ask for it, you can ignore this email.', htmlBody: letter('Your sign-in code', ['Enter this code in the app. It works for 10 minutes.'], '<div style="display:inline-block;background:#e2f4f6;color:#055a69;border-radius:10px;padding:14px 24px;font-size:32px;font-weight:bold;letter-spacing:8px">' + code + '</div>', 'If you did not ask for this code, you can ignore this email. Please do not share the code with anyone.') });
    },

    saveFile: function (f) {
      var file = DriveApp.getFolderById(props.getProperty('RECEIPTS')).createFile(Utilities.newBlob(Utilities.base64Decode(f.data), f.mime, f.name));
      return { id: file.getId(), name: f.name };
    },
    readFile: function (id) { var b = DriveApp.getFileById(id).getBlob(); return { name: b.getName(), mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) }; },

    writeReport: function (e) { var r = writeReport(e); follow(e.date); return r; }, readReport: readReport,
    writeIncome: function (e, before) { var r = writeIncome(e, before); follow((e || before).date); if (before) follow(before.date); return r; },
    writeTithes: function (e, before) { var r = writeTithes(e, before); follow((e || before).countedOn); return r; },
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
          if (r.cvGone) { sh.getRange(i + 2, c.cv).clearContent(); if (!mark) sh.getRange(i + 2, c.status).clearContent(); if (c.liquidated) sh.getRange(i + 2, c.liquidated).clearContent(); }
          if (mark === 'LIQUIDATED') { if (r.cvNo) sh.getRange(i + 2, c.cv).setValue(Number(r.cvNo)); if (c.liquidated) sh.getRange(i + 2, c.liquidated).setValue('YES'); }
          else if (mark) { sh.getRange(i + 2, c.status).setValue(mark); if (r.cvNo) sh.getRange(i + 2, c.cv).setValue(Number(r.cvNo)); }
          return;
        }
      } catch (e) { console.error(e); }
    }
  };
  return store;
}

var LOGO_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAHAAAABwCAMAAADxPgR5AAAAwFBMVEUDo7n+/v4AnbRRvMfP7O2W1ds3ssFvx88mrLy34uWo3OHc8fEzsL5bwMqDztWj2t4rrsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8eCh1AAAAQHRSTlP//////////////////////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfoFaKgAAAqlJREFUeNrtmuly6yAMhVkEEnhJ3/9pr+3WS1w7QYJypx3Or0w84y+AhA8nVqqpqampqakpUSZB5VhKkU8RqQJUo6wDnaguIuUhDTnNVLQ5SNQCRSVFUtAidbJBGuq0VCghks6QhAg5QO3ZE/rI4mng8qzOlDM1J3QW1R0gc4gm5gM1a0YL8DSj/UvMqNYjA4glgIEBdCWAjFb8pcDurwABQpwUAnQ/PKUQcfC0W7rpU2/RhU7Qh2+B4LBXF95w+cZjBA2cx/4bYOfsa0M4XSSWsXkJDCdaCSf8Auj6w40Xj2wtLhqsV1InfAt0u8+dp204e+RpaUX2+wYY/I5T/s6Qw+jZxvQS2A0HB4kvHUHgGtMroNt+tvHv25RpEy+A2x0MxbIb9yUQerOunSv9pLgCwm4FEt1c3pSG7ULqpu6yimblmT7VrMasPgxsZxWyGj+wjdVDsrltxQFsnpNmCVHGQ+lDw5je6Y6YPMiKFAwRs17W/c8olQdmDs8gdGAziEn9B7gN77PILa9ojnIM3L4/sM4WjyekofH1IGefs/5SFPrS8VvkdhfbBKTNVRx3dyYwfrd+FsPZw4Qnx2joIXbesPuyJ5dLdsDRzZpsGqmjOTwngTzgV4WPeG6om0h22SfkZ4sYzdrwkGD8putDyHrqIx0bMKBXt8Z6meZHiTBqutd4dLhenU4v5nNNbzuGD+xPxjREROv9vMPSh5+qxwUoGLcpI8xnxflebnbCHqGuC8wPFnjAAukX/MAzsBywRNrGApKuCywS0ELVivkf8aWrDbS1E2FOzfi6M1qk7XVfdyPlnrqp5goWKRv+sS1vFQXH0ow/ZKV/yUJd3iThDr7lZHxfioJBZp181ywjneasynw3wqjepkqeefNfbSn7gktTU1NTU9Nf1z96Nx0G/IB3/gAAAABJRU5ErkJggg==';
function sendLetter(m) {
  m.name = 'Ikthus App'; m.inlineImages = { logo: Utilities.newBlob(Utilities.base64Decode(LOGO_PNG), 'image/png', 'ikthus.png') }; MailApp.sendEmail(m);
}
/* The look of every email: logo, heading, message, and a button or the code. */
function letter(title, lines, extra, foot) {
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  // The hidden first line is what the inbox shows beside the subject.
  return '<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:#eef4f5">' + esc(lines.join(' ').slice(0, 140)) + new Array(60).join('&#8199;&#65279;') + '</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef4f5;font-family:Arial,Helvetica,sans-serif;color:#10323a"><tr><td align="center" style="padding:28px 12px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #d5e2e5;border-radius:14px">' +
    '<tr><td style="padding:22px 28px;border-bottom:3px solid #03a3b9"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td><img src="cid:logo" width="48" height="48" alt="Ikthus" style="display:block;border:0;border-radius:10px"></td><td style="padding-left:14px"><div style="font-size:19px;font-weight:bold;color:#055a69">Ikthus Dumaguete</div><div style="font-size:13px;color:#53707a;padding-top:2px">Ikthus App</div></td></tr></table></td></tr>' +
    '<tr><td style="padding:26px 28px 28px;font-size:15px;line-height:1.55"><div style="font-size:20px;line-height:1.35;font-weight:bold;padding-bottom:12px">' + esc(title) + '</div>' + lines.map(function (l) { return '<p style="margin:0 0 9px">' + esc(l).replace(/\n/g, '<br>') + '</p>'; }).join('') + '<div style="padding-top:16px">' + extra + '</div></td></tr>' +
    '<tr><td style="padding:14px 28px;border-top:1px solid #d5e2e5;font-size:12px;line-height:1.5;color:#53707a">' + esc(foot) + '</td></tr></table></td></tr></table>';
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
  var book = reportFor(e.date.slice(0, 7)), name = book.name; if (!book.ss) return { ok: false, message: book.message };
  var ss = book.ss, spots = book.sheets.map(stepThree).filter(Boolean), i;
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
  return { ok: true, message: name + (book.sheets.length > 1 ? ', ' + sh.getName() : '') + ', row ' + row };
}
/* Takes a released request out of Step 3 again and closes the gap. */
function unwriteReport(e) {
  var book = reportFor(e.date.slice(0, 7)); if (!book.ss) return { ok: true };
  var hits = []; book.sheets.map(stepThree).filter(Boolean).forEach(function (s) { s.rows.forEach(function (r) { if (r.cv === String(e.cv)) hits.push({ s: s, row: r.row, amount: r.amount }); }); });
  if (hits.length > 1) hits = hits.filter(function (h) { return Math.abs(h.amount - e.amount) < 0.005; });
  if (!hits.length) return { ok: true }; if (hits.length > 1) return { ok: false, message: book.name + ' has CV ' + e.cv + ' more than once. Please remove the right row there first.' };
  var sh = hits[0].s.sheet, row = hits[0].row, last = hits[0].s.last, wide = Math.max.apply(null, Object.keys(hits[0].s.cols).map(function (k) { return hits[0].s.cols[k]; })), n = last - row;
  if (n > 0) {
    var below = sh.getRange(row + 1, 1, n, wide), typed = below.getFormulas().some(function (r) { return r.some(String); });
    if (!typed) { sh.getRange(row, 1, n, wide).setValues(below.getValues().map(function (r) { return r.map(function (v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }); })); row = last; }
  }
  sh.getRange(row, 1, 1, wide).clearContent(); SpreadsheetApp.flush(); return { ok: true };
}

/* Finds a month's report: its tab in "<Year> Financial Report", or its own file for 2026 and earlier. */
var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function shown(ss) { return ss.getSheets().filter(function (s) { return !s.isSheetHidden(); }); }
function reportFor(month) {
  var word = MONTH_NAMES[Number(month.slice(5)) - 1], year = month.slice(0, 4), file = newestSheetNamed(year + ' Financial Report'), ss = file && SpreadsheetApp.openById(file.getId()), tab = ss && ss.getSheetByName(word + ' ' + year);
  if (tab) return { ss: ss, sheets: [tab], name: year + ' Financial Report, ' + word, url: file.getUrl() + '#gid=' + tab.getSheetId() };
  var name = word + ' ' + year + ' Financial Report'; file = newestSheetNamed(name); ss = file && SpreadsheetApp.openById(file.getId());
  if (!file) { // one 2026 file was named without its year
    file = newestSheetNamed(word + ' Financial Report'); ss = file && SpreadsheetApp.openById(file.getId());
    if (ss && !shown(ss).some(function (s) { return s.getRange(1, 1, 60, 2).getValues().some(function (r) { return r.some(function (v) { return isDate(v) && Utilities.formatDate(v, ss.getSpreadsheetTimeZone(), 'yyyy-MM') === month; }); }); })) file = null;
  }
  return file ? { ss: ss, sheets: shown(ss), name: name, url: file.getUrl() } : { name: name, message: 'There is no report for ' + word + ' ' + year + ' in Drive yet.' };
}

/* Tithes go into Step 2, in the month they were counted. The description names the Sunday, as in the 2026 reports. */
function titheText(e) { return 'T&O Weekly Cash count (' + e.center + ')  -  ' + IkthusCore.md(e.sunday); }
function stepTwo(sh) {
  var rows = Math.min(sh.getLastRow(), 60), v = rows ? sh.getRange(1, 1, rows, 8).getValues() : [], i, head = -1, c = {};
  for (i = 0; i < v.length && head < 0; i++) { var h = v[i].map(function (x) { return String(x).trim().toUpperCase().replace(/\s+/g, ' '); }); if (h.indexOf('NO OF ENVELOPES') >= 0 && h.indexOf('ACCOUNT') >= 0) { head = i; c = { date: h.indexOf('DATE') + 1, account: h.indexOf('ACCOUNT') + 1, description: h.indexOf('ACCOUNT') + 2, envelopes: h.indexOf('NO OF ENVELOPES') + 1, amount: h.indexOf('AMOUNT') + 1, fund: h.indexOf('DESIGNATED FUNDS') + 1 }; } }
  if (head < 0) return null;
  var f = sh.getRange(1, c.amount, rows, 1).getFormulas(), end = -1; for (i = head + 1; i < rows; i++) if (/^=\s*SUM/i.test(f[i][0])) { end = i; break; }
  if (end < 0) return null;
  var last = head, at = {}, list = [], gap = 0; for (i = head + 1; i < end; i++) { list.push({ row: i + 1, date: isDate(v[i][c.date - 1]) ? Utilities.formatDate(v[i][c.date - 1], sh.getParent().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '', text: plain(v[i][c.description - 1]), amount: Number(v[i][c.amount - 1]) }); if (['date', 'account', 'description', 'envelopes', 'amount'].some(function (k) { return String(v[i][c[k] - 1]).trim() !== ''; })) last = i; else if (!gap) gap = i + 1; at[plain(v[i][c.description - 1])] = { row: i + 1, amount: Number(v[i][c.amount - 1]) }; }
  return { sheet: sh, cols: c, at: at, rows: list, free: last + 1 < end ? last + 2 : gap };
}
function plain(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }
/* Writes, corrects or removes one count. "before" is what the app wrote earlier, if anything. */
function writeTithes(e, before) {
  if (before && (!e || before.countedOn.slice(0, 7) !== e.countedOn.slice(0, 7))) { var gone = clearTithes(before); if (!gone.ok) return gone; before = null; if (!e) return gone; }
  var book = reportFor(e.countedOn.slice(0, 7)); if (!book.ss) return { ok: false, message: book.message };
  var spot = book.sheets.map(stepTwo).filter(Boolean).pop(); if (!spot) return { ok: false, message: 'Step 2 was not found in ' + book.name + '.' };
  var sh = spot.sheet, c = spot.cols, text = titheText(e), old = spot.at[plain(text)], row = old ? old.row : spot.free;
  if (old && !before && old.amount && Math.abs(old.amount - e.amount) > 0.004) return { ok: false, message: book.name + ' already has ' + text + ' typed with a different amount (' + old.amount + '). Please correct one of them.' };
  if (!row) return { ok: false, message: 'Step 2 of ' + book.name + ' is full.' };
  try {
    sh.getRange(row, c.date).setValue(Utilities.parseDate(e.countedOn, book.ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'));
    sh.getRange(row, c.account).setValue(allowed(sh.getRange(row, c.account), 'Tithes and Offering'));
    if (!old) sh.getRange(row, c.description).setValue(text);
    sh.getRange(row, c.envelopes).setValue(e.envelopes); sh.getRange(row, c.amount).setValue(e.amount);
    sh.getRange(row, c.fund).setValue(allowed(sh.getRange(row, c.fund), 'General Fund'));
    SpreadsheetApp.flush();
  } catch (err) {
    if (!old) ['date', 'account', 'description', 'envelopes', 'amount', 'fund'].forEach(function (k) { try { sh.getRange(row, c[k]).clearContent(); } catch (x) {} });
    console.error(err); return { ok: false, message: book.name + ' did not accept the count: ' + err.message };
  }
  var note = ''; try { if (e.cash) { if (!fillCash(sh, e, /#gid=/.test(book.url))) note = '. The bills could not be filled in, because there is no empty cash count table'; } else if (before && before.cash) emptyCash(sh, before); SpreadsheetApp.flush(); } catch (err) { console.error(err.stack || err); note = '. The bills could not be filled in'; }
  return { ok: true, message: book.name + ', row ' + row + note };
}

/* Other money in, in Step 2 of the month it was received. A row the app wrote is found again by its date, description and amount. */
function writeIncome(e, before) {
  var part = ['date', 'account', 'description', 'envelopes', 'amount', 'fund'], old = null;
  if (before) {
    var was = reportFor(before.date.slice(0, 7)); if (was.ss) was.sheets.map(stepTwo).filter(Boolean).forEach(function (s) { s.rows.forEach(function (r) { if (!old && r.date === before.date && r.text === plain(before.description) && Math.abs(r.amount - before.amount) < 0.005) old = { s: s, row: r.row }; }); });
    if (!old && was.ss) return { ok: false, message: 'The row for "' + before.description + '" was changed by hand in ' + was.name + '. Please correct it there first.' };
  }
  var drop = function () { if (old) { part.forEach(function (k) { old.s.sheet.getRange(old.row, old.s.cols[k]).clearContent(); }); SpreadsheetApp.flush(); } };
  if (!e) { drop(); return { ok: true, message: '' }; }
  var book = reportFor(e.date.slice(0, 7)); if (!book.ss) return { ok: false, message: book.message };
  var same = old && before.date.slice(0, 7) === e.date.slice(0, 7), spot = same ? old.s : book.sheets.map(stepTwo).filter(Boolean).pop(); if (!spot) return { ok: false, message: 'Step 2 was not found in ' + book.name + '.' };
  var sh = spot.sheet, c = spot.cols, row = same ? old.row : spot.free; if (!row) return { ok: false, message: 'Step 2 of ' + book.name + ' is full.' };
  try {
    sh.getRange(row, c.date).setValue(Utilities.parseDate(e.date, book.ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd')); sh.getRange(row, c.account).setValue(allowed(sh.getRange(row, c.account), e.account));
    sh.getRange(row, c.description).setValue(/^[=+\-@]/.test(e.description) ? "'" + e.description : e.description); sh.getRange(row, c.amount).setValue(e.amount); sh.getRange(row, c.fund).setValue(allowed(sh.getRange(row, c.fund), e.fund)); SpreadsheetApp.flush();
  } catch (err) {
    if (!same) part.forEach(function (k) { try { sh.getRange(row, c[k]).clearContent(); } catch (x) {} });
    console.error(err); return { ok: false, message: book.name + ' did not accept the entry: ' + err.message };
  }
  if (!same) drop();
  return { ok: true, message: book.name + ', row ' + row };
}

/* The cash count tables on the right of the report: a title, a header, twelve bills and coins, and a total. */
function cashTables(sh) {
  var rows = Math.min(sh.getLastRow(), 300), v = rows > 14 ? sh.getRange(1, 15, rows, 19).getDisplayValues() : [], out = [];
  for (var i = 0; i < v.length - 13; i++) for (var j = 0; j < 17; j++) {
    var m = /^T&O Weekly Cash count\s*\((South|North)\)\s*(.*)$/i.exec(v[i][j].trim()); if (!m || v[i + 1][j].trim() !== 'Denomination') continue;
    var at = {}, used = false; for (var k = i + 2; k < Math.min(v.length, i + 15); k++) { var d = Number(v[k][j].replace(/[^\d.]/g, '')); if (!v[k][j].trim() || !d) break; at[d] = k + 1; if (Number(v[k][j + 1].replace(/,/g, ''))) used = true; }
    out.push({ row: i + 1, col: j + 15, center: m[1].toLowerCase(), day: plain(m[2]), extra: /extra/i.test(m[2]), at: at, used: used });
  }
  return out;
}
function setCash(sh, t, cash) { Object.keys(t.at).forEach(function (d) { var c = sh.getRange(t.at[d], t.col + 1); if (cash && cash[d]) c.setValue(cash[d]); else c.clearContent(); }); }
function cashFor(sh, e) { var day = plain(IkthusCore.md(e.sunday)); return cashTables(sh).filter(function (t) { return t.center === e.center.toLowerCase() && t.day === day; })[0]; }
/* A Sunday of this month has its own table. A late Sunday takes an extra table, and one is added below the others when none is left. */
function fillCash(sh, e, mayAdd) {
  var t = cashFor(sh, e), side = e.center.toLowerCase(), find = function () { return cashTables(sh).filter(function (x) { return x.center === side && x.extra && !x.used; })[0]; };
  if (!t) {
    t = find(); if (!t && mayAdd) { addCashTables(sh); t = find(); }
    if (!t) return false; sh.getRange(t.row, t.col).setValue('T&O Weekly Cash count (' + e.center + ') ' + IkthusCore.md(e.sunday));
  }
  setCash(sh, t, e.cash); return true;
}
function emptyCash(sh, e) {
  var t = cashFor(sh, e); if (!t) return; setCash(sh, t, null);
  if (e.sunday.slice(0, 7) !== e.countedOn.slice(0, 7)) sh.getRange(t.row, t.col).setValue('T&O Weekly Cash count (' + e.center + ') (extra)');
}
function addCashTables(sh) {
  var last = Math.max.apply(null, cashTables(sh).map(function (t) { return t.row; })), row = last + 16; if (sh.getMaxRows() < row + 20) sh.insertRowsAfter(sh.getMaxRows(), row + 20 - sh.getMaxRows());
  while (sh.getRange(row, 27, 15, 7).getDisplayValues().some(function (r) { return r.join('').trim(); })) row += 16;
  sh.getRange(row, 27, 15, 7).breakApart(); sh.getRange('AA52:AG66').copyTo(sh.getRange(row, 27)); sh.getRange(row + 2, 28, 12, 1).clearContent(); sh.getRange(row + 2, 32, 12, 1).clearContent();
  sh.getRange(row, 27).setValue('T&O Weekly Cash count (South) (extra)'); sh.getRange(row, 31).setValue('T&O Weekly Cash count (North) (extra)'); SpreadsheetApp.flush();
}
function clearTithes(e) {
  var book = reportFor(e.countedOn.slice(0, 7)); if (!book.ss) return { ok: true, message: '' };
  if (e.cash) try { book.sheets.forEach(function (sh) { emptyCash(sh, e); }); } catch (err) { console.error(err.stack || err); }
  book.sheets.map(stepTwo).filter(Boolean).forEach(function (s) { var old = s.at[plain(titheText(e))]; if (old) ['date', 'account', 'description', 'envelopes', 'amount', 'fund'].forEach(function (k) { s.sheet.getRange(old.row, s.cols[k]).clearContent(); }); });
  SpreadsheetApp.flush(); return { ok: true, message: '' };
}

/* One file a year, with a tab for each month. Each month begins with what the month before it ended with. */
var ENDS = [['J4', 'J7'], ['M4', 'M7'], ['J12', 'J15'], ['M12', 'M15'], ['J19', 'J22'], ['M19', 'M22'], ['J27', 'J30'], ['M27', 'M30'], ['J35', 'J38'], ['M35', 'M38'], ['J43', 'J46'], ['M43', 'M46']];
var FUND_COUNTS = ['P20:P31', 'T20:T31', 'X20:X31', 'P36:P44', 'T36:T44', 'X36:X44', 'P52:P54', 'T52:T54', 'X52:X54', 'P62:P73', 'T62:T73']; // quantity of each bill, fund by fund
var SUNDAY_COUNTS = ['P5:P16', 'T5:T16', 'X5:X16', 'AB5:AB16', 'AF5:AF16', 'AB20:AB31', 'AF20:AF31', 'AB37:AB48', 'AF37:AF48', 'AB54:AB65', 'AF54:AF65'];
var SUNDAY_TITLES = [['O3', 'S3'], ['AA3', 'AE3'], ['AA18', 'AE18'], ['AA35', 'AE35'], ['AA52', 'AE52']];
function prepareYear(year) {
  var name = year + ' Financial Report', ready = newestSheetNamed(name), ss, first, i;
  if (ready) return ready;
  first = newestSheetNamed('January ' + year + ' Financial Report');
  if (first) { ss = SpreadsheetApp.openById(first.getId()); buildMonths(ss, year); ss.rename(name); return first; }
  var past = newestSheetNamed((year - 1) + ' Financial Report'); if (!past) return null;
  var copy = nextYear(past, year); copy.rename(name); carryOver(year); return newestSheetNamed(name);
}
// Next year is a copy of this year's file, emptied. It gets its real name only once it is complete.
function nextYear(past, year) {
  var copy = past.makeCopy('(being prepared) ' + year + ' Financial Report'), ss = SpreadsheetApp.openById(copy.getId()), i;
  for (i = 0; i < 12; i++) { var sh = ss.getSheetByName(MONTH_NAMES[i] + ' ' + (year - 1)); sh.setName(MONTH_NAMES[i] + ' ' + year); emptyMonth(sh, year + '-' + ('0' + (i + 1)).slice(-2)); if (i) followMonth(sh, "'" + MONTH_NAMES[i - 1] + ' ' + year + "'!"); }
  var jan = ss.getSheetByName('January ' + year), dec = SpreadsheetApp.openById(past.getId()).getSheetByName('December ' + (year - 1));
  FUND_COUNTS.forEach(function (r) { jan.getRange(r).setValues(dec.getRange(r).getValues()); }); ENDS.forEach(function (e) { jan.getRange(e[0]).setValue(dec.getRange(e[1]).getValue()); });
  SpreadsheetApp.flush(); return ss;
}
function buildMonths(ss, year) {
  var jan = ss.getSheetByName('January ' + year), i, m, sh, before; if (!jan) throw new Error('No January tab');
  moreRows(jan); sundayTitles(jan, year + '-01');
  for (i = 1; i < 12; i++) {
    m = MONTH_NAMES[i] + ' ' + year; if (ss.getSheetByName(m)) continue;
    before = "'" + MONTH_NAMES[i - 1] + ' ' + year + "'!"; sh = jan.copyTo(ss); emptyMonth(sh, year + '-' + ('0' + (i + 1)).slice(-2));
    sh.getRange('I3:M50').clearNote(); followMonth(sh, before);
    sh.setName(m); SpreadsheetApp.flush();
  }
}
function followMonth(sh, before) {
  ENDS.forEach(function (e) { sh.getRange(e[0]).setFormula('=' + before + e[1]); });
  // Fund cash counts repeat last month's until someone counts again and types over them.
  FUND_COUNTS.forEach(function (r) { var g = sh.getRange(r), row = g.getRow(), col = r.replace(/\d.*/, ''), f = []; for (var k = 0; k < g.getNumRows(); k++) f.push(['=N(' + before + col + (row + k) + ')']); g.setFormulas(f); });
}
function emptyMonth(sh, month) {
  sh.getRange('A4:G27').clearContent(); sh.getRange('A32:G73').clearContent(); SUNDAY_COUNTS.forEach(function (r) { sh.getRange(r).clearContent(); });
  cashTables(sh).filter(function (t) { return t.row > 52; }).forEach(function (t) { setCash(sh, t, null); sh.getRange(t.row, t.col).setValue('T&O Weekly Cash count (' + (t.center === 'south' ? 'South' : 'North') + ') (extra)'); }); sundayTitles(sh, month);
}
function sundayTitles(sh, month) {
  var days = IkthusCore.sundays(month);
  SUNDAY_TITLES.forEach(function (p, i) { ['South', 'North'].forEach(function (c, k) { sh.getRange(p[k]).setValue('T&O Weekly Cash count (' + c + ')' + (days[i] ? ' ' + IkthusCore.md(days[i]) : ' (extra)')); }); });
  sh.getRange('C1').setValue(month.slice(5) + '/' + days.map(function (d) { return d.slice(8); }).join(', ') + '/' + month.slice(0, 4)); sh.getRange('A2').setValue('Cash Inflow'); sh.getRange('D3').setValue('Description');
}
/* Five Sundays at two centers, late counts, online tithes and returns do not fit in 14 rows, so Step 2 gets 24 and Step 3 gets 42. */
function moreRows(sh) {
  if (!/^=\s*SUM/i.test(sh.getRange('F18').getFormula())) return; // already done
  if (sh.getRange('A59:G76').getDisplayValues().concat(sh.getRange('A14:F17').getDisplayValues(), sh.getRange('A56:F57').getDisplayValues()).some(function (r) { return r.join('').trim(); })) throw new Error('January has entries where the new rows go');
  sh.getRange('A18:G58').moveTo(sh.getRange('A28')); sh.getRange('A14:G14').copyTo(sh.getRange('A15:G27')); // rows with the income dropdown
  sh.getRange('A68:G68').moveTo(sh.getRange('A74')); sh.getRange('A66:G66').copyTo(sh.getRange('A67:G73')); SpreadsheetApp.flush();
  sh.getRange('F28').setFormula('=SUM(F4:F27)'); sh.getRange('F74').setFormula('=SUM(F32:F73)');
  var f = sh.getRange('I3:M50').getFormulas(); f.forEach(function (r, i) { r.forEach(function (x, j) {
    var y = x.replace(/\$([FG])\$4:\$\1\$\d+/g, '$$$1$$4:$$$1$$27').replace(/\$([FG])\$(?:22|32):\$\1\$\d+/g, '$$$1$$32:$$$1$$73'); if (x && y !== x) sh.getRange(3 + i, 9 + j).setFormula(y); }); });
  sh.getRange('J48').setFormula('=J46-J47'); sh.getRange('M48').setFormula('=M46-M47');
}
/* January begins with December's ending balances. It keeps following December until someone types another amount in January. */
function carryOver(year) {
  var to = reportFor(year + '-01'), from = reportFor((year - 1) + '-12'); if (!to.ss || !from.ss || to.sheets.length !== 1) return;
  var jan = to.sheets[0], dec = from.sheets[from.sheets.length - 1], st = googleStore(), key = 'carried' + year, was = JSON.parse(st.setting(key) || '{}'), now = {}, fresh = !st.setting(key);
  if (!/^ending/i.test(String(dec.getRange('I7').getValue()).trim())) return;
  ENDS.forEach(function (e) {
    var cell = jan.getRange(e[0]), have = Math.round(Number(cell.getValue()) * 100) / 100, end = Math.round(Number(dec.getRange(e[1]).getValue()) * 100) / 100;
    if (fresh && have && have !== end) { now[e[0]] = 'typed'; return; }
    if (!fresh && was[e[0]] !== have) { now[e[0]] = 'typed'; return; }
    if (have !== end || cell.getFormula()) cell.setValue(end); now[e[0]] = end;
  });
  if (JSON.stringify(now) !== JSON.stringify(was)) st.setSetting(key, JSON.stringify(now));
}

/* Reads one month's report: money in and out without transfers and bank movements, and what each fund has left. */
function readReport(month) {
  var book = reportFor(month), name = book.name; if (!book.ss) return { ok: false, message: book.message };
  var tabs = book.sheets.map(readTab).filter(Boolean);
  if (!tabs.length) return { ok: false, message: 'The tables in ' + name + ' could not be read.' };
  var add = function (key) { var by = {}; tabs.forEach(function (t) { t[key].forEach(function (x) { by[x[0]] = (by[x[0]] || 0) + x[1]; }); }); return Object.keys(by).map(function (k) { return { name: k, amount: Math.round(by[k] * 100) / 100 }; }).sort(function (a, b) { return b.amount - a.amount; }); };
  var inBy = add('income'), outBy = add('spent'), funds = tabs[tabs.length - 1].funds, sum = function (l, k) { return Math.round(l.reduce(function (a, x) { return a + x[k]; }, 0) * 100) / 100; };
  var gen = funds.filter(function (f) { return /^general fund/i.test(f.name); })[0];
  return { ok: true, name: name, url: book.url, money_in: sum(inBy, 'amount'), money_out: sum(outBy, 'amount'), inBy: inBy, outBy: outBy, funds: funds, general: gen ? gen.end : null, remaining: sum(funds, 'end') };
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
  var last = head, cvs = [], list = [], sums = sh.getRange(1, cols.amount, rows, 1).getValues();
  for (i = head + 1; i < end; i++) {
    if (v[i][cols.cv - 1]) { cvs.push(v[i][cols.cv - 1].trim()); list.push({ row: i + 1, cv: v[i][cols.cv - 1].trim(), amount: Number(sums[i][0]) }); }
    if (['date', 'cv', 'account', 'description', 'amount'].some(function (k) { return v[i][cols[k] - 1].trim(); })) last = i;
  }
  return { sheet: sh, cols: cols, cvs: cvs, rows: list, last: last + 1, free: last + 1 < end ? last + 2 : 0 };
}
