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
  function head(extra) { return '<header class="page mhead"><h1>' + (M.data && extra ? name(M.data.month) : 'Monthly report') + '</h1>' + extra + '</header>'; }
  function tools() { return '<div class="htools">' + (I.has('admin') ? '<button class="btn plain" data-act="access">' + icon('people') + 'Who can see this</button>' : '') + '<div class="months"><button class="btn plain" data-act="moneyMove" data-n="-1" aria-label="Month before">' + icon('back') + '</button><label><span class="hide">Month</span><input type="month" value="' + M.month + '" min="2026-01" data-change="moneyMonth"></label><button class="btn plain" data-act="moneyMove" data-n="1" aria-label="Next month">' + icon('next') + '</button></div></div>'; }
  // One color per kind of expense, the same every month. Checked to stay apart for color-blind readers in this order.
  var GROUPS = [['General', '#0a8ea3', /^General/], ['Personnel', '#eb6834', /^Personnel/], ['Worship', '#4a3aa7', /^Worship/], ['Ministry', '#eda100', /^Ministry/], ['Discipleship', '#1b7f4d', /^Discipleship/], ['Missions', '#e87ba4', /^Mission/], ['Other', '#8fa3a9', /./]];
  var tidy = function (n) { return n.replace('Transporation', 'Transportation').replace('Maintenace', 'Maintenance'); };
  function groups(r) {
    var g = GROUPS.map(function (x) { return { name: x[0], color: x[1], total: 0, list: [] }; });
    r.outBy.forEach(function (o) { for (var i = 0; !GROUPS[i][2].test(o.name); i++); g[i].total += o.amount; g[i].list.push({ name: tidy(o.name).replace(/^[^|]*\| /, ''), amount: o.amount }); });
    return g.filter(function (x) { return x.total > 0; });
  }
  function share(n, t) { var p = n / t * 100; return p > 0 && p < 1 ? 'under 1%' : Math.round(p) + '%'; }
  function pie(g, total) {
    var at = 0, P = function (a, r) { return (100 + r * Math.sin(a)).toFixed(2) + ' ' + (100 - r * Math.cos(a)).toFixed(2); };
    return '<div class="pie"><svg viewBox="0 0 200 200" role="img" aria-label="Pie graph of where money went. The same amounts are listed beside it.">' + g.map(function (x, i) {
      var from = at / total * 2 * Math.PI; at += x.total; var to = at / total * 2 * Math.PI, big = to - from > Math.PI ? 1 : 0;
      return g.length === 1 ? '<circle data-slice="0" cx="100" cy="100" r="76" fill="none" stroke="' + x.color + '" stroke-width="44"/>' : '<path data-slice="' + i + '" fill="' + x.color + '" d="M' + P(from, 98) + 'A98 98 0 ' + big + ' 1 ' + P(to, 98) + 'L' + P(to, 54) + 'A54 54 0 ' + big + ' 0 ' + P(from, 54) + 'Z"/>';
    }).join('') + '</svg><div class="mid" aria-live="polite"><small>Total out</small><b>' + peso(total) + '</b></div></div>';
  }
  function spent(d, print) {
    var r = d.report, g = groups(r), total = r.money_out; M.g = g;
    if (!g.length) return '<section class="card"><h2>Where money went</h2><p class="soft">Nothing was released in ' + name(d.month) + ' yet. The pie graph shows once there is an expense.</p></section>';
    return '<section class="card"><h2>Where money went</h2><div class="spent">' + pie(g, total) + '<div class="keys">' + g.map(function (x, i) {
      return '<details data-slice="' + i + '"' + (print ? ' open' : '') + '><summary><i style="background:' + x.color + '"></i><span class="grow">' + x.name + '</span><b>' + peso(x.total) + '</b><span class="pct">' + share(x.total, total) + '</span></summary><ul>' + x.list.map(function (l) { return '<li><span>' + esc(l.name) + '</span><span>' + peso(l.amount) + '</span></li>'; }).join('') + '</ul></details>';
    }).join('') + '<p class="soft small noprint">Tap a line to see what is in it.</p></div></div></section>';
  }
  function short(n) { return n >= 1e6 ? n / 1e6 + 'M' : n >= 1000 ? n / 1000 + 'k' : String(n); }
  function yearCard(d, print) {
    var y = d.month.slice(0, 4), last = y === S.today.slice(0, 4) ? S.today.slice(0, 7) : y < S.today.slice(0, 4) ? y + '-12' : '', have = {}; d.year.forEach(function (x) { have[x.month] = x; });
    var list = []; for (var i = 1; i <= 12; i++) { var m = y + '-' + ('0' + i).slice(-2); if (have[m] || m <= last) list.push(m); }
    M.missing = list.filter(function (m) { return !have[m]; }); if (!list.length) return '';
    var top = Math.max.apply(null, d.year.map(function (x) { return Math.max(x.money_in, x.money_out); })), step = [1, 2, 5, 10].map(function (k) { return k * Math.pow(10, Math.floor(Math.log10(top / 4 || 1))); }).filter(function (k) { return k * 4 >= top; })[0] || 1, max = Math.max(step, Math.ceil(top / step) * step), lines = []; for (var v = 0; v <= max; v += step) lines.push(v);
    return '<section class="card"><div class="shead"><h2>Money in and out, ' + y + '</h2>' + (M.missing.length ? '<button class="btn plain noprint" data-act="moneyAll">Load all months</button>' : '') + '</div>' +
      (top > 0 ? '<div class="legend"><span><i class="in"></i>In</span><span><i class="outc"></i>Out</span><span class="read noprint" id="read">Point at a month to see it</span></div><div class="plot"><div class="grid">' + lines.map(function (v) { return '<div style="bottom:' + v / max * 100 + '%"><small>' + short(v) + '</small></div>'; }).join('') + '</div><div class="barsy">' + list.map(function (m) { var x = have[m]; return '<button class="mcol' + (m === d.month ? ' on' : '') + '" data-act="moneyGo" data-m="' + m + '" aria-label="' + name(m) + (x ? ', in ' + peso(x.money_in) + ', out ' + peso(x.money_out) : ', not loaded') + '"><span class="pair">' + (x ? '<i class="in" style="height:' + x.money_in / max * 100 + '%"></i><i class="outc" style="height:' + x.money_out / max * 100 + '%"></i>' : '') + '</span><small>' + name(m, true) + '</small></button>'; }).join('') + '</div></div>' : '') +
      '<details class="nums"' + (print ? ' open' : '') + '><summary>See the numbers</summary><table class="ytable"><thead><tr><th>Month</th><th>In</th><th>Out</th><th>General Fund</th></tr></thead><tbody>' + list.map(function (m) { var x = have[m]; return '<tr' + (m === d.month ? ' class="on"' : '') + '><th scope="row">' + name(m, true) + '</th>' + (x ? '<td>' + peso(x.money_in) + '</td><td>' + peso(x.money_out) + '</td><td>' + (x.general == null ? '' : peso(x.general)) + '</td>' : '<td colspan="3" class="soft">Not loaded</td>') + '</tr>'; }).join('') + '</tbody></table></details></section>';
  }
  function body(d, print) {
    var r = d.report, b = d.bills, left = b ? sum(b, 'left') : 0, o = '', due = b ? sum(b, 'due') : 0, done = due - left;
    var before = d.year.filter(function (x) { return x.month === C.addMonths(d.month, -1); })[0], than = function (now, k) { if (!before || !now || d.month === S.today.slice(0, 7) && S.today.slice(8) < '25') return ''; var n = now - before[k]; return '<small>' + peso(Math.abs(n)) + (n < 0 ? ' less' : ' more') + ' than ' + name(before.month, true) + '</small>'; };
    if (!r.ok) o += '<div class="warn"><div><strong>' + esc(r.message) + '</strong><p>Money in and out will show once the report exists.</p></div></div>';
    else o += '<section class="hero"><div class="left"><span>General Fund remaining</span><b>' + peso(r.general) + '</b><small>All funds together: ' + peso(r.remaining) + '</small></div>' +
      (b ? '<div class="after"><span>After paying this month\'s bills</span><b class="' + (r.general - left < 0 ? 'short' : '') + '">' + (r.general - left < 0 ? 'Short by ' + peso(left - r.general) : peso(r.general - left)) + '</b><small>' + (left ? 'Still to pay: ' + peso(left) : 'All bills are paid') + '</small></div>' : '') + '</section>' +
      '<section class="sums"><div><span><i class="in"></i>Total in</span><b>' + peso(r.money_in) + '</b>' + than(r.money_in, 'money_in') + '</div><div><span><i class="outc"></i>Total out</span><b>' + peso(r.money_out) + '</b>' + than(r.money_out, 'money_out') + '</div><div><span>In minus out</span><b>' + (r.money_in < r.money_out ? '−' : '') + peso(Math.abs(r.money_in - r.money_out)) + '</b><small>' + (r.money_in < r.money_out ? 'More went out than came in' : r.money_in > r.money_out ? 'More came in than went out' : '') + '</small></div></section>';
    if (r.ok) o += spent(d, print);
    if (r.ok && r.inBy && r.inBy.length) o += '<section class="card"><h2>Where money came from</h2><ul class="plain">' + r.inBy.map(function (x) { return '<li><span>' + esc(x.name) + '</span><b>' + peso(x.amount) + '</b></li>'; }).join('') + '</ul></section>';
    if (d.tithes && I.tithesCard) o += I.tithesCard(d, name);
    if (b) o += '<section class="card"><div class="shead"><h2>Monthly bills</h2>' + (d.editable ? '<button class="btn plain noprint" data-act="bill">Add a bill</button>' : '') + '</div><div class="meter" role="img" aria-label="' + share(done, due || 1) + ' of the bills are paid"><i style="width:' + (due ? done / due * 100 : 0) + '%"></i></div><p class="soft">' + peso(done) + ' of ' + peso(due) + ' paid. ' + name(d.month) + ' has ' + d.sundays + ' Sundays.</p><div class="bills"><div class="bh"><span>Bill</span><span>To pay</span><span>Released</span><span>Still to pay</span></div>' + b.map(function (x) {
      var s = state(x), tag = d.editable ? 'button' : 'div';
      return '<' + tag + ' class="bl"' + (d.editable ? ' data-act="billMonth" data-id="' + esc(x.id) + '"' : '') + '><span class="what"><strong>' + esc(x.name) + '</strong><small>' + peso(x.amount) + ' ' + rule[x.per] + (x.per !== 'month' ? ' × ' + x.count : '') + (x.due !== x.usual ? ', changed this month' : '') + (x.note ? '. ' + esc(x.note) : '') + '</small><span class="chip ' + s[0] + '">' + s[1] + '</span></span><span class="n" data-l="To pay">' + peso(x.due) + '</span><span class="n" data-l="Released">' + peso(x.paid) + '</span><b class="n" data-l="Still to pay">' + peso(x.left) + '</b></' + tag + '>';
    }).join('') + '<div class="bl total"><strong>Total</strong><span class="n" data-l="To pay">' + peso(due) + '</span><span class="n" data-l="Released">' + peso(sum(b, 'paid')) + '</span><b class="n" data-l="Still to pay">' + peso(left) + '</b></div></div></section>';
    else o += '<p class="soft gapy">Monthly bills are tracked from ' + (d.billsFrom ? name(d.billsFrom) : 'the month you add the first one') + '.</p>' + (d.editable && !d.billsFrom ? '<p><button class="btn plain" data-act="bill">Add a bill</button></p>' : '');
    var most = r.ok ? Math.max.apply(null, r.funds.map(function (f) { return f.end; }).concat(1)) : 1;
    var fundsCard = r.ok ? '<section class="card"><h2>What each fund has</h2><ul class="plain funds">' + r.funds.slice().sort(function (a, b) { return b.end - a.end; }).map(function (f) { return '<li><span>' + esc(f.name) + '</span><b>' + (f.end < 0 ? '−' : '') + peso(Math.abs(f.end)) + '</b><i style="width:' + Math.max(0, f.end / most * 100) + '%"></i></li>'; }).join('') + '</ul></section>' : '';
    var waitCard = d.waiting.count ? '<section class="card"><h2>Other requests not released yet</h2><p class="amt">' + peso(d.waiting.total) + '</p><p class="soft">These are not part of the monthly bills.</p>' + (d.waiting.list.length ? '<ul class="plain">' + d.waiting.list.map(function (x) { return '<li><span>' + esc(x.payee) + ': ' + esc(x.description) + ' <small>' + C.STATUS[x.status] + '</small></span><b>' + (x.amount ? peso(x.amount) : 'No amount yet') + '</b></li>'; }).join('') + '</ul>' : '') + '</section>' : '';
    o += (fundsCard && waitCard ? '<div class="cols">' + fundsCard + waitCard + '</div>' : fundsCard + waitCard) + yearCard(d, print);
    o += '<p class="soft small">Transfers between funds and bank movements are not counted as money in or out.' + (r.ok ? ' Read from ' + (r.url ? '<a target="_blank" rel="noopener" href="' + esc(r.url) + '">' + esc(r.name) + '</a>' : esc(r.name)) + (r.readAt ? ' at ' + new Date(r.readAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '') + '.' : '') + '</p><div class="bar noprint"><button class="btn plain" data-act="moneyFresh">Read the report again</button><button class="btn plain" data-act="moneyPrint">' + icon('print') + 'Print</button></div>';
    return o;
  }

  /* Who can see the report */
  function accessList(people) {
    var on = people.filter(function (p) { return p.roles.indexOf('finance') >= 0 || p.roles.indexOf('reports') >= 0; });
    return '<div class="list flat">' + on.map(function (p) { var fin = p.roles.indexOf('finance') >= 0; return '<div class="row"><span class="grow"><strong>' + esc(p.name) + '</strong><small>' + esc(p.email) + '</small></span>' + (fin ? '<small>Finance, always</small>' : '<button class="btn plain" data-act="accessOff" data-email="' + esc(p.email) + '" aria-label="Remove ' + esc(p.name) + '">Remove</button>') + '</div>'; }).join('') + '</div>';
  }
  function accessDialog(d) {
    M.people = d.people; var off = d.people.filter(function (p) { return p.roles.indexOf('finance') < 0 && p.roles.indexOf('reports') < 0; });
    I.dialog('<div class="dhead"><h2>Who can see the monthly report</h2><button class="btn plain" data-act="close">Close</button></div>' + accessList(d.people) + '<form data-form="access"><h3>Give access to someone</h3><label>Member<select name="who" data-change="accessWho">' + off.map(function (p) { return '<option value="' + esc(p.email) + '">' + esc(p.name) + ' (' + esc(p.email) + ')</option>'; }).join('') + '<option value="">Someone not on this list</option></select></label><div id="other"' + (off.length ? ' hidden' : '') + '><label>Full name<input name="fullname" maxlength="80"></label><label>Email<input name="email" type="email"></label></div><p class="note">They can look at the report but cannot change anything in it.</p><div class="bar"><button class="btn main">Give access</button></div></form>');
  }
  function setAccess(p, msg) { I.call('reportAccess', p, function (d) { if (I.settingsChanged) I.settingsChanged(d); I.render(); accessDialog(d); I.toast(msg); }); }
  I.accessList = accessList;

  function get(id) { return S.requests.filter(function (r) { return r.id === id; })[0]; }
  function billDialog(b) {
    I.dialog('<form data-form="bill" data-id="' + esc(b.id || '') + '"><h2>' + (b.id ? 'Change bill' : 'Add a monthly bill') + '</h2><label>Name<input name="title" required maxlength="80" value="' + esc(b.name) + '"></label><label>Amount (₱)<input name="amount" inputmode="decimal" required value="' + esc(b.amount) + '"></label><label>How often<select name="per">' + [['month', 'Every month'], ['sunday', 'Every Sunday'], ['week', 'Every week']].map(function (x) { return '<option value="' + x[0] + '"' + (b.per === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label><label>Words that identify it in a request<input name="words" maxlength="200" value="' + esc(b.words) + '" placeholder="Example: housing allowance"></label><p class="note">When a request has these words, the app counts it toward this bill. Separate choices with a comma.</p>' + (b.id ? '<fieldset class="roles"><label><input type="checkbox" name="active"' + (b.active !== 'no' ? ' checked' : '') + '>We still pay this</label></fieldset>' : '') + '<div class="bar"><button class="btn main">Save</button><button type="button" class="btn plain" data-act="close">Not now</button></div></form>');
  }
  I.add({
    nav: function () { return may() ? [{ view: 'money', label: 'Report', icon: 'chart' }] : []; },
    home: function () { return may() ? '<section class="card fn"><div><h2>Monthly report</h2><p class="soft">See the total in and out, what is left, and the bills still to pay.</p></div><button class="btn plain" data-act="go" data-view="money">Open report</button></section>' : ''; },
    views: { money: view },
    actions: {
      access: function () { I.call('settings', {}, accessDialog); }, accessOff: function (el) { setAccess({ email: el.dataset.email, on: false }, 'Access removed.'); },
      moneyGo: function (el) { if (el.dataset.m !== M.month) { load(el.dataset.m); window.scrollTo(0, 0); } },
      moneyMove: function (el) { load(C.addMonths(M.month, Number(el.dataset.n))); }, moneyFresh: function () { load(M.month, true); },
      moneyAll: function () { var q = M.missing.slice(), at = M.month; (function next() { if (!q.length) return load(at); var m = q.shift(); I.toast('Reading ' + name(m) + '…'); I.call('money', { month: m }, function (d) { next(d); }).then(function (d) { if (!d) load(at); }); })(); },
      moneyPrint: function () { if (S.demo && window.self !== window.top) return I.toast('This preview window cannot print. Printing works on the app\'s own website.', true); document.getElementById('print').innerHTML = '<div class="mprint"><h1>Ikthus monthly report, ' + name(M.data.month) + '</h1>' + body(M.data, true) + '</div>'; window.print(); },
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
    changes: { accessWho: function (el) { document.getElementById('other').hidden = !!el.value; }, moneyMonth: function (el) { if (el.value) load(el.value); } },
    forms: {
      access: function (f) { var e = f.elements; if (!e.who.value && (!e.fullname.value.trim() || !e.email.value.trim())) return I.toast('Enter the name and the email.', true); setAccess({ email: e.who.value || e.email.value, name: e.fullname.value, on: true }, 'Access given.'); },
      bill: function (f) { var e = f.elements; I.call('saveBill', { id: f.dataset.id, name: e.title.value, amount: e.amount.value, per: e.per.value, words: e.words.value, active: e.active ? e.active.checked : true, month: M.month }, function (d) { show(d); I.toast('Saved.'); }); },
      billMonth: function (f) { var e = f.elements; I.call('saveBillMonth', { id: f.dataset.id, month: M.month, due: e.due.value, paid: e.paid.value, note: e.note.value }, function (d) { show(d); I.toast('Saved.'); }); },
      billFor: function (f) { I.call('setBills', { id: f.dataset.id, month: f.elements.month.value, parts: Array.prototype.map.call(f.querySelectorAll('[name=part]'), function (x) { return { bill: x.dataset.bill, amount: x.value }; }) }, function () { M.data = null; I.closeDialog(); I.render(); I.toast('Saved.'); }); }
    }
  });
  // Pointing at a slice or its line lights up both and shows its amount in the middle.
  function light(e) {
    var s = e.target.closest && e.target.closest('main [data-slice]'), box = document.querySelector('main .spent'), col = e.target.closest && e.target.closest('main .mcol'), read = document.getElementById('read');
    if (box && M.g) { var i = s ? s.dataset.slice : '', mid = box.querySelector('.mid'), g = M.g[i], t = M.data.report.money_out; if (box.dataset.on !== i) { box.dataset.on = i; box.querySelectorAll('[data-slice]').forEach(function (x) { x.classList.toggle('dim', !!g && x.dataset.slice !== i); }); mid.innerHTML = g ? '<small>' + g.name + ', ' + share(g.total, t) + '</small><b>' + peso(g.total) + '</b>' : '<small>Total out</small><b>' + peso(t) + '</b>'; } }
    if (read && col) read.textContent = col.getAttribute('aria-label');
  }
  ['mouseover', 'focusin', 'click'].forEach(function (n) { document.addEventListener(n, light); });
  // Fresh numbers each time the report is opened from another screen.
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-view=money]'); if (b && S.view !== 'money') M.data = null; }, true);
})();
