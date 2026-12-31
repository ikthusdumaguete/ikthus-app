/* App shell: signing in, navigation, talking to the backend. Each church function is a module added with Ikthus.add(). */
var Ikthus = (function () {
  'use strict';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var S = { me: null, requests: [], settings: {}, today: '', view: 'home', busy: false, login: { step: 'email' }, demo: null, loadedAt: 0 };
  var modules = [], actions = {}, changes = {};
  var LOGO = '<svg class="mark" viewBox="476 426 984 1082" fill="currentColor" aria-hidden="true"><path d="M720 426H1214A246 246 0 0 1 1460 672V690A50 50 0 0 1 1397 738C1165 675 935 705 735 842C690 873 636 930 588 985C560 973 515 954 476 935V672A246 246 0 0 1 720 426Z"/><path d="M678 1025C828 812 1120 712 1380 817A38 38 0 0 1 1394 878C1220 1090 915 1148 678 1025Z"/><path d="M476 1033L528 1061L476 1141Z"/><path d="M606 1096C800 1190 1115 1210 1380 1005A49 49 0 0 1 1460 1044V1262A246 246 0 0 1 1214 1508H680A204 204 0 0 1 476 1305Z"/></svg>';
  var ICON = {
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', plus: 'M12 5v14M5 12h14', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', check: 'M5 12.5l4.5 4.5L19 7.5',
    cash: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5M6.5 12h.01M17.5 12h.01', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z', clip: 'M19 11l-7.5 7.5a4.5 4.5 0 01-6.4-6.4L13 4.300a3 3 0 014.300 4.300L9.500 16.400a1.500 1.500 0 01-2.100-2.100L14 7.700', people: 'M9 11a3.200 3.200 0 100-6.400 3.200 3.200 0 000 6.400M3 19c.5-3.500 2.800-5 6-5s5.500 1.500 6 5M16 5a3 3 0 010 6M18 14.500c1.700.7 2.700 2.200 3 4.500', envelope: 'M3 6h18v12H3zM3 7l9 6.500L21 7', chat: 'M5 5h14v10h-8l-4 4v-4H5z', chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8', out: 'M10 5H5v14h5M14 8l4 4-4 4M18 12H9', camera: 'M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 10a3.200 3.200 0 100 6.400 3.200 3.200 0 000-6.400', upload: 'M12 16V5M7.500 9.500L12 5l4.500 4.500M5 15v4h14v-4'
  };
  function icon(n) { return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICON[n] + '"/></svg>'; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function peso(n) { return '₱' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function day(iso) { if (!iso) return ''; var d = iso.length === 10 ? new Date(iso + 'T00:00:00') : new Date(iso); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
  function has(r) { return !!S.me && S.me.roles.indexOf(r) >= 0; }

  /* Saved on this device only, and optional */
  function keep(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }

  /* On a device that asks for the passcode every time, the sign-in is kept only for this tab, and closing the tab ends it.
     ikthus_ask is the email this device asks for. ikthus_lock is what the passcode opens. */
  function tab(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { return null; } }
  function token() { return (keep('ikthus_lock') ? tab('ikthus_token') : keep('ikthus_token')) || ''; }
  function setToken(t, lock) { keep('ikthus_lock', lock || null); keep('ikthus_token', lock ? null : t); tab('ikthus_token', lock ? t : null); }
  function askPass() { tab('ikthus_token', null); S.me = null; S.requests = []; S.view = 'home'; S.login = { step: 'unlock', email: keep('ikthus_ask') || '' }; }
  function startLocked() {
    var lock = keep('ikthus_lock'); if (!lock) return;
    if (Number(lock.split('.').pop()) < Date.now()) { setToken(null); S.login = { step: 'email', email: keep('ikthus_ask') || '' }; return; }
    var how = (performance.getEntriesByType('navigation')[0] || {}).type, left = Number(tab('ikthus_left')) || 0; // refreshing the page is not closing it
    if (how !== 'reload' || Date.now() - left > 10000) askPass();
  }
  window.addEventListener('pagehide', function () { if (keep('ikthus_lock')) tab('ikthus_left', String(Date.now())); });
  window.addEventListener('pageshow', function (e) { if (e.persisted && keep('ikthus_lock')) { closeDialog(); askPass(); render(); } });

  function send(action, payload) {
    if (S.demo) return new Promise(function (ok, no) { setTimeout(function () { try { ok(JSON.parse(JSON.stringify(S.demo.call(action, payload || {}, S.demoAs)))); } catch (e) { no(e); } }, 120); });
    return fetch(window.IKTHUS_CONFIG.backend, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, payload: payload || {}, token: token() }) })
      .then(function (r) { return r.json(); }, function () { throw new Error('No connection. Check your internet and try again.'); })
      .then(function (r) { if (r.ok) return r.data; if (r.signIn) { if (keep('ikthus_lock') && action !== 'unlock') askPass(); else { setToken(null); S.me = null; S.login = { step: 'email', email: keep('ikthus_ask') || '' }; } closeDialog(); render(); } throw new Error(r.error); });
  }
  function call(action, payload, done) {
    if (S.busy) return Promise.resolve(); S.busy = true; document.body.classList.add('busy');
    return send(action, payload).then(function (d) { if (d && d.requests) take(d); return d; })
      .then(function (d) { free(); if (done) done(d); else render(); if (action === 'load') openLinked(); return d; }, function (e) { free(); toast(e.message, true); });
  }
  function free() { S.busy = false; document.body.classList.remove('busy'); }
  function take(d) { S.me = d.me; S.requests = d.requests; S.settings = d.settings; S.today = d.today; S.approvers = d.approvers || []; S.tithesDue = d.tithesDue || 0; S.loadedAt = Date.now(); }
  var toastTimer; function toast(m, bad) { var t = $('#toast'), dlg = $('#dialog'); (dlg.open ? dlg : document.body).appendChild(t); t.textContent = m; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = ''; }, bad ? 6000 : 3200); }
  function dialog(html, wide) { var d = $('#dialog'); d.className = wide ? 'wide' : ''; document.body.appendChild($('#toast')); d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; }
  function closeDialog() { var d = $('#dialog'); if (d.open) { document.body.appendChild($('#toast')); d.close(); } }

  function nav() {
    var items = [{ view: 'home', label: 'Home', icon: 'home' }];
    modules.forEach(function (m) { (m.nav ? m.nav() : []).forEach(function (n) { items.push(n); }); });
    return items;
  }
  function go(view) { S.view = view; closeDialog(); render(); window.scrollTo(0, 0); }

  function loginScreen() {
    var L = S.login;
    return '<main class="login"><section class="brand">' + LOGO + '<p>Ikthus</p></section><form class="card" data-form="login"><h1>' + (L.step === 'email' ? 'Sign in' : L.step === 'pass' || L.step === 'unlock' ? 'Enter your passcode' : 'Check your email') + '</h1>' +
      (L.step === 'email' ? '<p class="soft">Enter your email and we will send you a code. There is no password to remember.</p><label>Email<input name="email" type="email" autocomplete="email" required value="' + esc(L.email) + '"></label><button class="btn main">Send my code</button>'
        : L.step === 'unlock' ? '<p class="soft">This device asks for the passcode of ' + esc(L.email) + ' each time the app is opened.</p><label>Passcode<input name="passcode" type="password" autocomplete="off" autofocus required></label><button class="btn main">Open the app</button><button type="button" class="btn link" data-act="loginBack">Use another email</button>'
        : L.step === 'pass' ? '<p class="soft">This account needs its passcode as well as the email code.</p><label>Passcode<input name="passcode" type="password" autocomplete="current-password" required></label><button class="btn main">Sign in</button><button type="button" class="btn link" data-act="loginBack">Use another email</button>'
        : '<p class="soft">We sent a 6-digit code to ' + esc(L.email) + '.</p>' + (L.needsName ? '<label>Your full name<input name="name" autocomplete="name" required maxlength="80"></label>' : '') + '<label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><button class="btn main">Sign in</button><button type="button" class="btn link" data-act="loginBack">Use another email</button>') + '</form></main>';
  }
  function home() {
    var h = new Date().getHours(), cards = modules.map(function (m) { return m.home ? m.home() : ''; }).join('');
    return '<header class="page"><h1>' + (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ', ' + esc(S.me.name.split(' ')[0]) + '</h1><p class="soft">' + esc(day(S.today)) + '</p></header>' + cards;
  }
  // A link in an email ends with the request number, so the app opens that request.
  function openLinked() {
    var id = (location.hash.match(/^#(REQ-\d{4}-\d+)$/) || [])[1]; if (!id || !S.me || S.demo) return;
    history.replaceState(null, '', location.pathname);
    if (S.requests.some(function (r) { return r.id === id; })) (S.requests.some(function (r) { return r.id === id && r.talk.length; }) ? actions.chat : actions.open)({ dataset: { id: id } }); else toast('That request belongs to another email address. Sign in with the email you used for it.', true);
  }
  window.addEventListener('hashchange', openLinked);
  function render() {
    var root = $('#app'); if (!S.me) { root.innerHTML = S.starting ? '<main class="login"><section class="brand">' + LOGO + '<p>Opening…</p></section></main>' : loginScreen(); return; }
    var body = S.view === 'home' ? home() : modules.reduce(function (out, m) { return out || (m.views && m.views[S.view] ? m.views[S.view]() : ''); }, '') || home();
    var items = nav(), links = items.map(function (n) { return '<button class="nav' + (S.view === n.view ? ' on' : '') + (n.desktop ? ' desk' : '') + '" data-act="go" data-view="' + n.view + '"' + (S.view === n.view ? ' aria-current="page"' : '') + '>' + icon(n.icon) + '<span>' + n.label + '</span>' + (n.count ? '<b class="count">' + n.count + '</b>' : '') + '</button>'; }).join('');
    var demo = S.demo ? '<div class="demo"><span>Demo with sample data. Try each step as</span><select data-change="demoAs" aria-label="Role to try">' + [['requester@demo', 'Requester'], ['approver@demo', 'Governance approver'], ['finance@demo', 'Finance'], ['admin@demo', 'App admin']].map(function (r) { return '<option value="' + r[0] + '"' + (S.demoAs === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select></div>' : '';
    root.innerHTML = '<div class="shell"><aside><div class="logo">' + LOGO + '<span>Ikthus</span></div><nav aria-label="Main">' + links + '</nav><div class="who"><span>' + esc(S.me.name) + '</span>' + (S.demo ? '' : '<button class="btn out" data-act="signOut" aria-label="Sign out">' + icon('out') + '</button>') + '</div></aside><div class="content">' + demo + '<main>' + body + '</main></div></div>';
  }

  actions.go = function (el) { go(el.dataset.view); };
  actions.close = closeDialog;
  actions.loginBack = function () { S.login = { step: 'email', email: S.login.email }; render(); };
  actions.signOut = function () { call('signOut', { lock: keep('ikthus_lock') || '' }, function () { setToken(null); S.me = null; S.login = { step: 'email' }; S.view = 'home'; render(); }); };
  changes.demoAs = function (el) { S.demoAs = el.value; S.view = 'home'; closeDialog(); call('load', {}); };
  var forms = {
    login: function (f) {
      if (S.login.step === 'email') return call('requestCode', { email: f.email.value }, function (d) { S.login = { step: 'code', email: d.email, needsName: d.needsName }; render(); });
      if (S.login.step === 'unlock') return call('unlock', { lock: keep('ikthus_lock'), passcode: f.passcode.value }, function (d) { S.login = { step: 'email' }; setToken(d.token, keep('ikthus_lock')); call('load', {}); });
      var L = S.login, code = L.step === 'pass' ? L.code : f.code.value;
      call('signIn', { email: L.email, code: code, lock: L.email === keep('ikthus_ask'), passcode: L.step === 'pass' ? f.passcode.value : '', name: f.name && f.name.value ? f.name.value : '' }, function (d) { if (d.needsPass) { S.login = { step: 'pass', email: L.email, code: code }; return render(); } S.login = { step: 'email' }; setToken(d.token, d.lock); call('load', {}); });
    }
  };

  document.addEventListener('click', function (e) { var el = e.target.closest('[data-act]'); if (el && !el.disabled && actions[el.dataset.act]) { actions[el.dataset.act](el, e); } });
  document.addEventListener('change', function (e) { var el = e.target.closest('[data-change]'); if (el && changes[el.dataset.change]) changes[el.dataset.change](el); });
  document.addEventListener('submit', function (e) { var f = e.target.closest('[data-form]'); if (f) { e.preventDefault(); if (forms[f.dataset.form]) forms[f.dataset.form](f); } });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.me && !S.demo && !S.busy && !$('#dialog').open && S.view !== 'new' && S.view !== 'settings' && Date.now() - S.loadedAt > 60000) call('load', {}); });

  return {
    S: S, esc: esc, peso: peso, day: day, icon: icon, has: has, call: call, send: send, toast: toast, dialog: dialog, closeDialog: closeDialog, go: go, render: render, keep: keep, token: token, setToken: setToken, LOGO: LOGO,
    add: function (m) { modules.push(m); Object.assign(actions, m.actions); Object.assign(changes, m.changes); Object.assign(forms, m.forms); },
    start: function () {
      if (!window.IKTHUS_CONFIG.backend) { S.demo = IkthusDemo.start(); S.demoAs = 'requester@demo'; call('load', {}); return; }
      startLocked();
      if (token()) { S.starting = true; render(); call('load', {}).then(function () { S.starting = false; if (!S.me) render(); }); } else render();
    }
  };
})();
