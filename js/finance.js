/* Finance requisition: request, approve, voucher, release. */
(function () {
  'use strict';
  var I = Ikthus, S = I.S, C = IkthusCore, esc = I.esc, peso = I.peso, day = I.day, icon = I.icon;
  var F = { draft: null, tab: 'approved', picked: {}, search: '', atab: 'pending' };
  var by = function (st) { return S.requests.filter(function (r) { return r.status === st; }); };
  var get = function (id) { return S.requests.filter(function (r) { return r.id === id; })[0]; };
  var mine = function () { return S.requests.filter(function (r) { return r.email === S.me.email; }); };
  var place = function (r) { return r.area + (r.unit ? ' / ' + r.unit : ''); };
  var tidy = function (a) { return a.replace('Transporation', 'Transportation').replace('Maintenace', 'Maintenance').replace(' | ', ': '); };
  var opts = function (list, now, label) { return list.map(function (v) { return '<option value="' + esc(v) + '"' + (v === now ? ' selected' : '') + '>' + esc(label ? label(v) : v) + '</option>'; }).join(''); };
  var open = function (r) { return r.type === 'Cash Advance' && r.status === 'released' && !r.liquidatedAt; };
  function chip(r) { return '<span class="chip ' + r.status + '">' + C.STATUS[r.status] + '</span>'; }
  function sum(l) { return l.reduce(function (a, r) { return a + r.amount; }, 0); }
  function many(n, one, more) { return n + ' ' + (n === 1 ? one : more || one + 's'); }

  /* Home */
  function home() {
    var todo = [], w = by('pending').length, a = by('approved').length, v = by('voucher').length;
    if (I.has('approver') && w) todo.push(['approvals', 'check', many(w, 'request') + ' waiting for your approval', 'pending']);
    if (I.has('finance') && a) todo.push(['finance', 'cash', many(a, 'approved request') + ' to prepare', 'approved']);
    if (I.has('finance') && v) todo.push(['finance', 'print', many(v, 'voucher') + ' ready to release', 'voucher']);
    return (todo.length ? '<section class="todo">' + todo.map(function (t) { return '<button data-act="todo" data-view="' + t[0] + '" data-tab="' + t[3] + '">' + icon(t[1]) + '<span>' + t[2] + '</span>' + icon('next') + '</button>'; }).join('') + '</section>' : '') +
      '<section class="card fn"><div><h2>Finance requisition</h2><p class="soft">Ask for a cash advance or a reimbursement and follow it until it is released.</p></div><button class="btn main" data-act="startNew">' + icon('plus') + 'New request</button></section>' +
      (mine().length ? '<h2 class="sec">Your latest requests</h2>' + cards(mine().slice(0, 3)) : '');
  }

  /* Lists */
  function cards(list) {
    return '<div class="list">' + list.map(function (r) {
      return '<button class="row" data-act="open" data-id="' + r.id + '"><span class="grow"><strong>' + esc(r.description) + '</strong><small>' + esc(r.payee) + ', ' + esc(place(r)) + '</small></span><span class="end"><b>' + peso(r.amount) + '</b>' + chip(r) + '</span></button>';
    }).join('') + '</div>';
  }
  function empty(t, sub) { return '<div class="empty"><h2>' + t + '</h2><p class="soft">' + sub + '</p></div>'; }
  function myView() { var l = mine(); return head('My requests') + (l.length ? cards(l) : empty('No requests yet', 'When you send one, you can follow it here.') + '<p class="center"><button class="btn main" data-act="startNew">New request</button></p>'); }
  function head(t, sub) { return '<header class="page"><h1>' + t + '</h1>' + (sub ? '<p class="soft">' + sub + '</p>' : '') + '</header>'; }
  function tabs(list, now, act) { return '<div class="tabs" role="tablist">' + list.map(function (t) { return '<button role="tab" aria-selected="' + (t[0] === now) + '" data-act="' + act + '" data-tab="' + t[0] + '">' + t[1] + (t[2] ? ' <b class="count">' + t[2] + '</b>' : '') + '</button>'; }).join('') + '</div>'; }

  /* New request */
  function newView() {
    var d = F.draft || (F.draft = { step: 1 });
    var steps = d.side === 'Administration' ? 3 : 4, at = d.step === 4 ? steps : d.step;
    var top = '<header class="page"><div class="crumb">' + (d.step > 1 ? '<button class="btn back" data-act="stepBack">' + icon('back') + 'Back</button>' : '') + '<span class="soft">Step ' + at + ' of ' + steps + '</span></div>';
    if (d.step === 1) return top + '<h1>What is this request for?</h1></header><div class="pick two">' +
      pick('side', 'Operation', 'Worship, fellowship, discipleship, ministry and evangelism') + pick('side', 'Administration', 'Rentals, maintenance, transportation, benevolent and office needs') + '</div>';
    if (d.step === 2) return top + '<h1>' + (d.side === 'Operation' ? 'Which part of operation?' : 'Which part of administration?') + '</h1></header><div class="pick ' + (d.side === 'Operation' ? 'five' : 'three') + '">' + C.ORG[d.side].map(function (g) { return pick('area', g.area, g.purpose); }).join('') + '</div>';
    if (d.step === 3) return top + '<h1>Which team under ' + d.area + '?</h1></header><div class="pick three">' + C.ORG[d.side].filter(function (g) { return g.area === d.area; })[0].units.map(function (u) { return pick('unit', u, ''); }).join('') + '</div>';
    return top + '<h1>Request details</h1><p class="path">' + esc(d.side) + ' / ' + esc(d.area) + (d.unit ? ' / ' + esc(d.unit) : '') + '</p></header><form class="card form" data-form="request">' +
      '<fieldset class="seg"><legend>Type of request</legend>' + C.TYPES.map(function (t) { return '<label><input type="radio" name="type" value="' + t + '"' + ((d.type || C.TYPES[0]) === t ? ' checked' : '') + ' data-change="type"><span>' + t + '</span></label>'; }).join('') + '</fieldset>' +
      '<label>Amount (₱)<input name="amount" inputmode="decimal" required autocomplete="off" value="' + esc(d.amount) + '"></label>' +
      '<label>What is the money for?<select name="kind" required>' + (C.kindsFor(d.side, d.area).length > 1 ? '<option value="">Choose one</option>' : '') + opts(C.kindsFor(d.side, d.area), d.kind, function (k) { return C.KINDS[k]; }) + '</select></label>' +
      '<label class="full">Description<textarea name="description" rows="3" maxlength="300" required placeholder="Example: Refreshments for Jan 10 and 17">' + esc(d.description) + '</textarea></label>' +
      '<label>Name on the voucher<input name="payee" required maxlength="80" value="' + esc(d.payee || S.me.name) + '"></label>' +
      '<label>Date of activity<input type="date" name="activityDate" required value="' + esc(d.activityDate || S.today) + '"></label>' +
      '<label>Worship center<select name="center" required><option value="">Choose one</option>' + opts(C.CENTERS, d.center, function (c) { return c === 'N/A' ? 'Not for one center' : c; }) + '</select></label>' +
      '<div class="full"><span class="lab">Receipts <i id="need">' + need(d.type) + '</i></span><div class="files">' + (d.files || []).map(function (f, i) { return '<span class="file">' + icon('clip') + esc(f.name) + '<button type="button" data-act="dropFile" data-i="' + i + '" aria-label="Remove ' + esc(f.name) + '">×</button></span>'; }).join('') + '<label class="btn plain">' + icon('clip') + 'Add photo or PDF<input type="file" accept="image/*,application/pdf" multiple data-change="files" class="hide"></label></div></div>' +
      '<div class="full bar"><button class="btn main">Send for approval</button></div></form>';
  }
  function need(t) { return t === 'Reimbursement' ? 'Required. Please also keep the original.' : 'Optional for a cash advance'; }
  function pick(k, v, sub) { return '<button data-act="pick" data-k="' + k + '" data-v="' + esc(v) + '"><strong>' + esc(v) + '</strong>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</button>'; }
  function saveDraft() { var f = document.querySelector('[data-form=request]'); if (f) ['type', 'amount', 'kind', 'description', 'payee', 'activityDate', 'center'].forEach(function (k) { F.draft[k] = f.elements[k].value; }); }
  function readFile(file) {
    return new Promise(function (ok, no) {
      var r = new FileReader(); r.onerror = function () { no(new Error('That file could not be read.')); };
      r.onload = function () {
        if (file.type === 'application/pdf') { if (file.size > 5 * 1048576) return no(new Error('That PDF is larger than 5 MB.')); return ok({ name: file.name, mime: file.type, data: r.result.split(',')[1] }); }
        var im = new Image(); im.onerror = function () { no(new Error('That photo type is not supported. Please use JPG or PNG.')); };
        im.onload = function () { var k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); ok({ name: file.name.replace(/\.\w+$/, '') + '.jpg', mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.82).split(',')[1] }); };
        im.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }

  /* Approvals */
  function approvalsView() {
    var w = by('pending'), all = F.atab === 'all';
    return head('Approvals') + tabs([['pending', 'Waiting', w.length], ['all', 'All requests']], F.atab, 'atab') + (all ? cards(S.requests) : w.length ? '<div class="approve">' + w.slice().reverse().map(function (r) {
      return '<article class="card"><div class="amt">' + peso(r.amount) + '</div><h2>' + esc(r.description) + '</h2><dl><dt>For</dt><dd>' + esc(r.payee) + '</dd><dt>Under</dt><dd>' + esc(r.side) + ' / ' + esc(place(r)) + '</dd><dt>Type</dt><dd>' + esc(r.type) + '</dd><dt>Activity</dt><dd>' + esc(day(r.activityDate) || 'Not given') + '</dd><dt>Center</dt><dd>' + esc(r.center) + '</dd></dl>' + files(r) + (r.email === S.me.email ? '<p class="note">This is your own request. Finance will see that you approved it yourself.</p>' : '') +
        '<div class="bar"><button class="btn main" data-act="approve" data-id="' + r.id + '">Approve</button><button class="btn plain" data-act="askDecline" data-id="' + r.id + '">Decline</button><button class="btn link" data-act="open" data-id="' + r.id + '">Details</button></div></article>';
    }).join('') + '</div>' : empty('Nothing to approve', 'New requests will appear here, and you will get an email.'));
  }
  function files(r) {
    var l = (r.files || []).map(function (f) { return '<button class="file" data-act="file" data-id="' + r.id + '" data-file="' + esc(f.id) + '">' + icon('clip') + esc(f.name.replace(r.id + ' ', '')) + '</button>'; });
    (r.formReceipts || '').split(/[,\s]+/).filter(function (u) { return /^https:\/\/drive\.google\.com\//.test(u); }).forEach(function (u, i) { l.push('<a class="file" target="_blank" rel="noopener" href="' + esc(u) + '">' + icon('clip') + 'Form receipt ' + (i + 1) + '</a>'); });
    return l.length ? '<div class="files">' + l.join('') + '</div>' : '';
  }

  /* Finance */
  function financeView() {
    var lists = { approved: by('approved').reverse(), voucher: by('voucher').sort(function (a, b) { return a.cvNo - b.cvNo; }), receipts: S.requests.filter(open), released: by('released') };
    var t = F.tab, l = lists[t] || lists.approved, late = by('released').filter(function (r) { return r.report !== 'yes'; }), chosen = l.filter(function (r) { return F.picked[r.id]; });
    var out = head('Finance') + tabs([['approved', 'To prepare', lists.approved.length], ['voucher', 'To release', lists.voucher.length], ['receipts', 'Receipts due', lists.receipts.length], ['released', 'Released']], t, 'ftab');
    if (late.length) out += '<div class="warn"><div><strong>' + many(late.length, 'released request') + (late.length === 1 ? ' is' : ' are') + ' not in the financial report yet.</strong><p>' + esc(late[0].reportNote) + '</p></div><button class="btn plain" data-act="retry">Try again</button></div>';
    if (t === 'released') return out + '<label class="search"><span class="hide">Search</span><input type="search" placeholder="Search name, CV number or description" value="' + esc(F.search) + '" data-search></label><div id="released">' + releasedTable() + '</div>';
    if (t === 'receipts') return out + (l.length ? '<div class="table due">' + l.map(function (r) { return '<div class="tr"><div class="what"><strong>' + esc(r.payee) + '</strong><small>CV ' + esc(r.cvNo) + ', released ' + esc(day(r.releasedOn)) + '. ' + esc(r.description) + '</small></div><b class="num">' + peso(r.amount) + '</b><button class="btn plain" data-act="askSettle" data-id="' + r.id + '">Settle receipts</button></div>'; }).join('') + '</div>' : empty('No receipts due', 'Released cash advances wait here until their receipts are settled.'));
    if (!l.length) return out + empty(t === 'approved' ? 'Nothing to prepare' : 'Nothing to release', t === 'approved' ? 'Approved requests arrive here by themselves.' : 'Vouchers you prepare will wait here until the cash is handed over.') + (t === 'approved' ? formLink() : '');
    out += '<div class="tool"><label class="all"><input type="checkbox" data-change="all"' + (chosen.length === l.length ? ' checked' : '') + '>Select all</label><span class="soft">' + (chosen.length ? chosen.length + ' selected, ' + peso(sum(chosen)) : many(l.length, 'request') + ', ' + peso(sum(l))) + '</span></div>';
    out += '<div class="table">' + l.map(function (r) {
      return '<div class="tr edit' + (F.picked[r.id] ? ' on' : '') + '"><input type="checkbox" aria-label="Select ' + esc(r.payee) + '" data-change="one" data-id="' + r.id + '"' + (F.picked[r.id] ? ' checked' : '') + '><button class="what" data-act="open" data-id="' + r.id + '"><strong>' + (r.cvNo ? 'CV ' + esc(r.cvNo) + ', ' : '') + esc(r.payee) + '</strong><small>' + esc(r.description) + '</small><small>' + esc(place(r)) + ', ' + esc(r.type) + (r.ownApproval ? '. Approved by the requester' : '') + '</small></button><b class="num">' + peso(r.amount) + '</b>' +
        '<label><span>Account</span><select data-change="field" data-k="account" data-id="' + r.id + '">' + opts(C.ACCOUNTS, r.account, tidy) + '</select></label><label><span>Deduct from</span><select data-change="field" data-k="fund" data-id="' + r.id + '">' + opts(C.FUNDS, r.fund) + '</select></label></div>';
    }).join('') + '</div><div class="bar stick">' + (t === 'approved' ? '<button class="btn main" data-act="make"' + (chosen.length ? '' : ' disabled') + '>' + icon('print') + 'Prepare ' + (chosen.length ? many(chosen.length, 'voucher') : 'vouchers') + '</button>'
      : '<button class="btn main" data-act="askRelease"' + (chosen.length ? '' : ' disabled') + '>Mark as released</button><button class="btn plain" data-act="printPicked"' + (chosen.length ? '' : ' disabled') + '>' + icon('print') + 'Print</button>') + '</div>';
    return out + (t === 'approved' ? formLink() : '');
  }
  function formLink() { return '<p class="center"><button class="btn link" data-act="formRows">Bring in open requests from the old Google Form</button></p>'; }
  function releasedTable() {
    var q = F.search.toLowerCase(), l = by('released').filter(function (r) { return !q || (r.payee + ' cv ' + r.cvNo + ' ' + r.description + ' ' + r.account + ' ' + r.id).toLowerCase().indexOf(q) >= 0; });
    return l.length ? '<p class="soft">' + many(l.length, 'request') + ', ' + peso(sum(l)) + '</p>' + '<div class="table">' + l.map(function (r) { return '<button class="tr done" data-act="open" data-id="' + r.id + '"><span class="what"><strong>CV ' + esc(r.cvNo) + ', ' + esc(r.payee) + '</strong><small>' + esc(r.description) + '</small></span><b class="num">' + peso(r.amount) + '</b><span class="meta"><small>' + esc(tidy(r.account)) + '</small><small>' + esc(r.fund) + '</small></span><small>' + esc(day(r.releasedOn)) + '</small></button>'; }).join('') + '</div>' : empty('Nothing found', q ? 'Try another name or CV number.' : 'Released requests will be listed here.');
  }

  /* Voucher, laid out like the church cash voucher */
  function voucher(r) {
    var line = function (l, v) { return '<tr><td>' + l + '</td><td class="u">' + (v === '' || v == null ? '' : Number(v).toLocaleString('en-PH', { minimumFractionDigits: 2 })) + '</td></tr>'; }, op = r.side === 'Operation', amt = Number(r.amount).toLocaleString('en-PH', { minimumFractionDigits: 2 });
    var box = function (on) { return '<i class="box">' + (on ? '✓' : '') + '</i>'; }, date = day(r.cvDate), adv = r.type === 'Cash Advance';
    return '<section class="cv"><header>' + I.LOGO + '<div><b>IKTHUS DUMAGUETE</b><span>CASH VOUCHER</span></div></header><div class="to"><span>To:</span><b class="u">' + esc(r.payee) + '</b><span>Date:</span><b class="u">' + esc(date) + '</b><span>CV no:</span><b class="u">' + esc(r.cvNo) + '</b></div>' +
      '<div class="body"><div class="l"><h4>PARTICULARS</h4><div class="cost"><div>' + box(op) + 'Operational Cost<p>Purpose Category: <b class="u">' + (op ? esc(place(r)) : '') + '</b></p></div><div>' + box(!op) + 'Admin Cost<p>Account Name: <b class="u">' + (op ? '' : esc(r.area)) + '</b></p></div></div>' +
      '<div class="desc"><span>Description:</span><p>' + esc(r.description) + '</p></div><table>' + line('Cash Advance', adv ? r.amount : '') + line('Actual Expense', r.actual) + line('Amount Returned', r.returned) + line('Counterpart', '') + line('Reimbursement', adv ? '' : r.amount) + '</table></div><div class="r"><h4>AMOUNT</h4><b>' + amt + '</b></div></div>' +
      '<footer><div><span>Prepared by:</span><b class="u">' + esc(S.settings.preparedBy) + '</b><small>' + esc(S.settings.preparedTitle) + '</small><p>Date Prepared: <span class="u">' + esc(date) + '</span></p></div><div><span>Received by:</span><b class="u">' + esc(r.payee) + '</b><small>(Printed Name &amp; Signature)</small><p>Date Received: <span class="u"></span></p></div></footer></section>';
  }
  function sheets(list) { var o = ''; for (var i = 0; i < list.length; i += 2) o += '<div class="sheet">' + voucher(list[i]) + (list[i + 1] ? '<div class="cut"></div>' + voucher(list[i + 1]) : '') + '</div>'; return o; }
  function preview(ids) {
    var l = ids.map(get).filter(function (r) { return r && r.cvNo; }).sort(function (a, b) { return a.cvNo - b.cvNo; }); F.printing = l;
    I.dialog('<div class="dhead"><h2>' + many(l.length, 'voucher') + ', ' + many(Math.ceil(l.length / 2), 'page') + '</h2><button class="btn plain" data-act="close">Close</button><button class="btn main" data-act="print">' + icon('print') + 'Print</button></div><div class="preview">' + sheets(l) + '</div>', true);
  }

  /* One request */
  function detail(r) {
    var steps = ['pending', 'approved', 'voucher', 'released'], at = steps.indexOf(r.status), fin = I.has('finance') && (r.status === 'approved' || r.status === 'voucher'), own = r.email === S.me.email && r.status === 'pending';
    var row = function (k, v) { return v ? '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>' : ''; };
    return '<div class="dhead"><h2>' + peso(r.amount) + '</h2><button class="btn plain" data-act="close">Close</button></div><p class="big">' + esc(r.description) + '</p>' +
      (at < 0 ? '<p>' + chip(r) + (r.decisionNote ? ' ' + esc(r.decisionNote) : '') + '</p>' : '<ol class="track">' + ['Sent', 'Approved', 'Voucher', 'Released'].map(function (s, i) { return '<li class="' + (i <= at ? 'ok' : '') + '">' + s + '</li>'; }).join('') + '</ol>') +
      '<dl>' + row('Request', r.id) + row('For', r.payee) + row('Sent by', r.submittedBy) + row('Under', r.side + ' / ' + place(r)) + row('Type', r.type) + row('Purpose', C.KINDS[r.kind]) + row('Center', r.center) + row('Activity', day(r.activityDate)) + row('CV number', r.cvNo) + (S.me.roles.length ? row('Account', tidy(r.account)) + row('Deduct from', r.fund) : '') + row('Released', r.releasedOn && day(r.releasedOn) + ' by ' + r.releasedBy) + (r.liquidatedAt ? row('Actual expense', peso(r.actual)) + row('Returned', peso(r.returned)) : '') + (I.has('finance') ? row('In report', r.reportNote) : '') + '</dl>' + files(r) +
      '<div class="bar">' + (fin ? '<button class="btn plain" data-act="askEdit" data-id="' + r.id + '">Change details</button>' : '') + (r.cvNo && I.has('finance') && at >= 2 ? '<button class="btn plain" data-act="printOne" data-id="' + r.id + '">' + icon('print') + 'Voucher</button>' : '') + (own || fin ? '<button class="btn danger" data-act="askCancel" data-id="' + r.id + '">Cancel request</button>' : '') + '</div><h3>History</h3><ul class="log" id="log"><li class="soft">Loading…</li></ul>';
  }
  function ask(title, body, form, id, btn, danger) { I.dialog('<form data-form="' + form + '" data-id="' + (id || '') + '"><h2>' + title + '</h2>' + body + '<div class="bar"><button class="btn ' + (danger ? 'danger' : 'main') + '">' + btn + '</button><button type="button" class="btn plain" data-act="close">Not now</button></div></form>'); }
  function done(msg) { return function () { I.closeDialog(); I.render(); I.toast(msg); }; }
  var reason = function (l) { return '<label>' + l + '<textarea name="note" rows="3" maxlength="300" required></textarea></label>'; };
  var picked = function () { return Object.keys(F.picked).filter(function (id) { return F.picked[id] && get(id) && get(id).status === F.tab; }).sort(); };

  document.addEventListener('input', function (e) { if (e.target.matches('[data-search]')) { F.search = e.target.value; document.getElementById('released').innerHTML = releasedTable(); } });
  window.addEventListener('afterprint', function () { document.getElementById('print').innerHTML = ''; });

  I.add({
    nav: function () {
      var n = [{ view: 'new', label: 'New request', icon: 'plus' }, { view: 'mine', label: 'My requests', icon: 'list' }];
      if (I.has('approver')) n.push({ view: 'approvals', label: 'Approvals', icon: 'check', count: by('pending').length });
      if (I.has('finance')) n.push({ view: 'finance', label: 'Finance', icon: 'cash', count: by('approved').length + by('voucher').length });
      return n;
    },
    home: home, views: { 'new': newView, mine: myView, approvals: approvalsView, finance: financeView },
    actions: {
      startNew: function () { F.draft = null; I.go('new'); },
      todo: function (el) { if (el.dataset.view === 'finance') F.tab = el.dataset.tab; else F.atab = 'pending'; I.go(el.dataset.view); },
      pick: function (el) { var d = F.draft, k = el.dataset.k; if (d[k] !== el.dataset.v) { if (k === 'side') { d.area = d.unit = d.kind = ''; } if (k === 'area') { d.unit = d.kind = ''; } } d[k] = el.dataset.v; d.step = k === 'side' ? 2 : k === 'area' && d.side === 'Operation' ? 3 : 4; I.render(); window.scrollTo(0, 0); },
      stepBack: function () { saveDraft(); var d = F.draft; d.step = d.step === 4 ? (d.side === 'Operation' ? 3 : 2) : d.step - 1; I.render(); },
      dropFile: function (el) { saveDraft(); F.draft.files.splice(Number(el.dataset.i), 1); I.render(); },
      atab: function (el) { F.atab = el.dataset.tab; I.render(); }, ftab: function (el) { F.tab = el.dataset.tab; F.picked = {}; I.render(); },
      open: function (el) { var r = get(el.dataset.id); I.dialog(detail(r)); I.send('history', { id: r.id }).then(function (l) { var u = document.getElementById('log'); if (u) u.innerHTML = l.map(function (x) { return '<li><b>' + esc(x.action) + '</b> ' + esc(x.who) + ', ' + esc(new Date(x.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + (x.note ? '<br>' + esc(x.note) : '') + '</li>'; }).join(''); }, function (e) { I.toast(e.message, true); }); },
      file: function (el) {
        I.call('file', { id: el.dataset.id, fileId: el.dataset.file }, function (f) {
          var bytes = Uint8Array.from(atob(f.data), function (c) { return c.charCodeAt(0); }), url = URL.createObjectURL(new Blob([bytes], { type: f.mime }));
          I.dialog('<div class="dhead"><h2>Receipt</h2><button class="btn plain" data-act="close">Close</button></div>' + (/^image\//.test(f.mime) ? '<img class="receipt" alt="Receipt" src="' + url + '">' : '<p><a class="btn main" target="_blank" rel="noopener" href="' + url + '">Open the PDF</a></p>'), true);
        });
      },
      approve: function (el) { I.call('decide', { id: el.dataset.id, approve: true }, done('Approved and sent to Finance.')); },
      askDecline: function (el) { ask('Decline this request?', reason('Reason, which the requester will see'), 'decline', el.dataset.id, 'Decline', true); },
      askCancel: function (el) { ask('Cancel this request?', reason('Reason'), 'cancel', el.dataset.id, 'Cancel request', true); },
      askEdit: function (el) { var r = get(el.dataset.id); ask('Change details', '<label>Description<textarea name="description" rows="3" maxlength="300" required>' + esc(r.description) + '</textarea></label><label>Amount (₱)<input name="amount" inputmode="decimal" required value="' + r.amount + '"></label><label>Reason, if the amount changes<input name="note" maxlength="300"></label><p class="note">A higher amount goes back to the approver first.</p>', 'edit', r.id, 'Save changes'); },
      make: function () { var ids = picked(); I.call('makeVouchers', { ids: ids }, function () { F.tab = 'voucher'; F.picked = {}; ids.forEach(function (id) { F.picked[id] = true; }); I.render(); preview(ids); }); },
      printPicked: function () { preview(picked()); }, printOne: function (el) { preview([el.dataset.id]); },
      print: function () { if (S.demo && window.self !== window.top) return I.toast('This preview window cannot print. Printing works on the app\'s own website.', true); document.getElementById('print').innerHTML = sheets(F.printing); window.print(); },
      askRelease: function () { var l = picked().map(get); ask('Release ' + many(l.length, 'voucher') + '?', '<p class="big">' + peso(sum(l)) + '</p><p>Confirm that the cash was handed over. The app will add ' + (l.length === 1 ? 'it' : 'them') + ' to the financial report and tell the ' + (l.length === 1 ? 'requester.' : 'requesters.') + '</p>', 'release', '', 'Yes, released'); },
      askSettle: function (el) { var r = get(el.dataset.id); ask('Settle receipts', '<p>' + esc(r.payee) + ' received ' + peso(r.amount) + ' under CV ' + esc(r.cvNo) + '.</p><label>Total of the receipts (₱)<input name="actual" inputmode="decimal" required></label><p class="note">The app works out the change to be returned.</p>', 'settle', r.id, 'Save'); },
      retry: function () { I.call('retryReport', {}, function () { I.render(); var n = by('released').filter(function (r) { return r.report !== 'yes'; }); I.toast(n.length ? n[0].reportNote : 'All released requests are in the report.', !!n.length); }); },
      formRows: function () { I.call('formRows', {}, function (l) { if (!l.length) return I.toast('There are no open requests in the Google Form list.'); I.dialog('<form data-form="import"><h2>Open Google Form requests</h2><p class="soft">Choose the ones to send for approval.</p><div class="imports">' + l.map(function (f) { return '<label><input type="checkbox" name="s" value="' + esc(f.source) + '"><span><b>' + esc(f.name) + ', ' + peso(f.amount) + '</b><small>' + esc(f.description) + (f.submitted ? '. Sent ' + esc(f.submitted) : '') + '</small></span></label>'; }).join('') + '</div><div class="bar"><button class="btn main">Send for approval</button><button type="button" class="btn plain" data-act="close">Not now</button></div></form>'); }); }
    },
    changes: {
      type: function (el) { document.getElementById('need').textContent = need(el.value); },
      files: function (el) { saveDraft(); var d = F.draft, l = Array.prototype.slice.call(el.files, 0, 5 - (d.files || []).length); Promise.all(l.map(readFile)).then(function (a) { d.files = (d.files || []).concat(a); I.render(); }, function (e) { I.toast(e.message, true); }); },
      one: function (el) { F.picked[el.dataset.id] = el.checked; I.render(); }, all: function (el) { by(F.tab).forEach(function (r) { F.picked[r.id] = el.checked; }); I.render(); },
      field: function (el) { var p = { id: el.dataset.id }; p[el.dataset.k] = el.value; I.call('edit', p).then(function (d) { if (!d) I.render(); }); }
    },
    forms: {
      request: function () {
        saveDraft(); var d = F.draft; if (d.type === 'Reimbursement' && !(d.files || []).length) return I.toast('Attach a photo of the receipt for a reimbursement.', true);
        I.call('submit', d, function () { F.draft = null; I.go('mine'); I.toast('Sent for approval.'); });
      },
      decline: function (f) { I.call('decide', { id: f.dataset.id, approve: false, note: f.note.value }, done('Declined. The requester was told why.')); },
      cancel: function (f) { I.call('cancel', { id: f.dataset.id, note: f.note.value }, done('Request cancelled.')); },
      edit: function (f) { I.call('edit', { id: f.dataset.id, description: f.description.value, amount: f.amount.value, note: f.note.value }, function () { var back = get(f.dataset.id).status === 'pending'; done(back ? 'Saved and sent back for approval.' : 'Changes saved.')(); }); },
      release: function () { I.call('release', { ids: picked() }, function () { F.picked = {}; var late = by('released').filter(function (r) { return r.report !== 'yes'; }); done(late.length ? 'Released. The report still needs attention.' : 'Released and added to the financial report.')(); }); },
      settle: function (f) { var id = f.dataset.id; I.call('liquidate', { id: id, actual: f.actual.value }, function () { var r = get(id); done(r.actual > r.amount ? 'Saved. The receipts are ' + peso(r.actual - r.amount) + ' over the advance.' : 'Saved. Change to return: ' + peso(r.returned) + '.')(); }); },
      'import': function (f) { var s = Array.prototype.map.call(f.querySelectorAll('[name=s]:checked'), function (x) { return x.value; }); if (!s.length) return I.toast('Choose at least one request.', true); I.call('importRows', { sources: s }, done('Sent for approval.')); }
    }
  });
})();
