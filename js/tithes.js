/* Sunday tithes: count one or several Sundays at once, South and North apart. */
(function () {
  'use strict';
  var I = Ikthus, S = I.S, C = IkthusCore, esc = I.esc, peso = I.peso, icon = I.icon, T = { data: null, who: '', form: {} }, SIDES = ['South', 'North'], BILLS = C.DENOMINATIONS;
  var md = function (d) { return C.md(d); }, month = function (d) { return new Date(d.slice(0, 7) + '-01T00:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); };
  var num = function (v) { var n = Number(String(v || '').replace(/[,\s₱]/g, '')); return isFinite(n) ? n : 0; };
  function load() { I.call('tithes', {}, show); }
  function show(d) { T.data = d; T.who = S.me.email; S.tithesDue = d.missing.length; I.render(); }
  function many(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  var face = function (d) { return d >= 1 ? '₱' + d.toLocaleString('en-US') : Math.round(d * 100) + '¢'; };
  // How many of each bill and coin. The total adds up by itself; without any, the total can be typed.
  function cashGrid(get, attr) { return '<div class="tcash">' + BILLS.map(function (d) { return '<label><span>' + face(d) + '</span><input inputmode="numeric" autocomplete="off" placeholder="0" aria-label="How many ' + face(d) + '" ' + attr(d) + ' value="' + esc(get(d)) + '"></label>'; }).join('') + '</div>'; }
  function cashSum(get) { var c = 0, any = false; BILLS.forEach(function (d) { var q = num(get(d)); if (q) { any = true; c += Math.round(d * 100) * q; } }); return any ? c / 100 : null; }
  function side(day, c) {
    var k = day + '|' + c + '|', get = function (d) { return T.form[k + d] || ''; }, sum = cashSum(get);
    return '<div class="tside" data-side="' + k + '"><b>' + c + '</b><small>How many of each</small>' + cashGrid(get, function (d) { return 'data-t="' + k + d + '"'; }) + '<div class="tline2"><label>Total tithes (₱)<input inputmode="decimal" autocomplete="off" data-t="' + k + 'amount" data-total' + (sum == null ? '' : ' readonly') + ' value="' + esc(sum == null ? T.form[k + 'amount'] : peso(sum).slice(1)) + '"></label>' + box(day, c, 'envelopes', 'Envelopes', 'numeric') + '</div></div>';
  }

  function view() {
    if (!I.has('finance')) return ''; var top = '<header class="page"><h1>Sunday tithes</h1><p class="soft">Count one Sunday or several together. Each Sunday stays separate, for South and North.</p></header>';
    if (!T.data || T.who !== S.me.email) { setTimeout(function () { if (S.view === 'tithes' && !S.busy) load(); }, 0); return top + '<p class="soft">Loading…</p>'; }
    var d = T.data, bad = d.list.filter(function (t) { return t.report === 'no'; });
    return top + (bad.length ? '<div class="warn"><div><strong>' + many(bad.length, 'count') + ' could not be written in the financial report.</strong><p>' + esc(bad[0].reportNote) + '</p></div><button class="btn plain" data-act="tithesRetry">Try again</button></div>' : '') + countForm(d) + history(d);
  }
  function box(day, center, k, label, mode) { var id = day + '|' + center + '|' + k; return '<label>' + label + '<input inputmode="' + mode + '" autocomplete="off" data-t="' + id + '" value="' + esc(T.form[id]) + '"></label>'; }
  function countForm(d) {
    if (!d.missing.length) return '<section class="card empty"><h2>All Sundays are counted</h2><p class="soft">The next Sunday will show here by itself.</p></section>';
    return '<form class="card tform" data-form="tithes"><h2>' + (d.missing.length === 1 ? '1 Sunday to count' : d.missing.length + ' Sundays to count') + '</h2><p class="soft">Fill in only what you counted. Leave the rest empty, and it stays on this list. The total adds up from the bills and coins, or you can type the total only.</p>' +
      d.missing.map(function (m) { return '<fieldset class="tsun"><legend>' + esc(I.day(m.sunday)) + '</legend>' + SIDES.map(function (c) { return m.centers.indexOf(c) < 0 ? '<div class="tside done"><b>' + c + '</b><small>Already counted</small></div>' : side(m.sunday, c); }).join('') + '<button type="button" class="btn link" data-act="tithesNone" data-d="' + m.sunday + '">No collection this Sunday</button></fieldset>'; }).join('') +
      '<div class="tall" id="tall" aria-live="polite">' + totals() + '</div><div class="twho"><label>Date counted<input type="date" name="on" required max="' + S.today + '" value="' + esc(T.form.on || S.today) + '"></label><label>Counted by<input name="by" maxlength="120" placeholder="Names of the counters" value="' + esc(T.form.by) + '"></label></div><p class="note" id="tnote">' + note() + '</p><div class="bar"><button class="btn main">Save the count</button></div></form>';
  }
  function filled() {
    var by = {}; Object.keys(T.form).forEach(function (k) { var p = k.split('|'); if (p.length !== 3 || !String(T.form[k]).trim()) return; var o = by[p[0] + '|' + p[1]] = by[p[0] + '|' + p[1]] || { sunday: p[0], center: p[1], amount: '', envelopes: '' }; if (p[2] === 'amount' || p[2] === 'envelopes') o[p[2]] = T.form[k]; else (o.cash = o.cash || {})[p[2]] = T.form[k]; });
    Object.keys(by).forEach(function (k) { var o = by[k], s = o.cash && cashSum(function (d) { return o.cash[d]; }); if (s != null) o.amount = s; else delete o.cash; });
    return Object.keys(by).sort().map(function (k) { return by[k]; });
  }
  function totals() {
    var l = filled(), sum = function (c) { return l.reduce(function (a, r) { return !c || r.center === c ? { amount: a.amount + num(r.amount), envelopes: a.envelopes + num(r.envelopes) } : a; }, { amount: 0, envelopes: 0 }); }, all = sum();
    return SIDES.map(function (c) { var s = sum(c); return '<div><span>' + c + '</span><b>' + peso(s.amount) + '</b><small>' + many(s.envelopes, 'envelope') + '</small></div>'; }).join('') + '<div class="key"><span>All together</span><b>' + peso(all.amount) + '</b><small>' + many(all.envelopes, 'envelope') + '</small></div>';
  }
  function note() { return 'This goes into the ' + month(T.form.on || S.today) + ' report, because that is the month it was counted. The report will still say which Sunday it is from.'; }
  function history(d) {
    if (!d.list.length) return ''; var days = {}, order = []; d.list.forEach(function (t) { if (!days[t.sunday]) { days[t.sunday] = {}; order.push(t.sunday); } days[t.sunday][t.center] = t; });
    return '<h2 class="sec">Counted Sundays</h2><div class="card thist"><div class="th"><span>Sunday</span><span>South</span><span>North</span><span>Total</span></div>' + order.map(function (s) {
      var both = SIDES.map(function (c) { return days[s][c]; }), real = both.filter(function (t) { return t && !t.none; });
      return '<div class="tline"><strong>' + esc(I.day(s)) + '</strong>' + both.map(function (t, i) { return t ? '<button class="tcell" data-act="titheEdit" data-id="' + esc(t.id) + '" aria-label="Change ' + SIDES[i] + ', ' + esc(I.day(s)) + '"><i>' + SIDES[i] + '</i>' + (t.none ? '<span>No collection</span>' : '<b>' + peso(t.amount) + '</b><small>' + many(t.envelopes, 'envelope') + '</small>') + '<small>Counted ' + md(t.countedOn) + (t.report === 'no' ? '. Not in the report yet' : '') + '</small></button>' : '<span class="tcell"><i>' + SIDES[i] + '</i><small>Not counted yet</small></span>'; }).join('') +
        '<span class="tsum"><i>Total</i><b>' + peso(real.reduce(function (a, t) { return a + t.amount; }, 0)) + '</b><small>' + many(real.reduce(function (a, t) { return a + t.envelopes; }, 0), 'envelope') + '</small></span></div>';
    }).join('') + '</div><p class="soft small">Tap a count to correct it. The financial report is corrected too.</p>';
  }

  // On the monthly report: what each Sunday gave, whenever it was counted.
  I.tithesCard = function (d, name) {
    var t = d.tithes, here = d.month, rows = t.sundays, all = [], line = function (s, l, future) {
      var c = SIDES.map(function (x) { return l.filter(function (y) { return y.center === x; })[0]; }), real = c.filter(function (x) { return x && !x.none; }); all = all.concat(real);
      return '<tr><th scope="row">' + md(s) + '</th>' + c.map(function (x) { return '<td>' + (!x ? '<small>' + (future ? '' : 'Not counted') + '</small>' : x.none ? '<small>None</small>' : peso(x.amount) + '<small>' + x.envelopes + ' env' + (x.countedOn.slice(0, 7) !== here ? ', counted ' + md(x.countedOn) : '') + '</small>') + '</td>'; }).join('') + '<td><b>' + (real.length ? peso(real.reduce(function (a, x) { return a + x.amount; }, 0)) : '') + '</b><small>' + (real.length ? real.reduce(function (a, x) { return a + x.envelopes; }, 0) + ' env' : '') + '</small></td></tr>';
    };
    if (!rows.length && !t.late.length) return '';
    var body = rows.map(function (r) { return line(r.sunday, r.counts, r.future); }).join(''), mine = all, part = function (c) { var l = mine.filter(function (x) { return !c || x.center === c; }); return '<td><b>' + peso(l.reduce(function (a, x) { return a + x.amount; }, 0)) + '</b><small>' + l.reduce(function (a, x) { return a + x.envelopes; }, 0) + ' env</small></td>'; };
    var open = rows.filter(function (r) { return !r.future && r.counts.length < 2; }).length, next = mine.filter(function (x) { return x.countedOn.slice(0, 7) !== here; }), add = function (l) { return l.reduce(function (a, x) { return a + x.amount; }, 0); };
    return '<section class="card"><div class="shead"><h2>Tithes by Sunday</h2>' + (d.editable ? '<button class="btn plain noprint" data-act="go" data-view="tithes">' + (open ? 'Count tithes' : 'Open tithes') + '</button>' : '') + '</div>' + (open ? '<p class="note">' + many(open, 'Sunday') + ' of ' + name(here) + (open === 1 ? ' is' : ' are') + ' not fully counted yet.</p>' : '') +
      '<table class="ytable ttable"><thead><tr><th>Sunday</th><th>South</th><th>North</th><th>Total</th></tr></thead><tbody>' + body + '</tbody><tfoot><tr><th scope="row">' + name(here, true) + '</th>' + part('South') + part('North') + part() + '</tr></tfoot></table>' +
      (next.length ? '<p class="soft small">' + peso(add(next)) + ' of this was counted in a later month, so it is in the Total in of that month.</p>' : '') + (t.late.length ? '<p class="soft small">The Total in of ' + name(here) + ' also has ' + peso(add(t.late)) + ' from earlier Sundays counted this month: ' + t.late.map(function (x) { return md(x.sunday) + ' ' + x.center; }).join(', ') + '.</p>' : '') + '</section>';
  };

  function dialogCash(f) { var o = {}; f.querySelectorAll('[data-q]').forEach(function (x) { if (x.value.trim()) o[x.dataset.q] = x.value; }); return o; }
  document.addEventListener('input', function (e) {
    var g = e.target.closest('[data-form=titheEdit]'); if (g && e.target.dataset.q) { var q = dialogCash(g), s = cashSum(function (d) { return q[d]; }), a = g.elements.amount; a.readOnly = s != null; a.value = s == null ? '' : s; return; }
    var f = e.target.closest('[data-form=tithes]'); if (!f) return; var k = e.target.dataset.t || e.target.name; T.form[k] = e.target.value;
    var b = e.target.closest('.tcash') && e.target.closest('[data-side]'); if (b) { var sum = cashSum(function (d) { return T.form[b.dataset.side + d]; }), tot = b.querySelector('[data-total]'); tot.readOnly = sum != null; tot.value = sum == null ? '' : peso(sum).slice(1); T.form[b.dataset.side + 'amount'] = ''; }
    document.getElementById('tall').innerHTML = totals(); if (k === 'on' && e.target.value) document.getElementById('tnote').textContent = note();
  });
  I.add({
    nav: function () { return I.has('finance') ? [{ view: 'tithes', label: 'Tithes', icon: 'envelope', desktop: true, count: S.tithesDue }] : []; },
    home: function () { return I.has('finance') ? '<section class="card fn"><div><h2>Sunday tithes</h2><p class="soft">' + (S.tithesDue ? many(S.tithesDue, 'Sunday') + ' to count. ' : 'All Sundays are counted. ') + 'What you enter goes into the financial report.</p></div><button class="btn ' + (S.tithesDue ? 'main' : 'plain') + '" data-act="go" data-view="tithes">' + icon('envelope') + (S.tithesDue ? 'Count tithes' : 'Open tithes') + '</button></section>' : ''; },
    views: { tithes: view },
    actions: {
      tithesRetry: function () { I.call('retryTithes', {}, function (d) { show(d); var n = d.list.filter(function (t) { return t.report === 'no'; }); I.toast(n.length ? n[0].reportNote : 'All counts are in the report.', !!n.length); }); },
      tithesNone: function (el) { var m = T.data.missing.filter(function (x) { return x.sunday === el.dataset.d; })[0]; I.dialog('<form data-form="tithesNone" data-d="' + m.sunday + '"><h2>No collection on ' + esc(I.day(m.sunday)) + '?</h2><p class="soft">Use this when there was no service or no offering. It takes the Sunday off the list.</p><fieldset class="roles">' + m.centers.map(function (c) { return '<label><input type="checkbox" name="c" value="' + c + '" checked>' + c + '</label>'; }).join('') + '</fieldset><div class="bar"><button class="btn main">Yes, no collection</button><button type="button" class="btn plain" data-act="close">Not now</button></div></form>'); },
      titheEdit: function (el) {
        var t = T.data.list.filter(function (x) { return x.id === el.dataset.id; })[0];
        I.dialog('<form data-form="titheEdit" data-id="' + esc(t.id) + '"><h2>' + t.center + ', ' + esc(I.day(t.sunday)) + '</h2><p class="soft small">How many of each. The total adds up by itself.</p>' + cashGrid(function (d) { return t.cash && t.cash[d] || ''; }, function (d) { return 'name="q' + d + '" data-q="' + d + '"'; }) + '<label>Total tithes (₱)<input name="amount" inputmode="decimal" required' + (t.cash ? ' readonly' : '') + ' value="' + (t.none ? '' : t.amount) + '"></label><label>Envelopes<input name="envelopes" inputmode="numeric" required value="' + (t.none ? '' : t.envelopes) + '"></label><label>Date counted<input type="date" name="on" required min="' + t.sunday + '" max="' + S.today + '" value="' + t.countedOn + '"></label><label>Counted by<input name="by" maxlength="120" value="' + esc(t.countedBy) + '"></label>' + (t.reportNote ? '<p class="soft small">' + (t.report === 'yes' ? 'Written in: ' : '') + esc(t.reportNote) + '</p>' : '') + '<div class="bar"><button class="btn main">Save</button><button type="button" class="btn plain" data-act="close">Not now</button><button type="button" class="btn danger" data-act="titheRemove" data-id="' + esc(t.id) + '">Remove this count</button></div></form>');
      },
      titheRemove: function (el) { var t = T.data.list.filter(function (x) { return x.id === el.dataset.id; })[0]; I.dialog('<h2>Remove this count?</h2><p>' + t.center + ', ' + esc(I.day(t.sunday)) + (t.none ? '' : ', ' + peso(t.amount)) + '</p><p class="soft">It is also taken out of the financial report, and the Sunday goes back to the list to count.</p><div class="bar"><button class="btn danger" data-act="titheRemoveYes" data-id="' + esc(t.id) + '">Remove</button><button class="btn plain" data-act="close">Keep it</button></div>'); },
      titheRemoveYes: function (el) { I.call('removeTithes', { id: el.dataset.id }, function (d) { I.closeDialog(); show(d); I.toast('Removed.'); }); }
    },
    forms: {
      tithes: function (f) {
        var l = filled().filter(function (r) { return T.data.missing.some(function (m) { return m.sunday === r.sunday && m.centers.indexOf(r.center) >= 0; }); }); if (!l.length) return I.toast('Enter at least one count.', true);
        I.call('saveTithes', { countedOn: f.elements.on.value, countedBy: f.elements.by.value, rows: l }, function (d) { T.form = {}; show(d); window.scrollTo(0, 0); var bad = d.list.filter(function (t) { return t.report === 'no'; }).length; I.toast(bad ? 'Saved, but the report still needs attention.' : 'Saved and written in the financial report.', !!bad); });
      },
      tithesNone: function (f) { var on = Array.prototype.map.call(f.querySelectorAll('[name=c]:checked'), function (x) { return x.value; }); if (!on.length) return I.toast('Choose South or North.', true); I.call('saveTithes', { countedOn: S.today, rows: on.map(function (c) { return { sunday: f.dataset.d, center: c, none: true }; }) }, function (d) { I.closeDialog(); show(d); I.toast('Saved.'); }); },
      titheEdit: function (f) { var e = f.elements, p = f.dataset.id.split('|'); I.call('saveTithes', { countedOn: e.on.value, countedBy: e.by.value, rows: [{ sunday: p[0], center: p[1], cash: dialogCash(f), amount: e.amount.value, envelopes: e.envelopes.value }] }, function (d) { I.closeDialog(); show(d); I.toast('Saved. The report was corrected too.'); }); }
    }
  });
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-view=tithes]'); if (b && S.view !== 'tithes') T.data = null; }, true);
})();
