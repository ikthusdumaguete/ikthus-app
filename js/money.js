/* Monthly money report: in, out, what is left, and the bills still to pay. */
(function () {
  'use strict';
  var I = Ikthus, S = I.S, C = IkthusCore, esc = I.esc, peso = I.peso, icon = I.icon, M = { data: null, month: '' };
  var may = function () { return I.has('finance') || I.has('reports'); };
  var name = function (m, short) { return new Date(m + '-01T00:00:00').toLocaleDateString('en-US', short ? { month: 'short' } : { month: 'long', year: 'numeric' }); };
  var rule = { month: 'per month', week: 'per week', sunday: 'per Sunday' };
  function load(month, refresh) { M.month = month || M.month || S.today.slice(0, 7); I.call('money', { month: M.month, refresh: !!refresh }, show); }
  function show(d) { M.data = d; M.month = d.month; M.who = S.me.email; I.closeDialog(); I.render(); }
  function sum(l, k) { return l.reduce(function (a, x) { return a + x[k]; }, 0); }
  function state(b) {
    if (!b.left) return ['released', 'Paid']; if (b.open) return ['approved', { pending: 'Requested, waiting for approval', approved: 'Approved, not released', voucher: 'Voucher ready, not released' }[b.state]];
    return b.auto ? ['', 'Comes automatically'] : ['pending', b.paid ? 'Partly paid' : 'Not requested yet'];
  }
  function view() {
    if (!may()) return ''; if (!M.data || M.who !== S.me.email) { setTimeout(function () { if (S.view === 'money' && !S.busy) load(); }, 0); return head('') + '<p class="soft">Reading the financial report…</p>'; }
    return head(tools()) + body(M.data);
  }
  function head(extra) { return '<header class="page mhead"><h1>Monthly report</h1>' + extra + '</header>'; }
  function tools() { return '<div class="months"><button class="btn plain" data-act="moneyMove" data-n="-1" aria-label="Month before">' + icon('back') + '</button><label><span class="hide">Month</span><input type="month" value="' + M.month + '" min="2026-01" data-change="moneyMonth"></label><button class="btn plain" data-act="moneyMove" data-n="1" aria-label="Next month">' + icon('next') + '</button></div>'; }
  function body(d) {
    var r = d.report, b = d.bills, left = b ? sum(b, 'left') : 0, o = '<h2 class="mname">' + name(d.month) + '</h2>';
    if (!r.ok) o += '<div class="warn"><div><strong>' + esc(r.message) + '</strong><p>Money in and out will show once the report exists.</p></div></div>';
    else o += '<section class="sums"><div><span>Total in</span><b>' + peso(r.money_in) + '</b></div><div><span>Total out</span><b>' + peso(r.money_out) + '</b></div><div class="key"><span>General Fund remaining</span><b>' + peso(r.general) + '</b><small>All funds: ' + peso(r.remaining) + '</small></div>' +
      (b ? '<div class="key"><span>Still to pay this month</span><b>' + peso(left) + '</b><small class="' + (r.general - left < 0 ? 'short' : '') + '">' + (r.general - left < 0 ? 'Short by ' + peso(left - r.general) : 'Leaves ' + peso(r.general - left)) + '</small></div>' : '') + '</section>';
    if (b) o += '<section class="card"><div class="shead"><h2>Monthly bills</h2>' + (d.editable ? '<button class="btn plain noprint" data-act="bill">Add a bill</button>' : '') + '</div><p class="soft">' + name(d.month) + ' has ' + d.sundays + ' Sundays.</p><div class="bills"><div class="bh"><span>Bill</span><span>To pay</span><span>Released</span><span>Still to pay</span></div>' + b.map(function (x) {
      var s = state(x), tag = d.editable ? 'button' : 'div';
      return '<' + tag + ' class="bl"' + (d.editable ? ' data-act="billMonth" data-id="' + esc(x.id) + '"' : '') + '><span class="what"><strong>' + esc(x.name) + '</strong><small>' + peso(x.amount) + ' ' + rule[x.per] + (x.per !== 'month' ? ' × ' + x.count : '') + (x.due !== x.usual ? ', changed this month' : '') + (x.note ? '. ' + esc(x.note) : '') + '</small><span class="chip ' + s[0] + '">' + s[1] + '</span></span><span class="n" data-l="To pay">' + peso(x.due) + '</span><span class="n" data-l="Released">' + peso(x.paid) + '</span><b class="n" data-l="Still to pay">' + peso(x.left) + '</b></' + tag + '>';
    }).join('') + '<div class="bl total"><strong>Total</strong><span class="n" data-l="To pay">' + peso(sum(b, 'due')) + '</span><span class="n" data-l="Released">' + peso(sum(b, 'paid')) + '</span><b class="n" data-l="Still to pay">' + peso(left) + '</b></div></div></section>';
    else o += '<p class="soft">Monthly bills are tracked from ' + (d.billsFrom ? name(d.billsFrom) : 'the month you add the first one') + '.</p>' + (d.editable && !d.billsFrom ? '<p><button class="btn plain" data-act="bill">Add a bill</button></p>' : '');
    if (d.waiting.count) o += '<section class="card"><h2>Other requests not released yet: ' + peso(d.waiting.total) + '</h2><p class="soft">These are not part of the monthly bills above.</p>' + (d.waiting.list.length ? '<ul class="plain">' + d.waiting.list.map(function (x) { return '<li><span>' + esc(x.payee) + ': ' + esc(x.description) + ' <small>' + C.STATUS[x.status] + '</small></span><b>' + (x.amount ? peso(x.amount) : 'No amount yet') + '</b></li>'; }).join('') + '</ul>' : '') + '</section>';
    if (r.ok) o += '<div class="cols"><section class="card"><h2>What each fund has</h2><ul class="plain">' + r.funds.map(function (f) { return '<li><span>' + esc(f.name) + '</span><b>' + peso(f.end) + '</b></li>'; }).join('') + '</ul></section><section class="card"><h2>Where money went</h2><ul class="plain">' + r.outBy.map(function (f) { return '<li><span>' + esc(f.name.replace(' | ', ': ').replace('Transporation', 'Transportation')) + '</span><b>' + peso(f.amount) + '</b></li>'; }).join('') + '</ul></section></div>';
    var y = d.month.slice(0, 4), last = y === S.today.slice(0, 4) ? S.today.slice(0, 7) : y < S.today.slice(0, 4) ? y + '-12' : '', have = {}; d.year.forEach(function (x) { have[x.month] = x; });
    var list = []; for (var i = 1; i <= 12; i++) { var m = y + '-' + ('0' + i).slice(-2); if (have[m] || m <= last) list.push(m); }
    M.missing = list.filter(function (m) { return !have[m]; });
    if (list.length) o += '<section class="card"><div class="shead"><h2>' + y + ' by month</h2>' + (M.missing.length > 0 ? '<button class="btn plain noprint" data-act="moneyAll">Load all months</button>' : '') + '</div><table class="ytable"><thead><tr><th>Month</th><th>In</th><th>Out</th><th>General Fund</th></tr></thead><tbody>' + list.map(function (m) { var x = have[m]; return '<tr' + (m === d.month ? ' class="on"' : '') + '><th scope="row">' + name(m, true) + '</th>' + (x ? '<td>' + peso(x.money_in) + '</td><td>' + peso(x.money_out) + '</td><td>' + (x.general == null ? '' : peso(x.general)) + '</td>' : '<td colspan="3" class="soft">Not loaded</td>') + '</tr>'; }).join('') + '</tbody></table></section>';
    o += '<p class="soft small">Transfers between funds and bank movements are not counted as money in or out.' + (r.ok ? ' Read from ' + (r.url ? '<a target="_blank" rel="noopener" href="' + esc(r.url) + '">' + esc(r.name) + '</a>' : esc(r.name)) + (r.readAt ? ' at ' + new Date(r.readAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '') + '.' : '') + '</p><div class="bar noprint"><button class="btn plain" data-act="moneyFresh">Read the report again</button><button class="btn plain" data-act="moneyPrint">' + icon('print') + 'Print</button></div>';
    return o;
  }
  function get(id) { return S.requests.filter(function (r) { return r.id === id; })[0]; }
  function billDialog(b) {
    I.dialog('<form data-form="bill" data-id="' + esc(b.id || '') + '"><h2>' + (b.id ? 'Change bill' : 'Add a monthly bill') + '</h2><label>Name<input name="title" required maxlength="80" value="' + esc(b.name) + '"></label><label>Amount (₱)<input name="amount" inputmode="decimal" required value="' + esc(b.amount) + '"></label><label>How often<select name="per">' + [['month', 'Every month'], ['sunday', 'Every Sunday'], ['week', 'Every week']].map(function (x) { return '<option value="' + x[0] + '"' + (b.per === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label><label>Words that identify it in a request<input name="words" maxlength="200" value="' + esc(b.words) + '" placeholder="Example: housing allowance"></label><p class="note">When a request has these words, the app counts it toward this bill. Separate choices with a comma.</p>' + (b.id ? '<fieldset class="roles"><label><input type="checkbox" name="active"' + (b.active !== 'no' ? ' checked' : '') + '>We still pay this</label></fieldset>' : '') + '<div class="bar"><button class="btn main">Save</button><button type="button" class="btn plain" data-act="close">Not now</button></div></form>');
  }
  I.add({
    nav: function () { return may() ? [{ view: 'money', label: 'Report', icon: 'chart' }] : []; },
    home: function () { return may() ? '<section class="card fn"><div><h2>Monthly report</h2><p class="soft">See the total in and out, what is left, and the bills still to pay.</p></div><button class="btn plain" data-act="go" data-view="money">Open report</button></section>' : ''; },
    views: { money: view },
    actions: {
      moneyMove: function (el) { load(C.addMonths(M.month, Number(el.dataset.n))); }, moneyFresh: function () { load(M.month, true); },
      moneyAll: function () { var q = M.missing.slice(), at = M.month; (function next() { if (!q.length) return load(at); var m = q.shift(); I.toast('Reading ' + name(m) + '…'); I.call('money', { month: m }, function (d) { next(d); }).then(function (d) { if (!d) load(at); }); })(); },
      moneyPrint: function () { if (S.demo && window.self !== window.top) return I.toast('This preview window cannot print. Printing works on the app\'s own website.', true); document.getElementById('print').innerHTML = '<div class="mprint"><h1>Ikthus monthly report</h1>' + body(M.data) + '</div>'; window.print(); },
      bill: function (el) { billDialog(M.data.billList.filter(function (b) { return b.id === el.dataset.id; })[0] || { per: 'month' }); },
      billMonth: function (el) {
        var b = M.data.bills.filter(function (x) { return x.id === el.dataset.id; })[0];
        I.dialog('<form data-form="billMonth" data-id="' + esc(b.id) + '"><h2>' + esc(b.name) + ', ' + name(M.month) + '</h2><p>Usual: ' + peso(b.usual) + '</p><label>To pay this month (₱)<input name="due" inputmode="decimal" value="' + (b.due !== b.usual ? b.due : '') + '" placeholder="' + b.usual + '"></label><label>Already paid outside the app (₱)<input name="paid" inputmode="decimal" value="' + (b.outside || '') + '" placeholder="0"></label><label>Note<input name="note" maxlength="200" value="' + esc(b.note) + '"></label><p class="note">These change ' + name(M.month) + ' only. Requests released in the app are counted by themselves.</p><div class="bar"><button class="btn main">Save</button>' + (b.auto ? '' : '<button type="button" class="btn plain" data-act="bill" data-id="' + esc(b.id) + '">Change the bill itself</button>') + '<button type="button" class="btn plain" data-act="close">Not now</button></div></form>');
      },
      billFor: function (el) {
        var r = get(el.dataset.id), draw = function (d) {
          var at = {}, m = r.bills && r.bills.length ? r.bills[0].month : (r.activityDate || S.today).slice(0, 7), ms = []; (r.bills || []).forEach(function (x) { at[x.bill] = x.amount; });
          if (d.billsFrom && m < d.billsFrom) m = d.billsFrom; for (var i = -2; i <= 2; i++) { var x = C.addMonths(m, i); if (!d.billsFrom || x >= d.billsFrom) ms.push(x); }
          I.dialog('<form data-form="billFor" data-id="' + r.id + '"><h2>Does this pay a monthly bill?</h2><p>' + esc(r.payee) + ', ' + peso(r.amount) + '<br>' + esc(r.description) + '</p><label>Month it pays for<select name="month">' + ms.map(function (x) { return '<option value="' + x + '"' + (x === m ? ' selected' : '') + '>' + name(x) + '</option>'; }).join('') + '</select></label>' + d.billList.filter(function (b) { return b.active !== 'no'; }).map(function (b) { return '<label>' + esc(b.name) + ' (₱)<input name="part" data-bill="' + esc(b.id) + '" inputmode="decimal" placeholder="0" value="' + (at[b.id] || '') + '"></label>'; }).join('') + '<p class="note">Leave all of them empty if it is not a monthly bill.</p><div class="bar"><button class="btn main">Save</button><button type="button" class="btn plain" data-act="close">Not now</button></div></form>');
        };
        if (M.data && M.who === S.me.email) draw(M.data); else I.call('money', { month: S.today.slice(0, 7) }, function (d) { M.data = d; M.month = d.month; M.who = S.me.email; draw(d); });
      }
    },
    changes: { moneyMonth: function (el) { if (el.value) load(el.value); } },
    forms: {
      bill: function (f) { var e = f.elements; I.call('saveBill', { id: f.dataset.id, name: e.title.value, amount: e.amount.value, per: e.per.value, words: e.words.value, active: e.active ? e.active.checked : true, month: M.month }, function (d) { show(d); I.toast('Saved.'); }); },
      billMonth: function (f) { var e = f.elements; I.call('saveBillMonth', { id: f.dataset.id, month: M.month, due: e.due.value, paid: e.paid.value, note: e.note.value }, function (d) { show(d); I.toast('Saved.'); }); },
      billFor: function (f) { I.call('setBills', { id: f.dataset.id, month: f.elements.month.value, parts: Array.prototype.map.call(f.querySelectorAll('[name=part]'), function (x) { return { bill: x.dataset.bill, amount: x.value }; }) }, function () { M.data = null; I.closeDialog(); I.render(); I.toast('Saved.'); }); }
    }
  });
  // Fresh numbers each time the report is opened from another screen.
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-view=money]'); if (b && S.view !== 'money') M.data = null; }, true);
})();
