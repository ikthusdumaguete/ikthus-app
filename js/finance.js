/* Finance requisition: request, approve, voucher, release. */
(function () {
  'use strict';
  var I = Ikthus, S = I.S, C = IkthusCore, esc = I.esc, peso = I.peso, day = I.day, icon = I.icon;
  var F = { draft: null, tab: 'approved', picked: {}, search: '', atab: 'pending' };
  var by = function (st) { return S.requests.filter(function (r) { return r.status === st; }); };
  var get = function (id) { return S.requests.filter(function (r) { return r.id === id; })[0]; };
  var mine = function () { return S.requests.filter(function (r) { return r.email === S.me.email; }); };
  var cash = function (r) { return r.amount ? peso(r.amount) : 'No amount yet'; };
  var place = function (r) { return r.area + (r.unit ? ' / ' + r.unit : ''); };
  var tidy = function (a) { return a.replace('Transporation', 'Transportation').replace('Maintenace', 'Maintenance').replace(' | ', ': '); };
  var opts = function (list, now, label) { return list.map(function (v) { return '<option value="' + esc(v) + '"' + (v === now ? ' selected' : '') + '>' + esc(label ? label(v) : v) + '</option>'; }).join(''); };
  var open = function (r) { return r.type === 'Cash Advance' && !r.auto && r.status === 'released' && !r.liquidatedAt; };
  function chip(r) { return '<span class="chip ' + r.status + '">' + C.STATUS[r.status] + '</span>'; }
  function sum(l) { return l.reduce(function (a, r) { return a + r.amount; }, 0); }
  function many(n, one, more) { return n + ' ' + (n === 1 ? one : more || one + 's'); }

  /* Questions and replies */
  function thread(r) {
    var last = ''; return r.talk.length ? '<div class="talk">' + r.talk.map(function (m) {
      var t = new Date(m.at), d = t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), top = d !== last ? '<p class="when">' + d + '</p>' : ''; last = d;
      return top + '<div class="msg' + (m.mine ? ' me' : '') + '"><small><b>' + esc(m.mine ? 'You' : m.who) + '</b>' + '</small><p>' + esc(m.text) + '</p><small>' + t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + '</small></div>';
    }).join('') + '</div>' : '';
  }
  // The whole conversation about one request. It looks for new replies while it is open.
  var chatTimer;
  function openChat(id, draft) {
    var r = get(id); if (!r) return; var own = r.email === S.me.email, can = canWrite(r), decide = I.has('approver') && r.status === 'pending';
    I.dialog('<div class="chat"><div class="dhead"><h2>' + esc(own ? 'Conversation with Finance and the approver' : 'Conversation with ' + r.payee) + '</h2><button class="btn plain" data-act="close">Close</button></div><button class="about" data-act="open" data-id="' + r.id + '"><span class="grow"><strong>' + esc(r.description) + '</strong><small>' + r.id + '. See the details</small></span><span class="end"><b>' + cash(r) + '</b>' + chip(r) + '</span></button>' +
      '<div id="thread">' + (thread(r) || '<p class="soft none">No messages yet.</p>') + '</div>' +
      (can ? '<form data-form="talk" data-id="' + r.id + '" class="write"><label><span class="hide">Message</span><textarea name="text" rows="2" maxlength="1000" required placeholder="' + (own ? 'Write your reply' : 'Ask or reply. They will get an email.') + '"></textarea></label><button class="btn main">Send</button></form>' : '<p class="note">This request is closed, so no more messages can be sent.</p>') +
      (decide && r.amount ? '<div class="bar"><button class="btn plain" data-act="approve" data-id="' + r.id + '">Approve request</button><button class="btn plain" data-act="askDecline" data-id="' + r.id + '">Decline</button></div>' : '') + '</div>');
    var box = document.querySelector('dialog .chat [name=text]'); if (box && draft) box.value = draft;
    var t = document.getElementById('thread'); t.scrollTop = t.scrollHeight;
    clearInterval(chatTimer); if (S.demo) return;
    chatTimer = setInterval(function () {
      var here = document.getElementById('thread'); if (!here || !document.getElementById('dialog').open) return clearInterval(chatTimer); if (S.busy || document.hidden) return;
      var n = get(id).talk.length, text = document.querySelector('dialog [name=text]');
      I.send('load', {}).then(function (d) { if (S.busy || !document.getElementById('thread')) return; S.requests = d.requests; var now = get(id); if (now && now.talk.length !== n) { openChat(id, text && text.value); I.toast('New message.'); } }, function () {});
    }, 20000);
  }
  function canWrite(r) { return !r.auto && r.email && ['declined', 'cancelled'].indexOf(r.status) < 0 && (r.email === S.me.email || I.has('approver') || I.has('finance')); }
  // The latest message, which opens the whole conversation.
  function chatTag(r) { var m = r.talk[r.talk.length - 1]; return m ? '<button class="chattag" data-act="chat" data-id="' + r.id + '">' + icon('chat') + '<span><b>' + many(r.talk.length, 'message') + '</b> ' + esc((m.mine ? 'You' : m.who) + ': ' + m.text) + '</span></button>' : ''; }
  // What the signed-in person needs to know about the conversation, in a few words.
  function turnChip(r) {
    if (!r.turn) return ''; var own = r.email === S.me.email;
    return r.turn === 'requester' ? '<span class="chip ask">' + (own ? 'Question for you' : 'Waiting for a reply') + '</span>' : own ? '' : '<span class="chip ask">New reply</span>';
  }

  /* Home */
  function home() {
    var todo = [], w = by('pending').length, a = by('approved').length, v = by('voucher').length;
    var q = mine().filter(function (r) { return r.turn === 'requester'; }); if (q.length) todo.push(['mine', 'chat', many(q.length, 'question') + ' for you to answer', 'pending']);
    var nr = S.requests.filter(function (r) { return r.turn === 'team' && r.email !== S.me.email; }); if (nr.length) todo.push(['approvals', 'chat', many(nr.length, 'new reply', 'new replies'), 'talk']);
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
      return '<button class="row" data-act="open" data-id="' + r.id + '"><span class="grow"><strong>' + esc(r.description) + '</strong><small>' + esc(r.payee) + ', ' + esc(place(r)) + '</small></span><span class="end"><b>' + cash(r) + '</b>' + (turnChip(r) || chip(r)) + '</span></button>';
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
    if (d.step === 2 && d.side === 'Operation') return top + '<h1>Which Ikthus is this for?</h1></header><div class="pick two">' + pick('center', 'Ikthus North (Citymall)', 'City Mall', 'Ikthus North') + pick('center', 'Ikthus South (Robinsons)', 'Robinsons', 'Ikthus South') + '</div>';
    if (d.step === 2) return top + '<h1>Which part of administration?</h1></header><div class="pick three">' + C.ORG[d.side].map(function (g) { return pick('area', g.area, g.purpose); }).join('') + '</div>';
    if (d.step === 3) {
      var group = C.ORG.Operation.filter(function (g) { return g.area === d.area; })[0];
      return top + '<h1>Where does it belong?</h1><p class="path">Operation / ' + shortCenter(d.center) + '</p></header><form class="card form one" data-form="place">' +
        '<label>Area<select name="area" required data-change="area"><option value="">Choose one</option>' + C.ORG.Operation.map(function (g) { return '<option value="' + g.area + '"' + (g.area === d.area ? ' selected' : '') + '>' + g.area + ' (' + g.purpose + ')</option>'; }).join('') + '</select></label>' +
        (group ? '<label>Team under ' + group.area + '<select name="unit" required data-change="unit"><option value="">Choose one</option>' + opts(group.units, d.unit) + '</select></label>' : '') +
        '<div class="bar"><button class="btn main"' + (d.unit ? '' : ' disabled') + '>Continue</button></div></form>';
    }
    return top + '<h1>Request details</h1><p class="path">' + esc(d.side) + (d.side === 'Operation' ? ' / ' + shortCenter(d.center) : '') + ' / ' + esc(d.area) + (d.unit ? ' / ' + esc(d.unit) : '') + '</p></header><form class="card form" data-form="request">' +
      '<fieldset class="seg full"><legend>Did you already pay for this?</legend>' + [['Cash Advance', 'No, I need the cash first', 'Cash advance'], ['Reimbursement', 'Yes, please pay me back', 'Reimbursement, with a photo of the receipt']].map(function (t) { return '<label><input type="radio" name="type" value="' + t[0] + '"' + ((d.type || C.TYPES[0]) === t[0] ? ' checked' : '') + ' data-change="type"><span><b>' + t[1] + '</b><small>' + t[2] + '</small></span></label>'; }).join('') + '</fieldset>' +
      '<label>Amount (₱)<input name="amount" inputmode="decimal" required autocomplete="off" value="' + esc(d.amount) + '"></label>' +
      '<label>What is the money for?<select name="kind" required>' + (C.kindsFor(d.side, d.area).length > 1 ? '<option value="">Choose one</option>' : '') + opts(C.kindsFor(d.side, d.area), d.kind, function (k) { return C.KINDS[k]; }) + '</select></label>' +
      '<label class="full">Description<textarea name="description" rows="3" maxlength="300" required placeholder="Example: Refreshments for Jan 10 and 17">' + esc(d.description) + '</textarea></label>' +
      '<label>Name on the voucher<input name="payee" required maxlength="80" value="' + esc(d.payee || S.me.name) + '"></label>' +
      '<label>Date of activity<input type="date" name="activityDate" required value="' + esc(d.activityDate || S.today) + '"></label>' +
      (d.side === 'Operation' ? '<input type="hidden" name="center" value="' + esc(d.center) + '">' : '<label>Worship center<select name="center" required><option value="">Choose one</option>' + opts(C.CENTERS, d.center, function (c) { return c === 'N/A' ? 'Not for one center' : c; }) + '</select></label>') +
      '<div class="full receipts' + (d.type === 'Reimbursement' ? ' must' : '') + '" id="receipts"><span class="lab">Photo of the receipt <i id="need">' + need(d.type) + '</i></span>' + adder(d) + '</div>' +
      '<div class="full bar"><button class="btn main">Send for approval</button></div></form>';
  }
  function need(t) { return t === 'Reimbursement' ? 'Required. Please also keep the original.' : 'Not needed yet. You can add it after you spend the cash.'; }
  // Photos being added, with a camera button and an upload button. "to" holds the files: the draft, or F.more for a request already sent.
  function adder(to) {
    return '<div class="shots">' + (to.files || []).map(function (f, i) { return '<figure>' + (/^image/.test(f.mime) ? '<img alt="" src="data:' + f.mime + ';base64,' + f.data + '">' : '<span class="pdf">' + icon('clip') + 'PDF</span>') + '<figcaption>' + esc(f.name) + '</figcaption><button type="button" data-act="dropFile" data-i="' + i + '" aria-label="Remove ' + esc(f.name) + '">×</button></figure>'; }).join('') + '</div>' +
      '<div class="files">' + (phone ? '<label class="btn plain">' + icon('camera') + 'Take a photo<input type="file" accept="image/*" capture="environment" data-change="files" class="hide"></label>' : '<button type="button" class="btn plain" data-act="camera">' + icon('camera') + 'Take a photo</button>') +
      '<label class="btn plain">' + icon('upload') + 'Upload a photo or PDF<input type="file" accept="image/*,application/pdf" multiple data-change="files" class="hide"></label></div>';
  }
  var phone = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  function holder() { return F.more || F.draft; }
  function moreDialog() { var r = get(F.more.id); I.dialog('<form data-form="more"><h2>Add receipts</h2><p>' + esc(r.description) + ', ' + peso(r.amount) + '</p><div class="receipts must">' + adder(F.more) + '</div><div class="bar"><button class="btn main"' + (F.more.files.length ? '' : ' disabled') + '>Send receipts</button><button type="button" class="btn plain" data-act="close">Not now</button></div></form>'); }
  function redraw() { if (F.more) moreDialog(); else I.render(); }
  function addFiles(files) {
    if (!F.more) saveDraft(); var to = holder(), room = 5 - (to.files || []).length;
    if (files.length > room) I.toast('You can add up to 5 files at a time.', true);
    return Promise.all(Array.prototype.slice.call(files, 0, room).map(readFile)).then(function (a) { to.files = (to.files || []).concat(a); redraw(); }, function (e) { I.toast(e.message, true); });
  }
  /* Camera window for computers. Phones open their own camera app instead. */
  function stopCamera() { if (F.stream) F.stream.getTracks().forEach(function (t) { t.stop(); }); F.stream = null; var c = document.getElementById('camera'); if (c) { if (c.open) c.close(); c.remove(); } }
  function openCamera() {
    var no = function () { stopCamera(); I.toast('The camera could not open. Allow it in your browser, or upload a photo instead.', true); };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return no();
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(function (s) {
      F.stream = s; var c = document.createElement('dialog'); c.id = 'camera'; c.className = 'wide';
      c.innerHTML = '<h2>Take a photo of the receipt</h2><video autoplay playsinline muted></video><div class="bar"><button class="btn main" data-act="snap">' + icon('camera') + 'Take photo</button><button class="btn plain" data-act="stopCamera">Cancel</button></div>';
      document.body.appendChild(c); c.addEventListener('close', stopCamera); c.querySelector('video').srcObject = s; c.showModal();
    }).catch(no);
  }
  function shortCenter(c) { return esc(String(c || '').replace(/ \(.*/, '')); }
  function pick(k, v, sub, label) { return '<button data-act="pick" data-k="' + k + '" data-v="' + esc(v) + '"><strong>' + esc(label || v) + '</strong>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</button>'; }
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
    var w = by('pending'), all = F.atab === 'all', said = S.requests.filter(function (r) { return r.talk.length; }).sort(function (a, b) { return a.talk[a.talk.length - 1].at < b.talk[b.talk.length - 1].at ? 1 : -1; }), fresh = said.filter(function (r) { return r.turn === 'team' && r.email !== S.me.email; }).length, can = I.has('approver'), names = (S.approvers || []).join(' or ');
    return head('Approvals', can ? '' : names ? 'You can follow these here. They wait for approval by ' + esc(names) + '.' : 'Nobody is set as approver yet. An app admin can choose one in Settings.') + tabs([['pending', 'Waiting', w.length], ['talk', 'Conversations', fresh], ['all', 'All requests']], F.atab, 'atab') + (all ? cards(S.requests) : F.atab === 'talk' ? (said.length ? '<div class="list">' + said.map(function (r) { var m = r.talk[r.talk.length - 1]; return '<button class="row" data-act="chat" data-id="' + r.id + '"><span class="grow"><strong>' + esc(r.payee) + ', ' + cash(r) + '</strong><small>' + esc(r.description) + '</small><span class="lastmsg">' + esc((m.mine ? 'You' : m.who) + ': ' + m.text) + '</span></span><span class="end"><small>' + many(r.talk.length, 'message') + '</small>' + (turnChip(r) || chip(r)) + '</span></button>'; }).join('') + '</div>' : empty('No conversations yet', 'When someone asks a question about a request, the whole conversation is kept here.')) : w.length ? '<div class="approve">' + w.slice().reverse().map(function (r) {
      return '<article class="card"><div class="shead"><div class="amt">' + cash(r) + '</div>' + turnChip(r) + '</div><h2>' + esc(r.description) + '</h2><dl><dt>For</dt><dd>' + esc(r.payee) + '</dd><dt>Under</dt><dd>' + esc(r.side) + ' / ' + esc(place(r)) + '</dd><dt>Type</dt><dd>' + esc(r.type) + '</dd><dt>Activity</dt><dd>' + esc(day(r.activityDate) || 'Not given') + '</dd><dt>Center</dt><dd>' + esc(r.center) + '</dd></dl>' + files(r) + chatTag(r) +
        (r.amount || !can ? '' : '<label>Amount to approve (₱)<input inputmode="decimal" id="amt-' + r.id + '" autocomplete="off"></label><p class="note">The form was sent without an amount.</p>') + '<div class="bar">' + (can ? '<button class="btn main" data-act="approve" data-id="' + r.id + '">Approve</button><button class="btn plain" data-act="askDecline" data-id="' + r.id + '">Decline</button>' : '') + (canWrite(r) && r.email !== S.me.email ? '<button class="btn plain" data-act="chat" data-id="' + r.id + '">' + (r.talk.length ? 'Open conversation' : 'Ask a question') + '</button>' : '') + '<button class="btn link" data-act="open" data-id="' + r.id + '">Details</button></div></article>';
    }).join('') + '</div>' : empty('Nothing to approve', can ? 'New requests will appear here, and you will get an email.' : 'New requests will appear here.'));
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
    if (t === 'receipts') return out + (l.length ? '<div class="table due">' + l.map(function (r) { return '<div class="tr"><div class="what"><strong>' + esc(r.payee) + '</strong><small>CV ' + esc(r.cvNo) + ', released ' + esc(day(r.releasedOn)) + '. ' + esc(r.description) + '</small>' + files(r) + '</div><b class="num">' + peso(r.amount) + '</b><button class="btn plain" data-act="askSettle" data-id="' + r.id + '">Settle receipts</button></div>'; }).join('') + '</div>' : empty('No receipts due', 'Released cash advances wait here until their receipts are settled.'));
    if (!l.length) return out + empty(t === 'approved' ? 'Nothing to prepare' : 'Nothing to release', t === 'approved' ? 'Approved requests arrive here by themselves.' : 'Vouchers you prepare will wait here until the cash is handed over.') + (t === 'approved' ? formLink() : '');
    out += '<div class="tool"><label class="all"><input type="checkbox" data-change="all"' + (chosen.length === l.length ? ' checked' : '') + '>Select all</label><span class="soft">' + (chosen.length ? chosen.length + ' selected, ' + peso(sum(chosen)) : many(l.length, 'request') + ', ' + peso(sum(l))) + '</span></div>';
    out += '<div class="table">' + l.map(function (r) {
      return '<div class="tr edit' + (F.picked[r.id] ? ' on' : '') + '"><input type="checkbox" aria-label="Select ' + esc(r.payee) + '" data-change="one" data-id="' + r.id + '"' + (F.picked[r.id] ? ' checked' : '') + '><button class="what" data-act="open" data-id="' + r.id + '"><strong>' + (r.cvNo ? 'CV ' + esc(r.cvNo) + ', ' : '') + esc(r.payee) + '</strong><small>' + esc(r.description) + '</small><small>' + esc(place(r)) + ', ' + esc(r.type) + (r.auto ? '. Automatic' : '') + (receiptsOf(r).length ? '. ' + many(receiptsOf(r).length, 'receipt') + ' attached' : '') + (r.ownApproval ? '. Approved by the requester' : '') + '</small></button><b class="num">' + peso(r.amount) + '</b>' +
        '<label><span>Account</span><select data-change="field" data-k="account" data-id="' + r.id + '">' + opts(C.ACCOUNTS, r.account, tidy) + '</select></label><label><span>Deduct from</span><select data-change="field" data-k="fund" data-id="' + r.id + '">' + opts(C.FUNDS, r.fund) + '</select></label>' + (r.auto && t === 'approved' && !r.cvNo ? weeks(r) : '') + chatTag(r) + (r.bills && r.bills.length ? '<button class="billtag" data-act="billFor" data-id="' + r.id + '">' + icon('check') + 'Counts toward monthly bills for ' + monthName(r.bills[0].month) + '</button>' : '') + '</div>';
    }).join('') + '</div><div class="bar stick">' + (t === 'approved' ? '<button class="btn main" data-act="make"' + (chosen.length ? '' : ' disabled') + '>' + icon('print') + 'Prepare ' + (chosen.length ? many(chosen.length, 'voucher') : 'vouchers') + '</button>'
      : '<button class="btn main" data-act="askRelease"' + (chosen.length ? '' : ' disabled') + '>Mark as released</button><button class="btn plain" data-act="printPicked"' + (chosen.length ? '' : ' disabled') + '>' + icon('print') + 'Print</button>') + '</div>';
    return out + (t === 'approved' ? formLink() : '');
  }
  function weeks(r) {
    return '<div class="weeks">' + r.weeks.map(function (d) { var l = r.description.indexOf(': ') > 0 ? C.weekLabel(d) : C.md(d); return '<span>' + l + '<button data-act="skipWeek" data-id="' + r.id + '" data-d="' + d + '" aria-label="Skip ' + l + '">×</button></span>'; }).join('') + '<button class="btn link" data-act="addWeek" data-id="' + r.id + '">' + icon('plus') + 'Next week</button></div>';
  }
  function monthName(m) { return new Date(m + '-01T00:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); }
  function formLink() { return '<p class="center"><button class="btn link" data-act="formRows">Bring in older requests from the Google Form</button></p>'; }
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
      '<div class="desc"><span>Description:</span><p>' + esc(C.fullDescription(r)) + '</p></div><table>' + line('Cash Advance', adv ? r.amount : '') + line('Actual Expense', r.actual) + line('Amount Returned', r.returned) + line('Counterpart', '') + line('Reimbursement', adv ? '' : r.amount) + '</table></div><div class="r"><h4>AMOUNT</h4><b>' + amt + '</b></div></div>' +
      '<footer><div><span>Prepared by:</span><b class="u">' + esc(S.settings.preparedBy) + '</b><small>' + esc(S.settings.preparedTitle) + '</small><p>Date Prepared: <span class="u">' + esc(date) + '</span></p></div><div><span>Received by:</span><b class="u">' + esc(r.payee) + '</b><small>(Printed Name &amp; Signature)</small><p>Date Received: <span class="u"></span></p></div></footer></section>';
  }
  function sheets(list) { var o = ''; for (var i = 0; i < list.length; i += 2) o += '<div class="sheet">' + voucher(list[i]) + (list[i + 1] ? '<div class="cut"></div>' + voucher(list[i + 1]) : '') + '</div>'; return o; }
  /* Receipts print after the vouchers, one to a page, so they are not forgotten. */
  function receiptsOf(r) { return (r.files || []).map(function (f) { return f.id; }).concat(C.formFiles(r)); }
  var kept = {}; // receipts already fetched, while the app stays open
  function pdfPages(f) {
    return import(new URL('vendor/pdfjs/pdf.min.mjs', document.baseURI).href).then(function (lib) {
      lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      return lib.getDocument({ data: Uint8Array.from(atob(f.data), function (c) { return c.charCodeAt(0); }) }).promise;
    }).then(function (doc) {
      var out = [], step = function (n) {
        if (n > Math.min(doc.numPages, 20)) return out;
        return doc.getPage(n).then(function (pg) { var v = pg.getViewport({ scale: 1500 / pg.getViewport({ scale: 1 }).width }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; return pg.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: v }).promise.then(function () { out.push(c.toDataURL('image/jpeg', 0.85)); return step(n + 1); }); });
      }; return step(1);
    });
  }
  function fetchReceipt(r, fileId) {
    if (kept[fileId]) return Promise.resolve(kept[fileId]);
    return I.send('file', { id: r.id, fileId: fileId }).then(function (f) {
      if (f.mime === 'application/pdf') return pdfPages(f);
      var im = new Image(); im.src = 'data:' + f.mime + ';base64,' + f.data; return im.decode().then(function () { return [im.src]; });
    }).then(function (pages) { return kept[fileId] = pages; }, function () { return null; });
  }
  function slip(r, src, n, of) {
    return '<div class="sheet slip"><header>' + I.LOGO + '<div><b>Receipt ' + n + ' of ' + of + ' for CV ' + esc(r.cvNo) + '</b><span>' + esc(r.payee) + ', ' + peso(r.amount) + '. ' + esc(C.fullDescription(r)) + '</span></div></header><div class="shot">' + (src ? '<img alt="Receipt for CV ' + esc(r.cvNo) + '" src="' + src + '">' : '<p>This receipt could not be shown here.<br>Please open it from request ' + esc(r.id) + ' and print it separately.</p>') + '</div></div>';
  }
  function slips() { return F.slips.map(function (x) { return (x.pages || [null]).map(function (p) { return { r: x.r, src: p }; }); }).reduce(function (a, b) { return a.concat(b); }, []).map(function (x, i, all) { var same = all.filter(function (y) { return y.r === x.r; }); return slip(x.r, x.src, same.indexOf(x) + 1, same.length); }); }
  function drawPreview(left) {
    var box = document.getElementById('slips'); if (!box) return; var l = slips(), use = !F.noSlips, v = Math.ceil(F.printing.length / 2), bad = F.slips.filter(function (x) { return !x.pages; }).length;
    box.innerHTML = use ? l.join('') : ''; document.getElementById('pcount').textContent = many(F.printing.length, 'voucher') + (F.jobs && use ? ' and ' + many(F.jobs, 'receipt') : '') + ', ' + (left && use ? 'getting the receipts…' : many(v + (use ? l.length : 0), 'page'));
    document.getElementById('pbtn').disabled = !!(left && use);
    document.getElementById('pbad').innerHTML = bad && use ? '<p class="note">' + many(bad, 'receipt') + ' could not be shown. The page says which request to open.</p>' : '';
  }
  function preview(ids) {
    var l = ids.map(get).filter(function (r) { return r && r.cvNo; }).sort(function (a, b) { return a.cvNo - b.cvNo; }), run = F.run = {}, jobs = []; F.printing = l; F.slips = [];
    l.forEach(function (r) { receiptsOf(r).forEach(function (f) { jobs.push([r, f]); }); }); F.jobs = jobs.length;
    I.dialog('<div class="dhead"><h2 id="pcount" aria-live="polite"></h2><button class="btn plain" data-act="close">Close</button><button class="btn main" id="pbtn" data-act="print">' + icon('print') + 'Print</button></div>' + (jobs.length ? '<label class="all"><input type="checkbox" data-change="slips"' + (F.noSlips ? '' : ' checked') + '>Print the receipts too, on their own pages</label>' : '<p class="soft">No receipts were attached to ' + (l.length === 1 ? 'this request.' : 'these requests.') + '</p>') + '<div id="pbad"></div><div class="preview">' + sheets(l) + '<div id="slips"></div></div>', true);
    F.left = jobs.length; drawPreview(F.left);
    (function next() { var j = jobs.shift(); if (!j || F.run !== run) return; fetchReceipt(j[0], j[1]).then(function (pages) { if (F.run !== run) return; F.slips.push({ r: j[0], pages: pages }); F.left--; drawPreview(F.left); next(); }); })();
  }

  /* One request */
  function detail(r) {
    var steps = ['pending', 'approved', 'voucher', 'released'], at = steps.indexOf(r.status), fin = I.has('finance') && (r.status === 'approved' || r.status === 'voucher'), own = r.email === S.me.email && r.status === 'pending', can = I.has('approver') && r.status === 'pending';
    var row = function (k, v) { return v ? '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>' : ''; };
    return '<div class="dhead"><h2>' + cash(r) + '</h2><button class="btn plain" data-act="close">Close</button></div><p class="big">' + esc(r.description) + '</p>' +
      (at < 0 ? '<p>' + chip(r) + (r.decisionNote ? ' ' + esc(r.decisionNote) : '') + '</p>' : '<ol class="track">' + ['Sent', 'Approved', 'Voucher', 'Released'].map(function (s, i) { return '<li class="' + (i <= at ? 'ok' : '') + '">' + s + '</li>'; }).join('') + '</ol>') +
      '<dl>' + row('Request', r.id) + row('For', r.payee) + row('Sent by', r.submittedBy) + row('Under', r.side + ' / ' + place(r)) + row('Type', r.type) + row('Purpose', C.KINDS[r.kind]) + row('Center', r.center) + row('Activity', day(r.activityDate)) + row('CV number', r.cvNo) + (S.me.roles.length ? row('Account', tidy(r.account)) + row('Deduct from', r.fund) : '') + row('Released', r.releasedOn && day(r.releasedOn) + ' by ' + r.releasedBy) + (r.liquidatedAt ? row('Actual expense', peso(r.actual)) + row('Returned', peso(r.returned)) : '') + (I.has('finance') ? row('In report', r.reportNote) : '') + '</dl>' + files(r) + (r.email === S.me.email && at >= 0 && !r.liquidatedAt ? '<div class="files"><button class="btn plain" data-act="more" data-id="' + r.id + '">' + icon('camera') + 'Add receipts</button></div>' : '') +
      (can && !r.amount ? '<label>Amount to approve (₱)<input inputmode="decimal" id="amt-' + r.id + '" autocomplete="off"></label>' : '') + '<div class="bar">' + (can ? '<button class="btn main" data-act="approve" data-id="' + r.id + '">Approve</button><button class="btn plain" data-act="askDecline" data-id="' + r.id + '">Decline</button>' : '') + (I.has('finance') && !r.auto && at >= 1 ? '<button class="btn plain" data-act="billFor" data-id="' + r.id + '">Monthly bill</button>' : '') + (fin ? '<button class="btn plain" data-act="askEdit" data-id="' + r.id + '">Change details</button>' : '') + (r.cvNo && I.has('finance') && at >= 2 ? '<button class="btn plain" data-act="printOne" data-id="' + r.id + '">' + icon('print') + 'Voucher</button>' : '') + (own || fin ? '<button class="btn danger" data-act="askCancel" data-id="' + r.id + '">Cancel request</button>' : '') + (I.has('finance') ? '<button class="btn danger" data-act="askRemove" data-id="' + r.id + '">Delete</button>' : '') + '</div>' + (r.talk.length || canWrite(r) ? '<h3>Conversation</h3>' + thread(r) + '<p class="gap"><button class="btn ' + (r.email === S.me.email && r.turn === 'requester' ? 'main' : 'plain') + '" data-act="chat" data-id="' + r.id + '">' + icon('chat') + (r.talk.length ? 'Open conversation' + (canWrite(r) ? ' and reply' : '') : r.email === S.me.email ? 'Send a message' : 'Ask a question') + '</button></p>' : '') + '<h3>History</h3><ul class="log" id="log"><li class="soft">Loading…</li></ul>';
  }
  function ask(title, body, form, id, btn, danger) { I.dialog('<form data-form="' + form + '" data-id="' + (id || '') + '"><h2>' + title + '</h2>' + body + '<div class="bar"><button class="btn ' + (danger ? 'danger' : 'main') + '">' + btn + '</button><button type="button" class="btn plain" data-act="close">Not now</button></div></form>'); }
  function openOne(id) { var r = get(id); if (!r) return; I.dialog(detail(r)); I.send('history', { id: r.id }).then(function (l) { var u = document.getElementById('log'); if (u) u.innerHTML = l.map(function (x) { return '<li><b>' + esc(x.action) + '</b> ' + esc(x.who) + ', ' + esc(new Date(x.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + (x.note ? '<br>' + esc(x.note) : '') + '</li>'; }).join(''); }, function (e) { I.toast(e.message, true); }); }
  function relNote(d) { return 'This goes into the ' + new Date(d.slice(0, 7) + '-01T00:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) + ' report, even if the request is for an earlier month.'; }
  function done(msg) { return function () { I.closeDialog(); I.render(); I.toast(msg); }; }
  var reason = function (l) { return '<label>' + l + '<textarea name="note" rows="3" maxlength="300" required></textarea></label>'; };
  var picked = function () { return Object.keys(F.picked).filter(function (id) { return F.picked[id] && get(id) && get(id).status === F.tab; }).sort(); };

  document.addEventListener('input', function (e) { if (e.target.matches('[data-search]')) { F.search = e.target.value; document.getElementById('released').innerHTML = releasedTable(); } });
  document.getElementById('dialog').addEventListener('close', function () { F.more = null; });
  window.addEventListener('afterprint', function () { document.getElementById('print').innerHTML = ''; });

  I.add({
    nav: function () {
      var n = [{ view: 'new', label: 'New request', icon: 'plus' }, { view: 'mine', label: 'My requests', icon: 'list' }];
      if (I.has('approver') || I.has('finance')) n.push({ view: 'approvals', label: 'Approvals', icon: 'check', count: I.has('approver') ? by('pending').length : 0 });
      if (I.has('finance')) n.push({ view: 'finance', label: 'Finance', icon: 'cash', count: by('approved').length + by('voucher').length });
      return n;
    },
    home: home, views: { 'new': newView, mine: myView, approvals: approvalsView, finance: financeView },
    actions: {
      startNew: function () { F.draft = null; I.go('new'); },
      todo: function (el) { if (el.dataset.view === 'finance') F.tab = el.dataset.tab; else F.atab = el.dataset.tab === 'talk' ? 'talk' : 'pending'; I.go(el.dataset.view); },
      chat: function (el) { openChat(el.dataset.id); },
      pick: function (el) { var d = F.draft, k = el.dataset.k; if (d[k] !== el.dataset.v) { if (k === 'side') { d.center = d.area = d.unit = d.kind = ''; } if (k === 'area') d.kind = ''; } d[k] = el.dataset.v; d.step = k === 'side' ? 2 : k === 'center' ? 3 : 4; I.render(); window.scrollTo(0, 0); },
      stepBack: function () { saveDraft(); var d = F.draft; d.step = d.step === 4 ? (d.side === 'Operation' ? 3 : 2) : d.step - 1; I.render(); },
      dropFile: function (el) { if (!F.more) saveDraft(); holder().files.splice(Number(el.dataset.i), 1); redraw(); },
      addWeek: function (el) { I.call('week', { id: el.dataset.id, add: true }); }, skipWeek: function (el) { I.call('week', { id: el.dataset.id, skip: el.dataset.d }, function () { I.render(); I.toast('Skipped. It will not be added again.'); }); },
      camera: openCamera, stopCamera: stopCamera,
      snap: function () { var v = document.querySelector('#camera video'); if (!v.videoWidth) return; var c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); stopCamera(); c.toBlob(function (b) { addFiles([new File([b], 'receipt ' + ((holder().files || []).length + 1) + '.jpg', { type: 'image/jpeg' })]); }, 'image/jpeg', 0.9); },
      more: function (el) { F.more = { id: el.dataset.id, files: [] }; moreDialog(); },
      atab: function (el) { F.atab = el.dataset.tab; I.render(); }, ftab: function (el) { F.tab = el.dataset.tab; F.picked = {}; I.render(); },
      open: function (el) { openOne(el.dataset.id); },
      file: function (el) {
        I.call('file', { id: el.dataset.id, fileId: el.dataset.file }, function (f) {
          var bytes = Uint8Array.from(atob(f.data), function (c) { return c.charCodeAt(0); }), url = URL.createObjectURL(new Blob([bytes], { type: f.mime }));
          I.dialog('<div class="dhead"><h2>Receipt</h2><button class="btn plain" data-act="close">Close</button></div>' + (/^image\//.test(f.mime) ? '<img class="receipt" alt="Receipt" src="' + url + '">' : '<p><a class="btn main" target="_blank" rel="noopener" href="' + url + '">Open the PDF</a></p>'), true);
        });
      },
      approve: function (el) { var x = (el.closest('article, dialog') || document).querySelector('#amt-' + el.dataset.id); if (x && !x.value.trim()) { x.focus(); return I.toast('Enter the amount to approve.', true); } I.call('decide', { id: el.dataset.id, approve: true, amount: x ? x.value : '' }, done('Approved and sent to Finance.')); },
      askDecline: function (el) { ask('Decline this request?', reason('Reason, which the requester will see'), 'decline', el.dataset.id, 'Decline', true); },
      askRemove: function (el) {
        var r = get(el.dataset.id), later = r.cvNo ? S.requests.filter(function (x) { return x.status === 'voucher' && Number(x.cvNo) > Number(r.cvNo); }).sort(function (a, b) { return a.cvNo - b.cvNo; }) : [], li = function (t) { return '<li>' + t + '</li>'; };
        I.dialog('<h2>Delete ' + r.id + '?</h2><p class="big">' + esc(r.payee) + ', ' + cash(r) + '<br>' + esc(r.description) + '</p><ul class="what-goes">' + li('The request, its conversation and its receipts are deleted.') + (r.report === 'yes' ? li('It is taken out of the financial report, so the fund gets the ' + peso(r.amount) + ' back.') : '') + (later.length ? li('These vouchers are not released yet, so they move down: ' + later.slice(0, 6).map(function (x, i) { return x.cvNo + ' becomes ' + (i ? later[i - 1].cvNo : r.cvNo) + ' (' + esc(x.payee) + ')'; }).join(', ') + (later.length > 6 ? ' and ' + (later.length - 6) + ' more' : '') + '. Print them again.') : r.cvNo ? li('CV ' + r.cvNo + ' will be used for the next voucher you prepare.') : '') + (r.cvNo ? li('Released vouchers keep their numbers.') : '') + (r.status === 'released' ? li('Throw away the printed voucher of CV ' + r.cvNo + ', because its number will be used again.') : '') + (r.auto ? li('These dates will not be added again. To pay them later, use "Back to To prepare" instead.') : '') + (r.source ? li('The old Google Form list keeps its row, marked CANCELLED.') : '') + '</ul><p class="note">This cannot be undone. The requester is not emailed.</p><div class="bar"><button class="btn danger" data-act="removeYes" data-id="' + r.id + '">Delete everywhere</button>' + (r.cvNo && ['voucher', 'released'].indexOf(r.status) >= 0 ? '<button class="btn plain" data-act="removeYes" data-back="1" data-id="' + r.id + '">Back to To prepare</button>' : '') + '<button class="btn plain" data-act="close">Not now</button></div>');
      },
      removeYes: function (el) { var back = !!el.dataset.back; F.picked = {}; I.call('remove', { id: el.dataset.id, back: back }, done(back ? 'Sent back to To prepare. Its CV number was given up.' : 'Deleted everywhere.')); },
      askCancel: function (el) { ask('Cancel this request?', reason('Reason'), 'cancel', el.dataset.id, 'Cancel request', true); },
      askEdit: function (el) { var r = get(el.dataset.id); ask('Change details', '<label>Description<textarea name="description" rows="3" maxlength="300" required>' + esc(r.description) + '</textarea></label><label>Amount (₱)<input name="amount" inputmode="decimal" required value="' + r.amount + '"></label><label>Reason, if the amount changes<input name="note" maxlength="300"></label><p class="note">A higher amount goes back to the approver first.</p>', 'edit', r.id, 'Save changes'); },
      make: function () { var ids = picked(); I.call('makeVouchers', { ids: ids }, function () { F.tab = 'voucher'; F.picked = {}; ids.forEach(function (id) { F.picked[id] = true; }); I.render(); preview(ids); }); },
      printPicked: function () { preview(picked()); }, printOne: function (el) { preview([el.dataset.id]); },
      print: function () { if (S.demo && window.self !== window.top) return I.toast('This preview window cannot print. Printing works on the app\'s own website.', true); var box = document.getElementById('print'); box.innerHTML = sheets(F.printing) + (F.noSlips ? '' : slips().join('')); Promise.all(Array.prototype.map.call(box.querySelectorAll('img'), function (i) { return i.decode().catch(function () {}); })).then(function () { window.print(); }); },
      askRelease: function () { var l = picked().map(get); ask('Release ' + many(l.length, 'voucher') + '?', '<p class="big">' + peso(sum(l)) + '</p><p>Confirm that the cash was handed over. The app will add ' + (l.length === 1 ? 'it' : 'them') + ' to the financial report and tell the ' + (l.length === 1 ? 'requester.' : 'requesters.') + '</p><label>Date the cash was given<input type="date" name="date" required max="' + S.today + '" value="' + S.today + '" data-change="relDate"></label><p class="note" id="relnote">' + relNote(S.today) + '</p>', 'release', '', 'Yes, released'); },
      askSettle: function (el) { var r = get(el.dataset.id); ask('Settle receipts', '<p>' + esc(r.payee) + ' received ' + peso(r.amount) + ' under CV ' + esc(r.cvNo) + '.</p>' + (r.files.length ? '' : '<p class="soft">No receipt photos were sent in the app.</p>') + '<label>Total of the receipts (₱)<input name="actual" inputmode="decimal" required></label><p class="note">The app works out the change to be returned.</p>', 'settle', r.id, 'Save'); },
      retry: function () { I.call('retryReport', {}, function () { I.render(); var n = by('released').filter(function (r) { return r.report !== 'yes'; }); I.toast(n.length ? n[0].reportNote : 'All released requests are in the report.', !!n.length); }); },
      formRows: function () { I.call('formRows', {}, function (l) { if (!l.length) return I.toast('There are no open requests in the Google Form list.'); I.dialog('<form data-form="import"><h2>Open Google Form requests</h2><p class="soft">Choose the ones to send for approval.</p><div class="imports">' + l.map(function (f) { return '<label><input type="checkbox" name="s" value="' + esc(f.source) + '"><span><b>' + esc(f.name) + ', ' + cash({ amount: Number(f.amount) }) + '</b><small>' + esc(f.description) + (f.submitted ? '. Sent ' + esc(f.submitted) : '') + '</small></span></label>'; }).join('') + '</div><div class="bar"><button class="btn main">Send for approval</button><button type="button" class="btn plain" data-act="close">Not now</button></div></form>'); }); }
    },
    changes: {
      relDate: function (el) { if (el.value) document.getElementById('relnote').textContent = relNote(el.value); },
      slips: function (el) { F.noSlips = !el.checked; drawPreview(F.left); },
      area: function (el) { var d = F.draft; d.area = el.value; d.unit = d.kind = ''; I.render(); var u = document.querySelector('[name=unit]'); (u || document.querySelector('[name=area]')).focus(); },
      unit: function (el) { F.draft.unit = el.value; document.querySelector('[data-form=place] .btn.main').disabled = !el.value; },
      type: function (el) { document.getElementById('need').textContent = need(el.value); document.getElementById('receipts').classList.toggle('must', el.value === 'Reimbursement'); },
      files: function (el) { addFiles(el.files); },
      one: function (el) { F.picked[el.dataset.id] = el.checked; I.render(); }, all: function (el) { by(F.tab).forEach(function (r) { F.picked[r.id] = el.checked; }); I.render(); },
      field: function (el) { var p = { id: el.dataset.id }; p[el.dataset.k] = el.value; I.call('edit', p).then(function (d) { if (!d) I.render(); }); }
    },
    forms: {
      place: function () { if (F.draft.area && F.draft.unit) { F.draft.step = 4; I.render(); window.scrollTo(0, 0); } },
      more: function () { var m = F.more; I.call('addReceipts', m, function () { F.more = null; done('Receipts sent to Finance.')(); }); },
      request: function () {
        saveDraft(); var d = F.draft; if (d.type === 'Reimbursement' && !(d.files || []).length) { document.getElementById('receipts').scrollIntoView({ block: 'center' }); return I.toast('Add a photo of the receipt so you can be paid back.', true); }
        I.call('submit', d, function () { F.draft = null; I.go('mine'); I.toast('Sent for approval.'); });
      },
      talk: function (f) { var id = f.dataset.id; I.call('message', { id: id, text: f.text.value }, function () { I.render(); openChat(id); I.toast('Sent.'); }); },
      decline: function (f) { I.call('decide', { id: f.dataset.id, approve: false, note: f.note.value }, done('Declined. The requester was told why.')); },
      cancel: function (f) { I.call('cancel', { id: f.dataset.id, note: f.note.value }, done('Request cancelled.')); },
      edit: function (f) { I.call('edit', { id: f.dataset.id, description: f.description.value, amount: f.amount.value, note: f.note.value }, function () { var back = get(f.dataset.id).status === 'pending'; done(back ? 'Saved and sent back for approval.' : 'Changes saved.')(); }); },
      release: function (f) { I.call('release', { ids: picked(), date: f.elements.date.value }, function () { F.picked = {}; var late = by('released').filter(function (r) { return r.report !== 'yes'; }); done(late.length ? 'Released. The report still needs attention.' : 'Released and added to the financial report.')(); }); },
      settle: function (f) { var id = f.dataset.id; I.call('liquidate', { id: id, actual: f.actual.value }, function () { var r = get(id); done(r.actual > r.amount ? 'Saved. The receipts are ' + peso(r.actual - r.amount) + ' over the advance.' : 'Saved. Change to return: ' + peso(r.returned) + '.')(); }); },
      'import': function (f) { var s = Array.prototype.map.call(f.querySelectorAll('[name=s]:checked'), function (x) { return x.value; }); if (!s.length) return I.toast('Choose at least one request.', true); I.call('importRows', { sources: s }, done('Sent for approval.')); }
    }
  });
})();
