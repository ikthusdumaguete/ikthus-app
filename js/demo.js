/* A pretend backend for trying the app. Nothing here is real or saved. */
var IkthusDemo = (function () {
  'use strict';
  function makeStore(opts) {
    opts = opts || {};
    var t = { People: [], Requests: [], Log: [], Sessions: [], Automatic: [], Bills: [], BillMonths: [], Months: [], Messages: [], Tithes: [], Income: [] }, cache = {}, set = {}, files = {}, n = 0, mails = [], report = [], marks = [];
    var today = opts.today || new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
    var store = {
      mails: mails, report: report, marks: marks, tables: t, reportFull: false,
      lock: function (f) { return f(); },
      list: function (k) { return t[k].map(function (r) { return Object.assign({}, r); }); },
      insert: function (k, o) { t[k].push(Object.assign({}, o)); },
      update: function (k, id, c) { Object.assign(t[k].filter(function (r) { return r.id === id; })[0], c); },
      remove: function (k, id) { t[k] = t[k].filter(function (r) { return r.id !== id; }); },
      now: function () { return new Date().toISOString(); }, time: function () { return Date.now(); }, today: function () { return store.day || today; },
      uid: function () { return 'u' + (++n); }, token: function () { return 'token-' + (++n); }, code: function () { return '123456'; }, hash: function (s) { var a = 5381, b = 52711; for (var i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 2654435761); b = Math.imul(b ^ s.charCodeAt(i), 1597334677); } return 'h' + (a >>> 0).toString(36) + (b >>> 0).toString(36); },
      setting: function (k) { return set[k]; }, setSetting: function (k, v) { set[k] = v; },
      cacheGet: function (k) { return cache[k]; }, cachePut: function (k, v) { cache[k] = v; }, cacheRemove: function (k) { delete cache[k]; },
      mail: function (to, s, l, id) { mails.push({ to: to, subject: s, lines: l, id: id }); }, sendCode: function (to) { mails.push({ to: [to], subject: 'code' }); },
      saveFile: function (f) { var id = 'f' + (++n); files[id] = f; return { id: id, name: f.name }; }, readFile: function (id) { return files[id]; },
      writeReport: function (e) { if (store.reportFull) return { ok: false, message: 'Step 3 of the report is full.' }; report.push(e); return { ok: true, message: 'Demo report' }; },
      unwriteReport: function (e) { var i = report.findIndex(function (x) { return String(x.cv) === String(e.cv); }); if (i >= 0) report.splice(i, 1); return { ok: true }; }, trashFile: function (id) { delete files[id]; }, files: files,
      markSource: function (r, s) { if (r.source) marks.push([r.source, s, r.cvNo]); },
      writeIncome: function (e, before) { if (store.reportFull) return { ok: false, message: 'Step 2 is full.' }; if (before) { var i = store.other.findIndex(function (x) { return JSON.stringify(x) === JSON.stringify(before); }); if (i < 0) return { ok: false, message: 'Row not found.' }; store.other.splice(i, 1); } if (e) store.other.push(e); return { ok: true, message: 'Demo report' }; }, other: [],
      writeTithes: function (e, before) { if (store.reportFull) return { ok: false, message: 'Step 2 is full.' }; if (before) store.income = store.income.filter(function (x) { return x.sunday !== before.sunday || x.center !== before.center; }); if (e) store.income.push(e); return { ok: true, message: 'Demo report' }; }, income: [],
      readReport: function (m) {
        if (store.noReport) return { ok: false, message: 'There is no report for this month yet.' };
        var out = report.filter(function (e) { return e.date.slice(0, 7) === m; }).reduce(function (a, e) { return a + e.amount; }, 0), k = Number(m.slice(5)), inn = 90000 + k * 7300, old = 60000 + k * 5100;
        return { ok: true, name: 'Demo report', money_in: inn, money_out: old + out, general: 95000 + inn - old - out, remaining: 160500 + inn - old - out, funds: [{ name: 'General Fund', end: 95000 + inn - old - out }, { name: 'Missions', end: 16500 }, { name: 'Church Equipments', end: 38000 }, { name: 'Reserves', end: 11000 }], inBy: [{ name: 'Tithes and Offering', amount: inn }], outBy: [['General | Rental Expense', .27], ['General | Utilities Expense', .08], ['Personnel | Love Gift Expense', .22], ['Personnel | Rental Allowance', .06], ['Worship | Rental Expense', .13], ['Worship | Supplies and Material Expenses', .04], ['Ministry | Subsistence Expenses', .06], ['Discipleship | Supplies and Material Expenses', .05], ['Missional | Special Offering', .03], ['Special Events', .06]].map(function (x) { return { name: x[0], amount: Math.round((old + out) * x[1]) }; }) };
      },
      formRows: function () { return store.form || []; }
    };
    return store;
  }
  function start() {
    var s = makeStore(), core = IkthusCore.create(s), ppl = [
      ['requester@demo', 'Sample Requester', ''], ['approver@demo', 'Governance Approver', 'approver'], ['finance@demo', 'Finance Officer', 'finance'], ['admin@demo', 'App Admin', 'admin']];
    ppl.forEach(function (p, i) { s.insert('People', { id: 'p' + i, email: p[0], name: p[1], roles: p[2] }); s.insert('Sessions', { id: s.hash(p[0]), email: p[0], expires: '9e15' }); });
    [['Gasoline allowance', '2000', 'week', 'gasoline'], ['Housing allowance', '9000', 'month', 'housing'], ['Marketplace rental', '40000', 'month', 'marketplace rental'], ['Cinema rental', '11000', 'sunday', 'cinema'], ['Storage rental', '2500', 'month', 'storage']].forEach(function (b, i) { s.insert('Bills', { id: 'bill' + i, name: b[0], amount: b[1], per: b[2], words: b[3], active: 'yes' }); });
    var sun = new Date(s.today() + 'T00:00:00Z'); sun.setUTCDate(sun.getUTCDate() - sun.getUTCDay()); var wk = function (n) { var x = new Date(sun); x.setUTCDate(x.getUTCDate() - 7 * n); return x.toISOString().slice(0, 10); }; s.setSetting('tithesFrom', wk(4));
    s.setSetting('billsFrom', s.today().slice(0, 7)); s.setSetting('preparedBy', 'FINANCE OFFICER'); s.setSetting('nextCv', '327');
    s.form = [{ source: 'CURRENT!183', sent: '2026-01-01', name: 'Sample Member', email: 'member@demo', ministry: 'iSwaat', accountType: 'Worship Services', description: 'Refreshments', type: 'Cash Advance', center: 'Ikthus North (Citymall)', amount: '999', activityDate: s.today(), receipts: '' }];
    var add = function (side, area, unit, kind, type, center, payee, d, a) {
      core.handle('submit', { side: side, area: area, unit: unit, kind: kind, type: type, center: center, payee: payee, description: d, amount: a, activityDate: s.today(), files: type === 'Reimbursement' ? [{ name: 'receipt.png', mime: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' }] : [] }, 'requester@demo');
      return s.tables.Requests[s.tables.Requests.length - 1].id;
    };
    [["Pastor's Lovegift", 'SAMPLE PASTOR', '6000', 'week', 'Administration', 'Ikthus Admin', '', 'lovegift', 'Personnel | Love Gift Expense', '3'], ['Admin Allowance', 'SAMPLE ADMIN', '1000', 'week', 'Administration', 'Ikthus Admin', '', 'lovegift', 'Personnel | Love Gift Expense', '3'], ['City Mall rental', 'SAMPLE LEADER', '6000', 'sunday', 'Operation', 'Worship', 'Worship Admin', 'rental', 'Worship | Rental Expense', '7']].forEach(function (a, i) {
      var d = new Date(s.today() + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - d.getUTCDay());
      s.insert('Automatic', { id: 'auto' + i, name: a[0], payee: a[1], amount: a[2], per: a[3], side: a[4], area: a[5], unit: a[6], kind: a[7], account: a[8], lead: a[9], fund: 'General Fund', center: 'N/A', active: 'yes', nextDate: d.toISOString().slice(0, 10) });
    });
    var N = 'Ikthus North (Citymall)', S = 'Ikthus South (Robinsons)', C = 'Ikthus Center (Marketplace)';
    var a = add('Administration', 'Rentals', '', 'rental', 'Cash Advance', C, 'Sample Leader', 'Marketplace rental for the month', 40000);
    var b = add('Administration', 'Transportation', '', 'transport', 'Cash Advance', 'N/A', 'Sample Pastor', 'Gasoline allowance, 2 weeks', 4000);
    var c = add('Operation', 'Worship', 'iSWAAT', 'food', 'Cash Advance', S, 'Sample Requester', 'Refreshments for two Sundays', 3000);
    var d = add('Operation', 'Worship', 'iKIDS', 'supplies', 'Reimbursement', N, 'Sample Teacher', 'Coloring materials and snacks', 845.5);
    var e = add('Operation', 'Evangelism', 'Outreach', 'transport', 'Cash Advance', 'N/A', 'Sample Leader', 'Van and fuel for outreach', 2500);
    add('Operation', 'Discipleship', 'PDC - LAMP Classes', 'food', 'Cash Advance', C, 'Sample Requester', 'Meals for LAMP 101', 2000);
    add('Operation', 'Worship', 'iTECH', 'repairs', 'Reimbursement', S, 'Sample Technician', 'Replacement XLR cables', 1200);
    [a, b, c, d, e].forEach(function (id) { core.handle('decide', { id: id, approve: true }, 'approver@demo'); });
    core.handle('makeVouchers', { ids: [a, b] }, 'finance@demo'); core.handle('release', { ids: [a] }, 'finance@demo');
    core.handle('message', { id: s.tables.Requests[s.tables.Requests.length - 1].id, text: 'Which room are these cables for, and how many do we need?' }, 'approver@demo');
    core.handle('saveTithes', { countedOn: wk(3), countedBy: 'Sample counters', rows: [{ sunday: wk(4), center: 'South', amount: 21400, envelopes: 52 }, { sunday: wk(4), center: 'North', amount: 9850.5, envelopes: 19 }, { sunday: wk(3), center: 'South', amount: 18250, envelopes: 47 }, { sunday: wk(3), center: 'North', amount: 12300, envelopes: 22 }] }, 'finance@demo');
    core.handle('saveTithes', { countedOn: wk(2), countedBy: 'Sample counters', rows: [{ sunday: wk(2), center: 'South', envelopes: 41, cash: { 1000: 11, 500: 8, 100: 14, 50: 5, 20: 2, 5: 2, 0.25: 1 } }] }, 'finance@demo');
    [['Tithes and Offering', 'General Fund', 'Online', 'Online tithes', 5000], ['Donations with Restrictions', 'iKids Ministry/ Kofinos Haven', 'Cash', 'Sample donation for kids chairs', 3500]].forEach(function (x) { core.handle('saveIncome', { account: x[0], fund: x[1], way: x[2], description: x[3], amount: x[4], date: wk(0) }, 'finance@demo'); });
    core.daily();
    return { store: s, call: function (action, payload, token) { return core.handle(action, payload, token); } };
  }
  return { start: start, makeStore: makeStore };
})();
if (typeof module !== 'undefined') module.exports = IkthusDemo;
