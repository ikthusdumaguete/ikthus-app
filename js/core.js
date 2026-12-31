/* Ikthus app: finance requisition rules.
   Shared by the Google backend (backend/Code.gs) and the in-browser demo, so both behave the same. */
var IkthusCore = (function () {
  'use strict';

  var ORG = {
    Operation: [
      { area: 'Worship', purpose: 'Magnification', units: ['Worship Admin', 'iWORSHIP', 'iTECH', 'iSWAAT', 'iKIDS'] },
      { area: 'Fellowship', purpose: 'Membership', units: ['Membership Admin', 'Water Baptism', 'Membership Activity'] },
      { area: 'Discipleship', purpose: 'Maturity', units: ['Maturity Admin', 'PDL Journey', 'PDC - LAMP Classes', 'dLIFE / dGROUP', 'iTIM', 'Inner Healing', 'Ikthus Way'] },
      { area: 'Ministry', purpose: 'Ministry', units: ['Ministry Admin', 'iNGEN', 'iYUPPIES', 'iCOUPLES', 'iBUSINESS', 'iLEGAL', 'iXFITS'] },
      { area: 'Evangelism', purpose: 'Mission', units: ['Mission Admin', 'Outreach', 'Evangelism Training', 'MC Training'] }
    ],
    Administration: ['Board', 'Elders Team', 'Ikthus Admin', 'Ikthus Finance', 'Rentals', 'Maintenance', 'Miscellaneous', 'Benevolent', 'Transportation']
      .map(function (a) { return { area: a, purpose: '', units: [] }; })
  };

  // Spelled exactly as in the dropdown of the monthly financial report (typos included), so the report accepts them.
  var ACCOUNTS = [
    'Worship | Rental Expense', 'Worship | Subsistence Expenses', 'Worship | Supplies and Material Expenses',
    'Missional | Subsistence Expenses', 'Missional | Supplies and Material Expenses', 'Missional | Transporation Expenses', 'Missional | Special Offering',
    'Ministry | Subsistence Expenses', 'Ministry | Supplies and Material Expenses', 'Ministry | Uniform Expense', 'Ministry | Transporation Expenses',
    'General | Rental Expense', 'General | Subsistence Expenses', 'General | Other Supplies Maintenance Expense', 'General | Utilities Expense',
    'General | Transportation Expenses', 'General | Vehicle Repairs and Maintenace',
    'Personnel | Love Gift Expense', 'Personnel | Other Personnel Expense', 'Personnel | Rental Allowance',
    'Discipleship | Subsistence Expenses', 'Discipleship | Supplies and Material Expenses', 'Discipleship | Transporation Expenses',
    'Charitable Expenses', 'Transfers', 'Meetings', 'Special Events'
  ];

  var FUNDS = ['General Fund', 'Rob Rental', 'City Mall Rental', 'Missions', 'Reserves', 'Youth Fund', 'iWorship South', 'Ikthus Ball',
    'iKids Ministry/ Kofinos Haven', 'Church Equipments', 'Market Place', 'Youth Fund/ Kofinos North', 'iWorship North', 'BDO Bank Account'];

  // Money in, spelled as in the dropdown of Step 2. Transfers and bank withdrawals only move money, so they are not here.
  var INCOME = ['Tithes and Offering', 'Donations without Restrictions', 'Donations with Restrictions', 'Returns'];
  var WAYS = ['Cash', 'Online', 'Check'];
  // The report has no balance box for these funds.
  var NO_BOX = ['BDO Bank Account', 'Ikthus Ball'];

  var CENTERS = ['Ikthus North (Citymall)', 'Ikthus South (Robinsons)', 'Ikthus Center (Marketplace)', 'N/A'];
  var TYPES = ['Cash Advance', 'Reimbursement'];

  var KINDS = {
    food: 'Food and refreshments', supplies: 'Supplies and materials', transport: 'Transportation or gas', rental: 'Rental',
    utilities: 'Utilities (electric, CUSA)', repairs: 'Repairs and equipment', vehicle: 'Vehicle repair', lovegift: 'Love gift or allowance',
    housing: 'Housing allowance', uniform: 'Uniform', event: 'Special event', offering: 'Special offering or pledge', benevolent: 'Help for a person or family', other: 'Something else'
  };

  function kindsFor(side, area) {
    if (side === 'Operation') {
      var k = ['food', 'supplies', 'transport', 'rental', 'repairs', 'event', 'lovegift'];
      if (area === 'Ministry') k.push('uniform');
      if (area === 'Evangelism') k.push('offering');
      return k.concat('other');
    }
    return {
      Rentals: ['rental', 'utilities'], Maintenance: ['repairs', 'supplies', 'vehicle', 'utilities', 'other'],
      Benevolent: ['benevolent'], Transportation: ['transport', 'vehicle'],
      Board: ['food', 'supplies', 'transport', 'other'], 'Elders Team': ['food', 'supplies', 'transport', 'lovegift', 'other']
    }[area] || ['supplies', 'food', 'utilities', 'lovegift', 'housing', 'transport', 'repairs', 'event', 'other'];
  }

  function suggestAccount(side, area, kind) {
    if (kind === 'lovegift') return 'Personnel | Love Gift Expense';
    if (kind === 'housing') return 'Personnel | Rental Allowance';
    if (kind === 'event') return 'Special Events';
    if (kind === 'utilities') return 'General | Utilities Expense';
    if (kind === 'vehicle') return 'General | Vehicle Repairs and Maintenace';
    if (kind === 'benevolent') return 'Charitable Expenses';
    if (side === 'Operation') {
      // The reports have no Fellowship account; the approved chart puts baptism and membership classes under Discipleship.
      var p = { Worship: 'Worship', Fellowship: 'Discipleship', Discipleship: 'Discipleship', Ministry: 'Ministry', Evangelism: 'Missional' }[area];
      if (kind === 'food') return p + ' | Subsistence Expenses';
      if (kind === 'transport') return p === 'Worship' ? 'General | Transportation Expenses' : p + ' | Transporation Expenses';
      if (kind === 'rental') return p === 'Worship' ? 'Worship | Rental Expense' : 'General | Rental Expense';
      if (kind === 'uniform') return 'Ministry | Uniform Expense';
      if (kind === 'offering') return 'Missional | Special Offering';
      return p + ' | Supplies and Material Expenses';
    }
    if (kind === 'rental') return 'General | Rental Expense';
    if (kind === 'transport') return 'General | Transportation Expenses';
    if (kind === 'food') return area === 'Board' || area === 'Elders Team' ? 'Meetings' : 'General | Subsistence Expenses';
    return 'General | Other Supplies Maintenance Expense';
  }

  var STATUS = { pending: 'Waiting for approval', approved: 'With Finance', voucher: 'Voucher ready', released: 'Released', declined: 'Declined', cancelled: 'Cancelled' };
  var ROLES = ['approver', 'finance', 'admin', 'reports'];
  var EDITABLE_SETTINGS = ['preparedBy', 'preparedTitle', 'requestsSheet', 'nextCv'];
  var DENOMINATIONS = [1000, 500, 200, 100, 50, 20, 10, 5, 1, 0.25, 0.1, 0.05];
  var MAX_FILE = 5 * 1024 * 1024;

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function addDays(iso, n) { var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function md(iso) { return MONTHS[Number(iso.slice(5, 7)) - 1] + ' ' + Number(iso.slice(8)); }
  function weekLabel(iso) { var end = addDays(iso, 6); return md(iso) + '-' + (end.slice(5, 7) === iso.slice(5, 7) ? Number(end.slice(8)) : md(end)); }
  /* Written the way the church's vouchers word it: "Love gift: Jan 3-9, Jan 10-16, 2027" or "Mall rental for Jan 3 & 10, 2027". */
  function describe(name, per, dates) {
    var year = (per === 'week' ? addDays(dates[dates.length - 1], 6) : dates[dates.length - 1]).slice(0, 4);
    if (per === 'week') return name + ': ' + dates.map(weekLabel).join(', ') + ', ' + year;
    var parts = dates.map(function (d, i) { return i && d.slice(0, 7) === dates[i - 1].slice(0, 7) ? String(Number(d.slice(8))) : md(d); });
    return name + ' for ' + (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' & ' + parts[parts.length - 1] : parts[0]) + ', ' + year;
  }

  /* The wording for vouchers and the report, as the church writes it: "Ikthus South: iSWAAT - Refreshments". */
  function fullDescription(r) {
    var center = (String(r.center || '').match(/^Ikthus (North|South)/) || [])[0], d = String(r.description || '');
    if (r.side !== 'Operation' || r.auto || !center) return d;
    if (/^\s*(ikthus\s+)?(north|south)\b\s*[:\-]/i.test(d)) return d; // the requester already wrote it
    var unit = r.unit || r.area, said = d.toLowerCase().indexOf(unit.toLowerCase()) === 0;
    return center + ': ' + (said ? '' : unit + ' - ') + d;
  }

  function sundays(month) { var out = [], d = month + '-01'; while (new Date(d + 'T00:00:00Z').getUTCDay() !== 0) d = addDays(d, 1); while (d.slice(0, 7) === month) { out.push(d); d = addDays(d, 7); } return out; }
  function addMonths(month, n) { var i = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + n; return Math.floor(i / 12) + '-' + ('0' + (i % 12 + 1)).slice(-2); }
  /* The month a description talks about, such as "Rental for January 2027" or "Jan 3-9". */
  function monthIn(text, near) {
    var m = String(text).toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?\b/); if (!m) return '';
    var n = ('0' + (MONTHS.map(function (x) { return x.toLowerCase(); }).indexOf(m[1]) + 1)).slice(-2), y = String(text).match(/\b20\d\d\b/);
    if (y) return y[0] + '-' + n;
    var base = Number(near.slice(0, 4)), at = Number(near.slice(0, 4)) * 12 + Number(near.slice(5, 7));
    return [base - 1, base, base + 1].map(function (v) { return [Math.abs(v * 12 + Number(n) - at), v + '-' + n]; }).sort(function (a, b) { return a[0] - b[0]; })[0][1];
  }

  /* Receipts sent through the old Google Form are links to Drive files. This returns their ids. */
  function formFiles(r) { return String(r.formReceipts || '').split(/[,\s]+/).map(function (u) { var m = /^https:\/\/drive\.google\.com\//.test(u) && u.match(/(?:[?&]id=|\/d\/)([-\w]{20,})/); return m ? m[1] : ''; }).filter(Boolean); }
  function fail(msg) { var e = new Error(msg); e.friendly = true; throw e; }
  function clean(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max || 200); }
  function money(v) {
    var n = Number(String(v == null ? '' : v).replace(/[,\s₱]/g, ''));
    if (!isFinite(n) || n <= 0) fail('Enter an amount greater than zero.');
    if (n > 10000000) fail('That amount looks too large. Please check it.');
    return Math.round(n * 100) / 100;
  }
  function peso(n) { return 'PHP ' + Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function emailOf(v) { var e = clean(v, 120).toLowerCase(); if (!/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(e)) fail('Enter a valid email address.'); return e; }

  function create(store) {
    var pub = {}, act = {};

    function rolesOf(email) {
      var p = store.list('People').filter(function (x) { return x.email === email; })[0];
      return p ? String(p.roles || '').split(',').filter(Boolean) : [];
    }
    function person(email) { return store.list('People').filter(function (x) { return x.email === email; })[0]; }
    function whoHas(role) {
      return store.list('People').filter(function (p) { return String(p.roles || '').split(',').indexOf(role) >= 0; }).map(function (p) { return p.email; });
    }
    function need(me, role) { if (me.roles.indexOf(role) < 0) fail('Your account is not allowed to do this.'); }
    function find(id) { var r = store.list('Requests').filter(function (x) { return x.id === id; })[0]; if (!r) fail('That request was not found.'); return r; }
    function log(me, id, action, note) { store.insert('Log', { id: store.uid(), requestId: id, at: store.now(), who: me.name, email: me.email, action: action, note: note || '' }); }
    function tell(to, subject, lines, id) {
      var seen = {}; to = to.filter(function (e) { return e && !seen[e] && (seen[e] = 1); });
      if (to.length) store.mail(to, subject, lines, id || '');
    }
    // Only people who have signed in to the app get its emails. Others may know just the Google Form.
    function tellRequester(r, subject, lines) { if (person(r.email)) tell([r.email], subject, lines, r.id); }
    // Subjects say what the request is, so people recognize their own.
    function about(r) { var d = String(r.description).replace(/\s+/g, ' ').trim(); return d.length > 60 ? d.slice(0, 57).trim() + '...' : d; }
    function brief(r) { return ['Request ' + r.id + ' of ' + r.payee + ' for ' + peso(r.amount), r.type + ' for ' + r.area + (r.unit ? ' / ' + r.unit : ''), r.description]; }
    function checkFiles(list) {
      var l = (list || []).slice(0, 5);
      l.forEach(function (f) {
        if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.mime)) fail('Receipts must be photos or PDF files.');
        if (String(f.data).length * 0.75 > MAX_FILE) fail('Each receipt must be smaller than 5 MB.');
      });
      return l;
    }
    function keepFiles(id, l) { return l.map(function (f) { return store.saveFile({ name: id + ' ' + clean(f.name, 80), mime: f.mime, data: f.data }); }); }
    function sees(me, r) { return r.email === me.email || ['approver', 'finance', 'admin'].some(function (x) { return me.roles.indexOf(x) >= 0; }); }
    function view(r) {
      var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; });
      ['amount', 'actual', 'returned'].forEach(function (k) { o[k] = o[k] === '' || o[k] == null ? null : Number(o[k]); });
      if (!r.auto) { o.billsSet = !!r.bills; o.bills = allocations(r); }
      ['files', 'weeks'].forEach(function (k) { try { o[k] = JSON.parse(r[k] || '[]'); } catch (e) { o[k] = []; } });
      return o;
    }
    /* Questions and replies on a request */
    function talks(me) {
      var by = {}; store.list('Messages').forEach(function (m) { (by[m.requestId] = by[m.requestId] || []).push({ at: m.at, who: m.who, text: m.text, team: m.team === 'yes', mine: m.email === me.email }); }); return by;
    }
    // Whose turn it is to answer. Deciding on the request also closes any question asked before that.
    function turn(r, talk) {
      var last = talk[talk.length - 1]; if (!last || ['pending', 'approved', 'voucher'].indexOf(r.status) < 0 || (r.status !== 'pending' && last.at < r.decidedAt)) return '';
      return last.team ? 'requester' : 'team';
    }
    act.message = function (me, p) {
      var r = find(p.id), team = r.email !== me.email && (me.roles.indexOf('approver') >= 0 || me.roles.indexOf('finance') >= 0), text = clean(p.text, 1000);
      if (r.email !== me.email && !team) fail('You cannot write on this request.');
      if (r.auto || !r.email) fail('This request has no requester to ask.');
      if (['declined', 'cancelled'].indexOf(r.status) >= 0) fail('This request is closed.');
      if (!text) fail('Write your message first.');
      var before = store.list('Messages').filter(function (m) { return m.requestId === r.id; });
      store.insert('Messages', { id: store.uid(), requestId: r.id, at: store.now(), who: me.name, email: me.email, team: team ? 'yes' : '', text: text });
      if (team) tell([r.email], 'Question about your request: ' + about(r), [me.name + ' asked about your request:', text, 'Please open the app to reply. Sign in with this email address.'].concat(brief(r)), r.id);
      else {
        // A reply goes to whoever asked. Without a question, it goes to the people handling the request now.
        var asked = before.filter(function (m) { return m.team === 'yes'; }).map(function (m) { return m.email; }).filter(function (e) { var l = rolesOf(e); return l.indexOf('approver') >= 0 || l.indexOf('finance') >= 0; });
        tell((asked.length ? asked : whoHas(r.status === 'pending' ? 'approver' : 'finance')).filter(function (e) { return e !== me.email; }), (asked.length ? 'Reply from ' : 'Message from ') + r.payee + ': ' + about(r), [me.name + ' wrote:', text].concat(brief(r)), r.id);
      }
      return snapshot(me);
    };
    function snapshot(me) {
      var said = talks(me), watch = me.roles.indexOf('approver') >= 0 || me.roles.indexOf('finance') >= 0;
      return {
        me: me, today: store.today(),
        approvers: watch ? store.list('People').filter(function (p) { return String(p.roles || '').split(',').indexOf('approver') >= 0; }).map(function (p) { return p.name; }) : [],
        requests: store.list('Requests').filter(function (r) { return sees(me, r); }).map(function (r) { var o = view(r); o.talk = said[r.id] || []; o.turn = turn(r, o.talk); return o; }).reverse(),
        tithesDue: me.roles.indexOf('finance') >= 0 ? uncounted(counts()).length : 0,
        settings: { preparedBy: store.setting('preparedBy') || '', preparedTitle: store.setting('preparedTitle') || 'Finance Officer' }
      };
    }
    // CV numbers carry on from year to year. They never restart by themselves.
    // A number given up by a deleted voucher is used first.
    function nextCv() {
      var used = store.list('Requests').filter(function (r) { return r.cvNo; }).map(function (r) { return Number(r.cvNo); }), top = Math.max.apply(null, [Number(store.setting('nextCv')) || 1].concat(used.map(function (n) { return n + 1; })));
      return freeCvs().filter(function (n) { return n < top && used.indexOf(n) < 0; }).concat(top).sort(function (a, b) { return a - b; })[0];
    }
    function freeCvs() { return JSON.parse(store.setting('freeCvs') || '[]'); }

    /* Signing in */
    pub.requestCode = function (p) {
      var email = emailOf(p.email), key = 'tries_' + email, sent = Number(store.cacheGet(key) || 0);
      if (sent >= 5) fail('Too many codes were sent to this email. Please try again in an hour.');
      store.cachePut(key, String(sent + 1), 3600);
      var code = store.code();
      store.cachePut('code_' + email, JSON.stringify({ h: store.hash(code + email), n: 0 }), 600);
      store.sendCode(email, code);
      var known = person(email);
      return { email: email, needsName: !known };
    };
    pub.signIn = function (p) {
      var email = emailOf(p.email), raw = store.cacheGet('code_' + email);
      if (!raw) fail('That code has expired. Please ask for a new one.');
      var c = JSON.parse(raw);
      if (c.n >= 5) fail('Too many wrong tries. Please ask for a new code.');
      if (c.h !== store.hash(clean(p.code, 10) + email)) { c.n++; store.cachePut('code_' + email, JSON.stringify(c), 600); fail('That code is not correct.'); }
      var known = person(email);
      if (!known) {
        var name = clean(p.name, 80); if (!name) fail('Please enter your full name.');
        store.insert('People', { id: store.uid(), email: email, name: name, roles: '', createdAt: store.now() });
      }
      if (known && known.pass) {
        if (!p.passcode) return { needsPass: true };
        checkPass(known, p.passcode);
      }
      store.cacheRemove('code_' + email);
      var token = store.token();
      // An account with a passcode stays signed in for one day, others for 30.
      store.insert('Sessions', { id: store.hash(token), email: email, expires: String(store.time() + (known && known.pass ? 1 : 30) * 864e5) });
      return known && known.pass && p.lock ? { token: token, lock: newLock(email, store.time() + 864e5) } : { token: token };
    };
    /* A device that asks for the passcode each time the app is opened. It keeps only a "lock", which is
       useless by itself: with the passcode it gives a new sign-in, never one that lasts longer than the lock. */
    function lockId(lock) { return 'lock-' + store.hash(String(lock)); }
    function newLock(email, until) { var lock = store.token() + '.' + until; store.insert('Sessions', { id: lockId(lock), email: email, expires: String(until) }); return lock; }
    pub.unlock = function (p) {
      var l = store.list('Sessions').filter(function (x) { return p.lock && x.id === lockId(p.lock); })[0], who = l && person(l.email);
      if (!who || !who.pass || Number(l.expires) < store.time()) signInAgain();
      checkPass(who, p.passcode || '');
      store.list('Sessions').filter(function (x) { return x.email === l.email && Number(x.expires) < store.time(); }).forEach(function (x) { store.remove('Sessions', x.id); });
      var token = store.token(); store.insert('Sessions', { id: store.hash(token), email: l.email, expires: l.expires });
      return { token: token };
    };
    act.lockDevice = function (me, p, token) {
      if (!person(me.email).pass) fail('Add a passcode first.');
      return { lock: newLock(me.email, Number(store.list('Sessions').filter(function (x) { return x.id === store.hash(token); })[0].expires)) };
    };
    act.unlockDevice = function (me, p) { checkPass(person(me.email), p.passcode || ''); store.remove('Sessions', lockId(p.lock)); return {}; };
    function signInAgain() { var e = new Error('Please sign in again.'); e.friendly = true; e.signIn = true; throw e; }
    function scramble(pass, salt) { var h = salt + pass; for (var i = 0; i < 300; i++) h = store.hash(h + salt); return h; }
    function checkPass(who, pass) {
      var key = 'pass_' + who.email, bad = Number(store.cacheGet(key) || 0), part = who.pass.split('$');
      if (bad >= 5) fail('Too many wrong passcodes. Please try again in an hour.');
      if (scramble(String(pass), part[0]) !== part[1]) { store.cachePut(key, String(bad + 1), 3600); fail('That passcode is not correct.'); }
      store.cacheRemove(key);
    }
    function authenticate(token) {
      var s = token && store.list('Sessions').filter(function (x) { return x.id === store.hash(token); })[0];
      if (!s || Number(s.expires) < store.time()) signInAgain();
      var p = person(s.email); if (!p) fail('Your account is no longer active.');
      return { email: p.email, name: p.name, roles: rolesOf(p.email), hasPass: !!p.pass };
    }
    // Setting a passcode signs this account out everywhere else, in case someone is already in.
    act.setPasscode = function (me, p, token) {
      var who = person(me.email), next = String(p.next || '');
      if (who.pass) checkPass(who, p.current || '');
      if (next.length < 6 || next.length > 60) fail('Use at least 6 characters.');
      if (/^(.)\1+$/.test(next) || '01234567890'.indexOf(next) >= 0 || next.toLowerCase() === me.email.split('@')[0]) fail('That passcode is too easy to guess.');
      var salt = store.token().slice(0, 16); store.update('People', who.id, { pass: salt + '$' + scramble(next, salt) });
      var mine = store.hash(token);
      store.list('Sessions').filter(function (s) { return s.email === me.email && s.id !== mine && !(p.lock && s.id === lockId(p.lock)); }).forEach(function (s) { store.remove('Sessions', s.id); });
      store.update('Sessions', mine, { expires: String(store.time() + 864e5) });
      log(me, '', who.pass ? 'Passcode changed' : 'Passcode added', me.email);
      me.hasPass = true; return snapshot(me);
    };
    act.signOut = function (me, p, token) { store.remove('Sessions', store.hash(token)); if (p.lock) store.remove('Sessions', lockId(p.lock)); return {}; };
    act.load = function (me) { return snapshot(me); };

    /* Requesting */
    act.submit = function (me, p) {
      var side = p.side, group = (ORG[side] || []).filter(function (g) { return g.area === p.area; })[0];
      if (!group) fail('Choose where this request belongs.');
      if (group.units.length && group.units.indexOf(p.unit) < 0) fail('Choose the team under ' + group.area + '.');
      if (TYPES.indexOf(p.type) < 0) fail('Choose cash advance or reimbursement.');
      if (CENTERS.indexOf(p.center) < 0) fail('Choose a worship center.');
      if (kindsFor(side, p.area).indexOf(p.kind) < 0) fail('Choose what the money is for.');
      var description = clean(p.description, 300); if (!description) fail('Describe the request.');
      var payee = clean(p.payee, 80); if (!payee) fail('Enter the name for the voucher.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.activityDate || '')) fail('Choose the date of the activity.');
      var amount = money(p.amount), uploads = checkFiles(p.files);
      if (p.type === 'Reimbursement' && !uploads.length) fail('Add a photo of the receipt so you can be paid back.');
      var id = newId();
      var files = keepFiles(id, uploads);
      var r = {
        id: id, createdAt: store.now(), email: me.email, submittedBy: me.name, payee: payee.toUpperCase(), type: p.type, center: p.center,
        side: side, area: group.area, unit: group.units.length ? p.unit : '', kind: p.kind, description: description, amount: String(amount),
        activityDate: p.activityDate, files: JSON.stringify(files), status: 'pending', account: suggestAccount(side, group.area, p.kind), fund: 'General Fund'
      };
      store.insert('Requests', r);
      log(me, id, 'Submitted');
      tell(whoHas('approver'), 'For approval: ' + r.payee + ', ' + peso(amount), ['A new request needs your approval.'].concat(brief(r)), id);
      return snapshot(me);
    };
    // Receipts can also be added after the request was sent, such as once a cash advance has been spent.
    act.addReceipts = function (me, p) {
      var r = find(p.id), had = view(r).files;
      if (r.email !== me.email && me.roles.indexOf('finance') < 0) fail('You cannot add receipts to this request.');
      if (['declined', 'cancelled'].indexOf(r.status) >= 0 || r.liquidatedAt) fail('This request is closed, so receipts can no longer be added.');
      var uploads = checkFiles(p.files); if (!uploads.length) fail('Add at least one photo.');
      if (had.length + uploads.length > 20) fail('A request can hold up to 20 receipts.');
      store.update('Requests', r.id, { files: JSON.stringify(had.concat(keepFiles(r.id, uploads))) });
      log(me, r.id, 'Receipts added', uploads.length + (uploads.length === 1 ? ' file' : ' files'));
      if (r.status === 'released' && me.roles.indexOf('finance') < 0) tell(whoHas('finance'), 'Receipts sent: ' + r.payee + ', CV ' + r.cvNo, ['The receipts for this cash advance are ready to check.'].concat(brief(r)));
      return snapshot(me);
    };
    act.cancel = function (me, p) {
      var r = find(p.id), own = r.email === me.email && r.status === 'pending', fin = me.roles.indexOf('finance') >= 0 && ['approved', 'voucher'].indexOf(r.status) >= 0;
      if (!own && !fin) fail('This request can no longer be cancelled here.');
      var note = clean(p.note, 300); if (fin && !own && !note) fail('Give a reason for cancelling.');
      store.update('Requests', r.id, { status: 'cancelled' });
      log(me, r.id, 'Cancelled', note);
      if (!own) tellRequester(r, 'Cancelled: ' + about(r), ['Finance cancelled your request.', 'Reason: ' + note].concat(brief(r)));
      store.markSource(r, 'CANCELLED');
      return snapshot(me);
    };

    /* Approving */
    act.decide = function (me, p) {
      need(me, 'approver');
      var r = find(p.id); if (r.status !== 'pending') fail('This request was already decided.');
      var note = clean(p.note, 300); if (!p.approve && !note) fail('Give a reason so the requester knows what to fix.');
      if (p.approve && !Number(r.amount)) { r.amount = String(money(p.amount)); store.update('Requests', r.id, { amount: r.amount }); log(me, r.id, 'Amount set to ' + peso(r.amount)); }
      store.update('Requests', r.id, { status: p.approve ? 'approved' : 'declined', decidedBy: me.name, decidedAt: store.now(), decisionNote: note, ownApproval: r.email === me.email ? 'yes' : '' });
      log(me, r.id, p.approve ? 'Approved' : 'Declined', note);
      if (p.approve) tell(whoHas('finance'), 'Approved, for release: ' + r.payee + ', ' + peso(r.amount), ['Approved by ' + me.name + '.'].concat(brief(r)), r.id);
      tellRequester(r, (p.approve ? 'Approved: ' : 'Declined: ') + about(r), [p.approve ? 'Your request was approved and is now with Finance.' : 'Your request was declined.'].concat(note ? ['Note: ' + note] : [], brief(r)));
      if (!p.approve) store.markSource(r, 'CANCELLED');
      return snapshot(me);
    };

    /* Finance */
    act.edit = function (me, p) {
      need(me, 'finance');
      var r = find(p.id); if (['approved', 'voucher'].indexOf(r.status) < 0) fail('Only requests waiting for release can be changed.');
      var c = {}, notes = [];
      if (p.account != null) { if (ACCOUNTS.indexOf(p.account) < 0) fail('Choose an account from the list.'); c.account = p.account; }
      if (p.fund != null) { if (FUNDS.indexOf(p.fund) < 0) fail('Choose a fund from the list.'); c.fund = p.fund; }
      if (p.description != null) { c.description = clean(p.description, 300); if (!c.description) fail('Describe the request.'); }
      if (p.amount != null) c.amount = String(money(p.amount));
      Object.keys(c).forEach(function (k) { if (String(r[k]) !== c[k]) notes.push(k + ': ' + r[k] + ' to ' + c[k]); else delete c[k]; });
      if (!notes.length) return snapshot(me);
      var raised = c.amount && Number(c.amount) > Number(r.amount);
      if (c.amount && !clean(p.note, 300)) fail('Say why the amount changed.');
      if (raised) c.status = 'pending';
      store.update('Requests', r.id, c);
      log(me, r.id, raised ? 'Amount raised, sent back for approval' : 'Changed by Finance', notes.join('; ') + (p.note ? ' (' + clean(p.note, 300) + ')' : ''));
      if (raised) tell(whoHas('approver'), 'Approval needed again: ' + r.payee, ['Finance raised the amount from ' + peso(r.amount) + ' to ' + peso(c.amount) + '.', 'Reason: ' + clean(p.note, 300), r.description]);
      return snapshot(me);
    };
    act.makeVouchers = function (me, p) {
      need(me, 'finance');
      var ids = p.ids || [], today = store.today(), year = today.slice(0, 4);
      if (!ids.length) fail('Choose at least one request.');
      var rows = ids.map(find);
      rows.forEach(function (r) { if (r.status !== 'approved') fail(r.id + ' is not waiting for a voucher.'); });
      rows.forEach(function (r) {
        var c = { status: 'voucher' };
        if (!r.cvNo) { c.cvNo = String(nextCv()); c.cvYear = year; c.cvDate = today; }
        store.update('Requests', r.id, c);
        log(me, r.id, 'Voucher CV ' + (r.cvNo || c.cvNo) + ' prepared');
      });
      return snapshot(me);
    };
    function toReport(r) {
      var res;
      try { res = store.writeReport({ date: r.releasedOn, cv: r.cvNo, account: r.account, description: fullDescription(r), amount: Number(r.amount), fund: r.fund }); }
      catch (e) { res = { ok: false, message: e.message }; }
      store.update('Requests', r.id, { report: res.ok ? 'yes' : 'no', reportNote: clean(res.message, 200) });
      if (res.ok) forgetMonth(r.releasedOn.slice(0, 7));
      return res.ok;
    }
    act.release = function (me, p) {
      need(me, 'finance');
      var rows = (p.ids || []).map(find);
      if (!rows.length) fail('Choose at least one voucher.');
      // The money leaves the fund on the day it was handed over, so that day decides the report month.
      var on = p.date || store.today(); if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || on > store.today()) fail('Choose the date the cash was given. It cannot be a future date.'); if (on < addDays(store.today(), -60)) fail('That date is too far back. Please check it.');
      rows.forEach(function (r) { if (r.status !== 'voucher') fail(r.id + ' has no voucher yet, or was already released.'); });
      rows.forEach(function (r) {
        store.update('Requests', r.id, { status: 'released', releasedOn: on, releasedBy: me.name, bills: r.auto ? '' : JSON.stringify(allocations(r)) });
        log(me, r.id, 'Released, CV ' + r.cvNo);
        var now = find(r.id); toReport(now); store.markSource(now, 'DISBURSED');
        tellRequester(r, 'Released: ' + about(r), ['Finance released your request under CV ' + r.cvNo + '.'].concat(brief(r), r.type === 'Cash Advance' && !r.auto ? ['Please keep your receipts and return them to Finance with any change.'] : []));
      });
      return snapshot(me);
    };
    act.retryReport = function (me) {
      need(me, 'finance');
      store.list('Requests').filter(function (r) { return r.status === 'released' && r.report !== 'yes'; }).forEach(toReport);
      return snapshot(me);
    };
    act.liquidate = function (me, p) {
      need(me, 'finance');
      var r = find(p.id); if (r.status !== 'released' || r.type !== 'Cash Advance' || r.auto) fail('Only a released cash advance can be closed.');
      var actual = Number(String(p.actual).replace(/,/g, '')); if (String(p.actual).trim() === '' || !isFinite(actual) || actual < 0) fail('Enter the total of the receipts.');
      actual = Math.round(actual * 100) / 100;
      store.update('Requests', r.id, { actual: String(actual), returned: String(Math.max(0, Math.round((Number(r.amount) - actual) * 100) / 100)), liquidatedAt: store.now() });
      log(me, r.id, 'Receipts settled', 'Actual expense ' + peso(actual));
      store.markSource(find(r.id), 'LIQUIDATED');
      return snapshot(me);
    };

    /* Deleting takes a request out of every place. With p.back, it is only sent back to "To prepare". Either way its CV number is
       given up and the vouchers after it that are not released yet move down, so the numbers have no gap. */
    act.remove = function (me, p) {
      need(me, 'finance');
      var r = find(p.id), cv = Number(r.cvNo) || 0, back = !!p.back;
      if (back && ['voucher', 'released'].indexOf(r.status) < 0) fail('This request has no voucher to take back.');
      if (r.report === 'yes') { var res = store.unwriteReport({ date: r.releasedOn, cv: r.cvNo, amount: Number(r.amount) }); if (!res.ok) fail(res.message); }
      if (r.releasedOn) forgetMonth(r.releasedOn.slice(0, 7));
      if (back) {
        store.update('Requests', r.id, { status: 'approved', cvNo: '', cvYear: '', cvDate: '', releasedOn: '', releasedBy: '', report: '', reportNote: '', actual: '', returned: '', liquidatedAt: '' });
        log(me, r.id, 'Sent back to To prepare', cv ? 'CV ' + cv + ' was given up' : ''); r.cvGone = true; r.cvNo = ''; store.markSource(r, '');
      } else {
        view(r).files.forEach(function (f) { store.trashFile(f.id); });
        ['Messages', 'Log'].forEach(function (t) { store.list(t).filter(function (x) { return x.requestId === r.id; }).forEach(function (x) { store.remove(t, x.id); }); });
        if (r.source) { var gone = JSON.parse(store.setting('deletedForms') || '[]'); gone.push(r.source); store.setSetting('deletedForms', JSON.stringify(gone)); r.cvGone = true; r.cvNo = ''; store.markSource(r, 'CANCELLED'); }
        store.remove('Requests', r.id);
        log(me, '', 'Request deleted', r.id + ', ' + r.payee + ', ' + peso(r.amount) + (cv ? ', CV ' + cv : '') + ', ' + r.status + ': ' + r.description);
      }
      if (cv) {
        // Only vouchers that are not released yet move down. Released ones are printed and signed, so they keep their numbers.
        var open = cv; store.list('Requests').filter(function (x) { return x.status === 'voucher' && Number(x.cvNo) > cv; }).sort(function (a, b) { return a.cvNo - b.cvNo; }).forEach(function (x) {
          var was = x.cvNo; store.update('Requests', x.id, { cvNo: String(open) }); log(me, x.id, 'CV ' + was + ' became CV ' + open); open = Number(was);
        });
        var free = freeCvs(); if (free.indexOf(open) < 0) store.setSetting('freeCvs', JSON.stringify(free.concat(open)));
      }
      return snapshot(me);
    };

    /* Automatic payments: repeated every week, so nobody has to request or approve them. */
    function newId() { var y = store.today().slice(0, 4), n = store.list('Requests').reduce(function (a, r) { return r.id.indexOf('REQ-' + y) === 0 ? Math.max(a, Number(r.id.slice(9))) : a; }, 0) + 1; return 'REQ-' + y + '-' + ('000' + n).slice(-4); }
    var ROBOT = { name: 'Automatic', email: '' };
    // Adds the next date to the voucher that is still being prepared, or starts a new one.
    function addWeek(a, who) {
      var date = a.nextDate, r = store.list('Requests').filter(function (x) { return x.auto === a.id && x.status === 'approved' && !x.cvNo; })[0];
      if (r) {
        var weeks = JSON.parse(r.weeks).concat(date);
        store.update('Requests', r.id, { weeks: JSON.stringify(weeks), amount: String(Math.round((Number(r.amount) + Number(a.amount)) * 100) / 100), description: describe(a.name, a.per, weeks) });
        log(who, r.id, 'Added ' + (a.per === 'week' ? weekLabel(date) : md(date)));
      } else {
        r = { id: newId(), createdAt: store.now(), email: '', submittedBy: 'Automatic', payee: a.payee, type: 'Cash Advance', center: a.center || 'N/A', side: a.side, area: a.area, unit: a.unit, kind: a.kind,
          description: describe(a.name, a.per, [date]), amount: a.amount, activityDate: date, files: '[]', status: 'approved', decidedBy: 'Automatic payment', account: a.account, fund: a.fund, auto: a.id, weeks: JSON.stringify([date]) };
        store.insert('Requests', r); log(who, r.id, 'Added automatically');
      }
      a.nextDate = addDays(date, 7); store.update('Automatic', a.id, { nextDate: a.nextDate });
    }
    function daily() {
      var added = [];
      store.list('Automatic').forEach(function (a) {
        if (a.active !== 'yes') return;
        for (var n = 0; n < 26 && a.nextDate <= addDays(store.today(), Number(a.lead) || 0); n++) { added.push(a.payee + ', ' + peso(a.amount) + ': ' + describe(a.name, a.per, [a.nextDate])); addWeek(a, ROBOT); }
      });
      if (added.length) tell(whoHas('finance'), 'Weekly payments ready to prepare', ['These were added automatically.'].concat(added));
      return added.length;
    }
    act.week = function (me, p) {
      need(me, 'finance');
      var r = find(p.id), a = store.list('Automatic').filter(function (x) { return x.id === r.auto; })[0];
      if (!a) fail('This is not an automatic payment.'); if (r.status !== 'approved' || r.cvNo) fail('This voucher was already prepared.');
      if (p.add) { addWeek(a, me); return snapshot(me); }
      var weeks = JSON.parse(r.weeks), left = weeks.filter(function (d) { return d !== p.skip; }); if (left.length === weeks.length) fail('That date is not on this voucher.');
      store.update('Requests', r.id, left.length ? { weeks: JSON.stringify(left), amount: String(Math.max(0, Number(r.amount) - Number(a.amount))), description: describe(a.name, a.per, left) } : { status: 'cancelled' });
      log(me, r.id, 'Skipped ' + (a.per === 'week' ? weekLabel(p.skip) : md(p.skip)));
      return snapshot(me);
    };
    act.saveAutomatic = function (me, p) {
      need(me, 'admin');
      var group = (ORG[p.side] || []).filter(function (g) { return g.area === p.area; })[0], old = store.list('Automatic').filter(function (x) { return x.id === p.id; })[0];
      if (!group || (group.units.length && group.units.indexOf(p.unit) < 0)) fail('Choose where this belongs.');
      if (ACCOUNTS.indexOf(p.account) < 0) fail('Choose an account from the list.'); if (FUNDS.indexOf(p.fund) < 0) fail('Choose a fund from the list.');
      if (['week', 'sunday'].indexOf(p.per) < 0) fail('Choose every week or every Sunday.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.nextDate || '') || new Date(p.nextDate + 'T00:00:00Z').getUTCDay() !== 0) fail('The next date must be a Sunday.');
      if (p.nextDate < addDays(store.today(), -60)) fail('The next date is too far back. Please check it.');
      var lead = Number(p.lead); if (!(lead >= 0 && lead <= 14) || lead % 1) fail('Days before must be 0 to 14.');
      var a = { name: clean(p.name, 80), payee: clean(p.payee, 80).toUpperCase(), amount: String(money(p.amount)), per: p.per, side: p.side, area: group.area, unit: group.units.length ? p.unit : '', center: CENTERS.indexOf(p.center) >= 0 ? p.center : 'N/A',
        kind: /Love Gift/.test(p.account) ? 'lovegift' : /Rental Allow/.test(p.account) ? 'housing' : /Rental/.test(p.account) ? 'rental' : /Trans/.test(p.account) ? 'transport' : 'other', account: p.account, fund: p.fund, nextDate: p.nextDate, lead: String(lead), active: p.active ? 'yes' : 'no' };
      if (!a.name || !a.payee) fail('Enter the description and the name for the voucher.');
      if (old) store.update('Automatic', old.id, a); else { a.id = store.uid(); store.insert('Automatic', a); }
      var said = a.name + ', ' + a.payee + ', ' + peso(a.amount) + (a.per === 'week' ? ' every week' : ' every Sunday') + (p.active ? '' : ' (stopped)');
      log(me, '', 'Automatic payment ' + (old ? 'changed' : 'added'), said);
      tell(whoHas('approver'), 'Automatic payment ' + (old ? 'changed' : 'added'), [me.name + ' ' + (old ? 'changed' : 'added') + ' a payment that does not need approval each week.', said]);
      daily();
      return act.settings(me);
    };

    /* Monthly bills. Each request is matched to a bill by the words in its description, and Finance can change that. */
    function bills() { return store.list('Bills').filter(function (b) { return b.active !== 'no'; }); }
    function dueFor(b, month) { return Math.round(Number(b.amount) * (b.per === 'month' ? 1 : sundays(month).length) * 100) / 100; }
    function allocations(r) {
      if (r.auto) { var w = JSON.parse(r.weeks || '[]'); return w.map(function (d) { return { bill: 'auto:' + r.auto, month: d.slice(0, 7), amount: Number(r.amount) / w.length }; }); }
      if (r.bills) { try { return JSON.parse(r.bills); } catch (e) { return []; } }
      var from = store.setting('billsFrom'), text = String(r.description || '').toLowerCase(), day = r.activityDate || String(r.createdAt || '').slice(0, 10); if (!from || !day) return [];
      var month = monthIn(text, day) || day.slice(0, 7); if (month < from) return [];
      var hit = bills().filter(function (b) { return String(b.words || '').toLowerCase().split(',').some(function (ph) { var ws = ph.trim().split(/\s+/).filter(Boolean); return ws.length && ws.every(function (x) { return text.indexOf(x) >= 0; }); }); });
      hit.sort(function (a, b) { return (a.per === 'month' ? 0 : 1) - (b.per === 'month' ? 0 : 1); });
      var left = Number(r.amount) || 0;
      return hit.map(function (b, i) { var n = i === hit.length - 1 ? left : Math.min(left, dueFor(b, month)); left = Math.round((left - n) * 100) / 100; return { bill: b.id, month: month, amount: n }; }).filter(function (x) { return x.amount > 0; });
    }
    function billLines(month) {
      var from = store.setting('billsFrom'); if (!from || month < from) return null;
      var all = store.list('Requests').filter(function (r) { return ['declined', 'cancelled'].indexOf(r.status) < 0; }), changes = {}, got = {};
      store.list('BillMonths').forEach(function (c) { changes[c.id] = c; });
      all.forEach(function (r) { allocations(r).forEach(function (a) { if (a.month !== month) return; var g = got[a.bill] = got[a.bill] || { paid: 0, open: 0, state: '' }; if (r.status === 'released') g.paid += a.amount; else { g.open += a.amount; g.state = r.status; } }); });
      var line = function (id, name, amount, per, due, count) {
        var g = got[id] || { paid: 0, open: 0, state: '' }, c = changes[id + '|' + month] || {}, d = c.due !== undefined && c.due !== '' ? Number(c.due) : due, paid = Math.round((g.paid + Number(c.paid || 0)) * 100) / 100;
        return { id: id, name: name, amount: Number(amount), per: per, count: count, due: d, usual: due, paid: paid, outside: Number(c.paid || 0), note: c.note || '', open: Math.round(g.open * 100) / 100, state: g.state, left: Math.max(0, Math.round((d - paid) * 100) / 100), auto: id.indexOf('auto:') === 0 };
      };
      var autos = store.list('Automatic').map(function (a) {
        // Skipped Sundays are not owed, so only dates on a voucher, or still to come, are counted.
        var on = {}; all.forEach(function (r) { if (r.auto === a.id) JSON.parse(r.weeks || '[]').forEach(function (d) { on[d] = 1; }); });
        var n = sundays(month).filter(function (d) { return on[d] || (a.active === 'yes' && d >= a.nextDate); }).length;
        return line('auto:' + a.id, a.name, a.amount, a.per, n * Number(a.amount), n);
      }).filter(function (l) { return l.due || l.paid; });
      return bills().map(function (b) { return line(b.id, b.name, b.amount, b.per, dueFor(b, month), b.per === 'month' ? 1 : sundays(month).length); }).concat(autos);
    }
    act.setBills = function (me, p) {
      need(me, 'finance');
      var r = find(p.id); if (r.auto) fail('Automatic payments are matched by their dates.');
      if (!/^\d{4}-\d{2}$/.test(p.month || '')) fail('Choose a month.');
      var ids = bills().map(function (b) { return b.id; }), parts = (p.parts || []).filter(function (x) { return ids.indexOf(x.bill) >= 0 && String(x.amount).trim() !== '' && Number(String(x.amount).replace(/,/g, '')) !== 0; }).map(function (x) { return { bill: x.bill, month: p.month, amount: money(x.amount) }; });
      if (parts.reduce(function (a, x) { return a + x.amount; }, 0) > Number(r.amount) + 0.001) fail('That is more than the request, which is ' + peso(r.amount) + '.');
      store.update('Requests', r.id, { bills: JSON.stringify(parts) }); log(me, r.id, 'Monthly bill changed');
      return snapshot(me);
    };
    act.saveBill = function (me, p) {
      need(me, 'finance');
      var b = { name: clean(p.name, 80), amount: String(money(p.amount)), per: ['month', 'week', 'sunday'].indexOf(p.per) >= 0 ? p.per : 'month', words: clean(p.words, 200), active: p.active === false ? 'no' : 'yes' };
      if (!b.name) fail('Enter the name of the bill.'); if (!b.words) b.words = b.name;
      var old = store.list('Bills').filter(function (x) { return x.id === p.id; })[0];
      if (old) store.update('Bills', old.id, b); else { b.id = store.uid(); store.insert('Bills', b); }
      if (!store.setting('billsFrom')) store.setSetting('billsFrom', store.today().slice(0, 7));
      log(me, '', 'Monthly bill ' + (old ? 'changed' : 'added'), b.name + ', ' + peso(b.amount));
      return moneyFor(me, p.month);
    };
    act.saveBillMonth = function (me, p) {
      need(me, 'finance');
      var num = function (v) { v = String(v == null ? '' : v).replace(/[,\s]/g, ''); if (v === '') return ''; if (!isFinite(v) || Number(v) < 0) fail('Enter a valid amount.'); return String(Math.round(Number(v) * 100) / 100); };
      if (!/^\d{4}-\d{2}$/.test(p.month || '')) fail('Choose a month.'); if (!(billLines(p.month) || []).some(function (l) { return l.id === p.id; })) fail('That bill was not found.');
      var id = p.id + '|' + p.month, c = { due: num(p.due), paid: num(p.paid), note: clean(p.note, 200) }, old = store.list('BillMonths').some(function (x) { return x.id === id; });
      if (old) store.update('BillMonths', id, c); else store.insert('BillMonths', Object.assign({ id: id }, c));
      log(me, '', 'Bill changed for ' + p.month, p.id + ' due ' + c.due + ' paid outside ' + c.paid + ' ' + c.note);
      return moneyFor(me, p.month);
    };

    /* Sunday tithes. Each Sunday and center is its own count. "sunday" is when it was given, "countedOn" is when it was counted,
       and the money is reported in the month it was counted, so a finished month never changes. */
    var SIDES = ['South', 'North'];
    function cashOf(t) { try { return t.cash ? JSON.parse(t.cash) : null; } catch (e) { return null; } }
    function counts() { return store.list('Tithes').map(function (t) { return { id: t.id, sunday: t.sunday, center: t.center, amount: Number(t.amount), envelopes: Number(t.envelopes), countedOn: t.countedOn, countedBy: t.countedBy, savedBy: t.savedBy, report: t.report, reportNote: t.reportNote, cash: cashOf(t), none: t.report === 'none' }; }); }
    function uncounted(list) {
      var from = store.setting('tithesFrom'), have = {}, out = []; if (!from) return out; list.forEach(function (t) { have[t.id] = 1; });
      for (var d = from; d <= store.today(); d = addDays(d, 7)) { var left = SIDES.filter(function (c) { return !have[d + '|' + c]; }); if (left.length) out.push({ sunday: d, centers: left }); }
      return out;
    }
    act.tithes = function (me) { need(me, 'finance'); var l = counts(); return { list: l.sort(function (a, b) { return a.sunday < b.sunday ? 1 : a.sunday > b.sunday ? -1 : a.center < b.center ? 1 : -1; }), missing: uncounted(l), from: store.setting('tithesFrom') || '', income: incomes().sort(function (a, b) { return a.date === b.date ? (a.savedAt < b.savedAt ? 1 : -1) : a.date < b.date ? 1 : -1; }) }; };
    function putTithes(t, before) {
      var res; try { res = store.writeTithes(t.none ? null : { sunday: t.sunday, center: t.center, amount: t.amount, envelopes: t.envelopes, countedOn: t.countedOn, cash: t.cash || null }, before); } catch (e) { res = { ok: false, message: e.message }; }
      forgetMonth(t.countedOn.slice(0, 7)); if (before) forgetMonth(before.countedOn.slice(0, 7)); return res;
    }
    act.saveTithes = function (me, p) {
      need(me, 'finance');
      var on = String(p.countedOn || ''), rows = p.rows || [], seen = {}, old = {}; counts().forEach(function (t) { old[t.id] = t; });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || on > store.today()) fail('Choose the date you counted. It cannot be a future date.');
      if (!rows.length) fail('Enter at least one count.');
      rows = rows.map(function (r) {
        var where = r.sunday && /^\d{4}-\d{2}-\d{2}$/.test(r.sunday) ? md(r.sunday) + ', ' + r.center : '', id = r.sunday + '|' + r.center;
        if (!where || new Date(r.sunday + 'T00:00:00Z').getUTCDay() !== 0 || SIDES.indexOf(r.center) < 0 || seen[id]) fail('Choose a Sunday, and South or North.'); seen[id] = 1;
        if (r.sunday > on) fail(where + ': the count cannot be dated before that Sunday.');
        if (r.none) return { id: id, sunday: r.sunday, center: r.center, amount: 0, envelopes: 0, countedOn: on, none: true };
        var env = Number(String(r.envelopes == null ? '' : r.envelopes).replace(/[,\s]/g, '') || NaN), amount; if (!(env >= 0) || env % 1 || env > 5000) fail(where + ': enter the number of envelopes, or 0.');
        var cash = null, cents = 0; if (r.cash) DENOMINATIONS.forEach(function (d) { var q = String(r.cash[d] == null ? '' : r.cash[d]).replace(/[,\s]/g, ''); if (q === '' || Number(q) === 0) return; if (!/^\d{1,5}$/.test(q)) fail(where + ': the number of ₱' + d + ' must be a whole number.'); (cash = cash || {})[d] = Number(q); cents += Math.round(d * 100) * Number(q); });
        if (cash) return { id: id, sunday: r.sunday, center: r.center, amount: cents / 100, envelopes: env, countedOn: on, cash: cash };
        try { amount = money(r.amount); } catch (e) { fail(where + ': ' + e.message); }
        return { id: id, sunday: r.sunday, center: r.center, amount: amount, envelopes: env, countedOn: on };
      });
      rows.forEach(function (t) {
        var was = old[t.id], row = { sunday: t.sunday, center: t.center, amount: String(t.amount), envelopes: String(t.envelopes), countedOn: t.countedOn, countedBy: clean(p.countedBy, 120), cash: t.cash ? JSON.stringify(t.cash) : '', savedBy: me.name, savedAt: store.now() };
        var inReport = was && was.report === 'yes' ? was : null, res = t.none && !inReport ? { ok: true } : putTithes(t, inReport);
        // If the old row could not be taken out of the report, the old count is kept so the two still match.
        if (inReport && !res.ok) fail(res.message);
        row.report = t.none ? 'none' : res.ok ? 'yes' : 'no'; row.reportNote = clean(res.message, 250);
        if (was) store.update('Tithes', t.id, row); else { row.id = t.id; store.insert('Tithes', row); }
        log(me, '', (was ? 'Tithes changed, ' : 'Tithes counted, ') + t.sunday + ' ' + t.center, t.none ? 'No collection' : peso(t.amount) + ', ' + t.envelopes + ' envelopes, counted ' + t.countedOn + (was ? ' (was ' + peso(was.amount) + ', ' + was.envelopes + ' envelopes, counted ' + was.countedOn + ')' : ''));
      });
      return act.tithes(me);
    };
    act.removeTithes = function (me, p) {
      need(me, 'finance'); var t = counts().filter(function (x) { return x.id === p.id; })[0]; if (!t) fail('That count was not found.');
      if (t.report === 'yes') { var res = store.writeTithes(null, t); if (!res.ok) fail(res.message); forgetMonth(t.countedOn.slice(0, 7)); }
      store.remove('Tithes', t.id); log(me, '', 'Tithes removed, ' + t.sunday + ' ' + t.center, peso(t.amount) + ', ' + t.envelopes + ' envelopes, counted ' + t.countedOn);
      return act.tithes(me);
    };
    function lateTithes() { counts().filter(function (t) { return t.report === 'no'; }).forEach(function (t) { var res = putTithes(t, null); store.update('Tithes', t.id, { report: res.ok ? 'yes' : 'no', reportNote: clean(res.message, 250) }); });
      incomes().filter(function (x) { return x.report === 'no'; }).forEach(function (x) { var res = putIncome(x, null); store.update('Income', x.id, { report: res.ok ? 'yes' : 'no', reportNote: clean(res.message, 250) }); }); }
    act.retryTithes = function (me) { need(me, 'finance'); lateTithes(); return act.tithes(me); };
    /* Other money in: online tithes, donations and returned change. It is reported in the month it was received. */
    function incomes() { return store.list('Income').map(function (x) { x.amount = Number(x.amount); return x; }); }
    function incomeEntry(x) { return { date: x.date, account: x.account, fund: x.fund, amount: x.amount, description: x.description + (x.way !== 'Cash' && x.description.toLowerCase().indexOf(x.way.toLowerCase()) < 0 ? ' (' + x.way + ')' : '') }; }
    function putIncome(x, before) {
      var res; try { res = store.writeIncome(x && incomeEntry(x), before && incomeEntry(before)); } catch (e) { res = { ok: false, message: e.message }; }
      [x, before].forEach(function (y) { if (y) forgetMonth(y.date.slice(0, 7)); }); return res;
    }
    act.saveIncome = function (me, p) {
      need(me, 'finance');
      var was = p.id ? incomes().filter(function (y) { return y.id === p.id; })[0] : null; if (p.id && !was) fail('That entry was not found.');
      if (INCOME.indexOf(p.account) < 0) fail('Choose what kind of money it is.'); if (FUNDS.indexOf(p.fund) < 0) fail('Choose the fund it goes to.'); if (WAYS.indexOf(p.way) < 0) fail('Choose how it was received.');
      var x = { account: p.account, fund: p.fund, way: p.way, description: clean(p.description, 200), amount: money(p.amount), date: String(p.date || '') };
      if (!x.description) fail('Describe the money, such as who it is from or what it is for.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date) || x.date > store.today()) fail('Choose the date it was received. It cannot be a future date.');
      if (x.date < addDays(store.today(), -60) && !(was && was.date === x.date)) fail('That date is too far back. Please check it.');
      var inReport = was && was.report === 'yes' ? was : null, res = putIncome(x, inReport); if (inReport && !res.ok) fail(res.message);
      x.amount = String(x.amount); x.savedBy = me.name; x.savedAt = store.now(); x.report = res.ok ? 'yes' : 'no'; x.reportNote = clean(res.message, 250);
      if (was) store.update('Income', was.id, x); else { x.id = store.uid(); store.insert('Income', x); }
      log(me, '', was ? 'Money in changed' : 'Money in added', x.date + ', ' + x.account + ', ' + peso(x.amount) + ' to ' + x.fund + ': ' + x.description + (was ? ' (was ' + was.date + ', ' + peso(was.amount) + ' to ' + was.fund + ')' : ''));
      return act.tithes(me);
    };
    act.removeIncome = function (me, p) {
      need(me, 'finance'); var x = incomes().filter(function (y) { return y.id === p.id; })[0]; if (!x) fail('That entry was not found.');
      if (x.report === 'yes') { var res = putIncome(null, x); if (!res.ok) fail(res.message); }
      store.remove('Income', x.id); log(me, '', 'Money in removed', x.date + ', ' + x.account + ', ' + peso(x.amount) + ' to ' + x.fund + ': ' + x.description);
      return act.tithes(me);
    };
    function tithesOf(month) {
      var from = store.setting('tithesFrom'); if (!from || addDays(addMonths(month, 1) + '-01', -1) < from) return null; var all = counts(), slim = function (t) { return { sunday: t.sunday, center: t.center, amount: t.amount, envelopes: t.envelopes, countedOn: t.countedOn, none: t.none }; };
      return { sundays: sundays(month).filter(function (d) { return d >= from; }).map(function (d) { return { sunday: d, future: d > store.today(), counts: all.filter(function (t) { return t.sunday === d; }).map(slim) }; }), late: all.filter(function (t) { return !t.none && t.countedOn.slice(0, 7) === month && t.sunday.slice(0, 7) < month; }).map(slim) };
    }

    /* Monthly money report, read from the financial reports in Drive */
    function needReport(me) { if (me.roles.indexOf('finance') < 0 && me.roles.indexOf('reports') < 0) fail('Your account is not allowed to see this report.'); }
    function forgetMonth(m) { if (store.list('Months').some(function (x) { return x.id === m; })) store.remove('Months', m); }
    function readMonth(month, force) {
      var row = store.list('Months').filter(function (x) { return x.id === month; })[0], recent = month >= addMonths(store.today().slice(0, 7), -1);
      if (row && !force && (!recent || store.time() - Number(row.readAt) < 10 * 6e4)) return JSON.parse(row.data);
      var data = store.readReport(month); if (!data.ok) return data;
      data.readAt = store.time();
      store.lock(function () { forgetMonth(month); store.insert('Months', { id: month, readAt: String(data.readAt), data: JSON.stringify(data) }); });
      return data;
    }
    function moneyFor(me, month, force) {
      var now = store.today().slice(0, 7); if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month || '')) month = now;
      var fin = me.roles.indexOf('finance') >= 0, rep = readMonth(month, force), lines = billLines(month);
      if (!fin) { rep = Object.assign({}, rep); delete rep.url; }
      var waiting = store.list('Requests').filter(function (r) { return ['pending', 'approved', 'voucher'].indexOf(r.status) >= 0 && !allocations(r).length; });
      return { month: month, tithes: tithesOf(month), report: rep, bills: lines, billsFrom: store.setting('billsFrom') || '', sundays: sundays(month).length,
        waiting: { count: waiting.length, total: waiting.reduce(function (a, r) { return a + Number(r.amount); }, 0), list: fin ? waiting.map(function (r) { return { id: r.id, payee: r.payee, description: r.description, amount: Number(r.amount), status: r.status }; }) : [] },
        year: store.list('Months').filter(function (x) { return x.id.slice(0, 4) === month.slice(0, 4); }).map(function (x) { var d = JSON.parse(x.data); return { month: x.id, money_in: d.money_in, money_out: d.money_out, general: d.general, remaining: d.remaining }; }).sort(function (a, b) { return a.month < b.month ? -1 : 1; }),
        editable: fin, billList: fin ? store.list('Bills') : [] };
    }
    act.money = function (me, p) { needReport(me); return moneyFor(me, p.month, !!p.refresh); };

    /* Details */
    act.history = function (me, p) { if (!sees(me, find(p.id))) fail('You cannot open this request.'); return store.list('Log').filter(function (l) { return l.requestId === p.id; }); };
    act.file = function (me, p) {
      var r = find(p.id); if (!sees(me, r)) fail('You cannot open this request.');
      if (!view(r).files.some(function (f) { return f.id === p.fileId; }) && formFiles(r).indexOf(p.fileId) < 0) fail('That file was not found.');
      return store.readFile(p.fileId);
    };

    /* Open rows from the old Google Form */
    act.formRows = function (me) {
      need(me, 'finance');
      var have = taken();
      return store.formRows().filter(function (f) { return !have[f.source]; });
    };
    function taken() { var have = {}; JSON.parse(store.setting('deletedForms') || '[]').forEach(function (k) { have[k] = 1; }); store.list('Requests').forEach(function (r) { if (r.source) have[r.source] = 1; }); return have; }
    act.importRows = function (me, p) {
      var rows = act.formRows(me).filter(function (f) { return (p.sources || []).indexOf(f.source) >= 0; });
      if (!rows.length) fail('Choose at least one request.');
      bring(rows, me);
      return snapshot(me);
    };
    // New Google Form requests come in by themselves, so people can keep using the form.
    function fromForm() {
      var since = store.setting('formSince'), have = taken(); if (!since) return 0;
      var rows = store.formRows().filter(function (f) { return !have[f.source] && f.sent >= since; }).reverse();
      if (rows.length) bring(rows, { name: 'Google Form', email: '' });
      return rows.length;
    }
    function bring(rows, who) {
      var added = rows.map(function (f) {
        var m = clean(f.ministry).toLowerCase(), side = 'Administration', area = 'Miscellaneous', unit = '', what = clean(f.description, 300), why = clean(f.purpose, 200), center = CENTERS.indexOf(f.center) >= 0 ? f.center : 'N/A';
        var words = (f.accountType + ' ' + what).toLowerCase();
        var kind = /snack|refresh|communion|meal|lunch|coffee/.test(what.toLowerCase()) ? 'food' : /^transport/.test(words) ? 'transport' : /^rental/.test(words) ? 'rental' : /^utilit/.test(words) ? 'utilities' : /^benevolent/.test(words) ? 'benevolent' : /^special/.test(words) ? 'event' : /^pastoral/.test(words) ? 'lovegift' : 'supplies';
        [['iswaat', 'iSWAAT'], ['iworship', 'iWORSHIP'], ['itech', 'iTECH'], ['ikids', 'iKIDS']].forEach(function (x) { if (m === x[0]) { side = 'Operation'; area = 'Worship'; unit = x[1]; } });
        if (m === 'missions') { side = 'Operation'; area = 'Evangelism'; unit = 'Mission Admin'; }
        if (m === 'finance') area = 'Ikthus Finance';
        if (m.indexOf('admin') === 0) area = 'Ikthus Admin';
        if (side === 'Administration' && kind === 'rental') { area = 'Rentals'; if (/city ?mall|robinson|cinema/.test(words)) { side = 'Operation'; area = 'Worship'; unit = 'Worship Admin'; } }
        if (why && (what.toLowerCase().indexOf(why.toLowerCase()) < 0)) what = what ? what + ' (' + why + ')' : why;
        var amount = Number(f.amount), r = { id: newId(), createdAt: store.now(), email: clean(f.email).toLowerCase(), submittedBy: f.name + ' (Google Form)', payee: clean(f.name, 80).toUpperCase(), type: TYPES.indexOf(clean(f.type)) >= 0 ? clean(f.type) : TYPES[0],
          center: center, side: side, area: area, unit: unit, kind: kind, description: clean(what, 300) || '(no description)', amount: String(amount > 0 ? Math.round(amount * 100) / 100 : 0),
          activityDate: f.activityDate || '', files: '[]', formReceipts: clean(f.receipts, 500), status: 'pending', account: suggestAccount(side, area, kind), fund: 'General Fund', source: f.source };
        store.insert('Requests', r); log(who, r.id, 'Brought in from the Google Form'); return r;
      });
      tell(whoHas('approver'), added.length === 1 ? 'For approval: ' + added[0].payee : added.length + ' requests for approval', ['From the Google Form:'].concat(added.map(function (r) { return r.payee + ', ' + (Number(r.amount) ? peso(r.amount) : 'no amount given') + ': ' + r.description; })));
    }

    /* Settings */
    act.settings = function (me) {
      need(me, 'admin');
      var s = {};
      EDITABLE_SETTINGS.forEach(function (k) { s[k] = store.setting(k) || ''; });
      s.nextCv = nextCv();
      return { settings: s, people: store.list('People').map(function (p) { return { email: p.email, name: p.name, roles: String(p.roles || '').split(',').filter(Boolean) }; }), automatic: store.list('Automatic') };
    };
    act.saveSettings = function (me, p) {
      need(me, 'admin');
      if (p.nextCv != null) {
        var n = Number(p.nextCv);
        if (!(n >= 1) || n % 1) fail('The next CV number must be a whole number.');
        if (n !== nextCv()) { store.setSetting('nextCv', String(n)); store.setSetting('freeCvs', '[]'); }
        if (nextCv() !== n) fail('CV ' + (nextCv() - 1) + ' is already used, so the next number is ' + nextCv() + '.');
      }
      ['preparedBy', 'preparedTitle', 'requestsSheet'].forEach(function (k) { if (p[k] != null) store.setSetting(k, clean(p[k], 300)); });
      return act.settings(me);
    };
    act.savePerson = function (me, p) {
      need(me, 'admin');
      var email = emailOf(p.email), name = clean(p.name, 80), roles = ROLES.filter(function (r) { return (p.roles || []).indexOf(r) >= 0; });
      if (!name) fail('Enter the person\'s name.');
      if (email === me.email && roles.indexOf('admin') < 0) fail('You cannot remove your own admin access. Ask another admin.');
      var known = person(email);
      if (known) store.update('People', known.id, { name: name, roles: roles.join(',') });
      else store.insert('People', { id: store.uid(), email: email, name: name, roles: roles.join(','), createdAt: store.now() });
      log(me, '', 'Access changed', email + ': ' + (roles.join(', ') || 'requester'));
      return act.settings(me);
    };

    // Turns the monthly report on or off for one person and leaves their other roles as they are.
    act.reportAccess = function (me, p) {
      need(me, 'admin');
      var known = person(clean(p.email, 120).toLowerCase()), email = known ? known.email : emailOf(p.email), roles = rolesOf(email).filter(function (r) { return r !== 'reports'; });
      if (!known && !p.on) fail('That person was not found.');
      if (p.on) roles.push('reports');
      if (known) store.update('People', known.id, { roles: roles.join(',') });
      else { var name = clean(p.name, 80); if (!name) fail('Enter the person\'s name.'); store.insert('People', { id: store.uid(), email: email, name: name, roles: 'reports', createdAt: store.now() }); }
      log(me, '', 'Report access ' + (p.on ? 'given' : 'removed'), email);
      return act.settings(me);
    };

    var READS = ['load', 'history', 'file', 'formRows', 'settings', 'money', 'tithes'];
    return {
      daily: function () { return store.lock(daily); }, fromForm: function () { return store.lock(fromForm); }, lateTithes: function () { return store.lock(lateTithes); },
      handle: function (action, payload, token) {
        payload = payload || {};
        if (Object.prototype.hasOwnProperty.call(pub, action)) return store.lock(function () { return pub[action](payload); });
        if (!Object.prototype.hasOwnProperty.call(act, action)) fail('Unknown action.');
        var run = function () { return act[action](authenticate(token), payload, token); };
        return READS.indexOf(action) >= 0 ? run() : store.lock(run);
      }
    };
  }

  return { INCOME: INCOME, WAYS: WAYS, NO_BOX: NO_BOX, DENOMINATIONS: DENOMINATIONS, create: create, ORG: ORG, ACCOUNTS: ACCOUNTS, FUNDS: FUNDS, CENTERS: CENTERS, TYPES: TYPES, KINDS: KINDS, STATUS: STATUS, kindsFor: kindsFor, sundays: sundays, addMonths: addMonths, monthIn: monthIn, weekLabel: weekLabel, fullDescription: fullDescription, formFiles: formFiles, md: md, suggestAccount: suggestAccount };
})();
if (typeof module !== 'undefined') module.exports = IkthusCore;
