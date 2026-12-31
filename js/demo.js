/* A pretend backend for trying the app. Nothing here is real or saved. */
var IkthusDemo = (function () {
  'use strict';
  function makeStore(opts) {
    opts = opts || {};
    var t = { People: [], Requests: [], Log: [], Sessions: [] }, cache = {}, set = {}, files = {}, n = 0, mails = [], report = [], marks = [];
    var today = opts.today || new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
    var store = {
      mails: mails, report: report, marks: marks, tables: t, reportFull: false,
      lock: function (f) { return f(); },
      list: function (k) { return t[k].map(function (r) { return Object.assign({}, r); }); },
      insert: function (k, o) { t[k].push(Object.assign({}, o)); },
      update: function (k, id, c) { Object.assign(t[k].filter(function (r) { return r.id === id; })[0], c); },
      remove: function (k, id) { t[k] = t[k].filter(function (r) { return r.id !== id; }); },
      now: function () { return new Date().toISOString(); }, time: function () { return Date.now(); }, today: function () { return store.day || today; },
      uid: function () { return 'u' + (++n); }, token: function () { return 'token-' + (++n); }, code: function () { return '123456'; }, hash: function (s) { return 'h:' + s; },
      setting: function (k) { return set[k]; }, setSetting: function (k, v) { set[k] = v; },
      cacheGet: function (k) { return cache[k]; }, cachePut: function (k, v) { cache[k] = v; }, cacheRemove: function (k) { delete cache[k]; },
      mail: function (to, s, l) { mails.push({ to: to, subject: s, lines: l }); }, sendCode: function (to) { mails.push({ to: [to], subject: 'code' }); },
      saveFile: function (f) { var id = 'f' + (++n); files[id] = f; return { id: id, name: f.name }; }, readFile: function (id) { return files[id]; },
      writeReport: function (e) { if (store.reportFull) return { ok: false, message: 'Step 3 of the report is full.' }; report.push(e); return { ok: true, message: 'Demo report' }; },
      markSource: function (r, s) { if (r.source) marks.push([r.source, s, r.cvNo]); },
      formRows: function () { return store.form || []; }
    };
    return store;
  }
  function start() {
    var s = makeStore(), core = IkthusCore.create(s), ppl = [
      ['requester@demo', 'Sample Requester', ''], ['approver@demo', 'Governance Approver', 'approver'], ['finance@demo', 'Finance Officer', 'finance'], ['admin@demo', 'App Admin', 'admin']];
    ppl.forEach(function (p, i) { s.insert('People', { id: 'p' + i, email: p[0], name: p[1], roles: p[2] }); s.insert('Sessions', { id: s.hash(p[0]), email: p[0], expires: '9e15' }); });
    s.setSetting('preparedBy', 'FINANCE OFFICER'); s.setSetting('nextCvYear', s.today().slice(0, 4)); s.setSetting('nextCv', '327');
    s.form = [{ source: 'CURRENT!183', name: 'Sample Member', email: 'member@demo', ministry: 'iSwaat', accountType: 'Worship Services', description: 'Refreshments', type: 'Cash Advance', center: 'Ikthus North (Citymall)', amount: '999', activityDate: s.today(), receipts: '' }];
    var add = function (side, area, unit, kind, type, center, payee, d, a) {
      core.handle('submit', { side: side, area: area, unit: unit, kind: kind, type: type, center: center, payee: payee, description: d, amount: a, activityDate: s.today(), files: type === 'Reimbursement' ? [{ name: 'receipt.png', mime: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' }] : [] }, 'requester@demo');
      return s.tables.Requests[s.tables.Requests.length - 1].id;
    };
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
    return { store: s, call: function (action, payload, token) { return core.handle(action, payload, token); } };
  }
  return { start: start, makeStore: makeStore };
})();
if (typeof module !== 'undefined') module.exports = IkthusDemo;
