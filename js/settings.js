/* Settings for app admins: people, voucher details and the old request list. */
(function () {
  'use strict';
  var I = Ikthus, S = I.S, esc = I.esc, D = null, NAMES = { approver: 'Approver', finance: 'Finance', admin: 'Admin' };
  function load() { I.call('settings', {}, function (d) { D = d; I.render(); }); }
  function view() {
    if (!I.has('admin')) return ''; if (!D) { setTimeout(load, 0); return '<header class="page"><h1>Settings</h1><p class="soft">Loading…</p></header>'; }
    var s = D.settings;
    return '<header class="page"><h1>Settings</h1></header><section class="card"><div class="shead"><h2>People</h2><button class="btn plain" data-act="person">Add a person</button></div><p class="soft">Anyone can sign in with their email and send requests. Give a role only to those who approve, release or manage.</p><div class="list flat">' + D.people.map(function (p, i) { return '<button class="row" data-act="person" data-i="' + i + '"><span class="grow"><strong>' + esc(p.name) + '</strong><small>' + esc(p.email) + '</small></span><span>' + (p.roles.map(function (r) { return '<span class="chip role">' + NAMES[r] + '</span>'; }).join(' ') || '<small>Requester</small>') + '</span></button>'; }).join('') + '</div></section>' +
      '<form class="card form" data-form="settings"><h2 class="full">Vouchers</h2><label>Prepared by<input name="preparedBy" maxlength="80" value="' + esc(s.preparedBy) + '"></label><label>Title<input name="preparedTitle" maxlength="80" value="' + esc(s.preparedTitle || 'Finance Officer') + '"></label><label>Next CV number for ' + esc(s.nextCvYear) + '<input name="nextCv" type="number" min="1" step="1" required value="' + esc(s.nextCv) + '"></label><label class="full">Link of the old request list (Google Sheet)<input name="requestsSheet" type="url" value="' + esc(s.requestsSheet) + '"></label><div class="full bar"><button class="btn main">Save settings</button></div></form>';
  }
  I.add({
    nav: function () { return I.has('admin') ? [{ view: 'settings', label: 'Settings', icon: 'gear', desktop: true }] : []; },
    home: function () { return I.has('admin') ? '<section class="card fn"><div><h2>Settings</h2><p class="soft">Choose who approves and who releases, and set the next CV number.</p></div><button class="btn plain" data-act="go" data-view="settings">Open settings</button></section>' : ''; },
    views: { settings: view },
    actions: { person: function (el) {
      var p = D.people[el.dataset.i] || { roles: [] }, old = !!p.email;
      I.dialog('<form data-form="person"><h2>' + (old ? 'Change access' : 'Add a person') + '</h2><label>Full name<input name="fullname" required maxlength="80" value="' + esc(p.name) + '"></label><label>Email<input name="email" type="email" required value="' + esc(p.email) + '"' + (old ? ' readonly' : '') + '></label><fieldset class="roles"><legend>What can they do?</legend>' + [['approver', 'Approve or decline requests'], ['finance', 'Prepare vouchers and release cash'], ['admin', 'Manage people and settings']].map(function (r) { return '<label><input type="checkbox" name="role" value="' + r[0] + '"' + (p.roles.indexOf(r[0]) >= 0 ? ' checked' : '') + '>' + r[1] + '</label>'; }).join('') + '</fieldset><div class="bar"><button class="btn main">Save</button><button type="button" class="btn plain" data-act="close">Not now</button></div></form>');
    } },
    forms: {
      person: function (f) { I.call('savePerson', { name: f.fullname.value, email: f.email.value, roles: Array.prototype.map.call(f.querySelectorAll('[name=role]:checked'), function (x) { return x.value; }) }, function (d) { D = d; I.closeDialog(); I.toast('Saved.'); I.call('load', {}); }); },
      settings: function (f) { I.call('saveSettings', { preparedBy: f.preparedBy.value, preparedTitle: f.preparedTitle.value, nextCv: f.nextCv.value, requestsSheet: f.requestsSheet.value }, function (d) { D = d; I.toast('Settings saved.'); I.call('load', {}); }); }
    }
  });
})();
