const test = require('node:test'), A = require('node:assert');
global.IkthusCore = require('../js/core.js'); const Demo = require('../js/demo.js');
function world() {
  const s = Demo.makeStore({ today: '2026-12-31' }), c = IkthusCore.create(s);
  [['r@x.co', ''], ['a@x.co', 'approver'], ['f@x.co', 'finance'], ['m@x.co', 'admin']].forEach(([e, r], i) => { s.insert('People', { id: 'p' + i, email: e, name: e, roles: r }); s.insert('Sessions', { id: s.hash(e), email: e, expires: '9e15' }); });
  s.setSetting('nextCv', '327');
  const go = (who, a, p) => c.handle(a, p, who + '@x.co');
  const ask = (o = {}) => go('r', 'submit', { side: 'Operation', area: 'Worship', unit: 'iSWAAT', kind: 'food', type: 'Cash Advance', center: 'N/A', payee: 'Ana Cruz', description: 'Snacks', amount: '1,500', activityDate: '2026-12-31', ...o }).requests[0];
  const get = id => s.list('Requests').find(r => r.id === id);
  return { s, c, go, ask, get };
}
test('a request goes from submit to release and into the report, from the General Fund', () => {
  const { s, go, ask, get } = world(); const r = ask();
  A.equal(r.status, 'pending'); A.equal(r.fund, 'General Fund'); A.equal(r.account, 'Worship | Subsistence Expenses'); A.deepEqual(s.mails.at(-1).to, ['a@x.co']);
  go('a', 'decide', { id: r.id, approve: true }); A.equal(get(r.id).status, 'approved'); A.ok(s.mails.some(m => m.to[0] === 'f@x.co'));
  go('f', 'makeVouchers', { ids: [r.id] }); A.equal(get(r.id).cvNo, '327'); A.equal(get(r.id).cvDate, '2026-12-31');
  go('f', 'release', { ids: [r.id] }); A.equal(get(r.id).status, 'released');
  A.deepEqual(s.report[0], { date: '2026-12-31', cv: '327', account: 'Worship | Subsistence Expenses', description: 'Snacks', amount: 1500, fund: 'General Fund' });
  A.throws(() => go('f', 'release', { ids: [r.id] })); A.equal(s.report.length, 1);
  go('f', 'liquidate', { id: r.id, actual: '1,200.50' }); A.equal(get(r.id).returned, '299.5');
});
test('only the right people can act', () => {
  const { go, ask } = world(), r = ask();
  for (const w of ['r', 'f', 'm']) A.throws(() => go(w, 'decide', { id: r.id, approve: true }), /not allowed/);
  go('a', 'decide', { id: r.id, approve: true });
  for (const w of ['r', 'a', 'm']) A.throws(() => go(w, 'makeVouchers', { ids: [r.id] }), /not allowed/);
  for (const w of ['r', 'a', 'f']) A.throws(() => go(w, 'savePerson', { email: 'z@z.co', name: 'Z', roles: ['admin'] }), /not allowed/);
  A.throws(() => go('nobody', 'load'), /sign in/); A.throws(() => go('r', 'constructor'), /Unknown/);
});
test('requesters see only their own requests and files', () => {
  const { s, c, go, ask } = world(), r = ask({ type: 'Reimbursement', files: [{ name: 'a.png', mime: 'image/png', data: 'AA' }] });
  s.insert('People', { id: 'q', email: 'q@x.co', name: 'Q', roles: '' }); s.insert('Sessions', { id: s.hash('q@x.co'), email: 'q@x.co', expires: '9e15' });
  A.equal(go('q', 'load').requests.length, 0); A.throws(() => go('q', 'file', { id: r.id, fileId: r.files[0].id })); A.throws(() => go('q', 'history', { id: r.id })); A.throws(() => go('q', 'cancel', { id: r.id }));
});
test('raising the amount goes back for approval, lowering does not, and the CV number is kept', () => {
  const { go, ask, get } = world(), r = ask(); go('a', 'decide', { id: r.id, approve: true }); go('f', 'makeVouchers', { ids: [r.id] });
  A.throws(() => go('f', 'edit', { id: r.id, amount: 1000 }), /why/); go('f', 'edit', { id: r.id, amount: 1000, note: 'less' }); A.equal(get(r.id).status, 'voucher');
  go('f', 'edit', { id: r.id, amount: 5000, note: 'more' }); A.equal(get(r.id).status, 'pending'); A.throws(() => go('f', 'release', { ids: [r.id] }));
  go('a', 'decide', { id: r.id, approve: true }); go('f', 'makeVouchers', { ids: [r.id] }); A.equal(get(r.id).cvNo, '327');
});
test('CV numbers never repeat and carry on into the new year', () => {
  const { s, go, ask, get } = world(), ids = [ask(), ask(), ask()].map(r => r.id); ids.forEach(id => go('a', 'decide', { id, approve: true }));
  go('f', 'makeVouchers', { ids: ids.slice(0, 2) }); A.deepEqual(ids.slice(0, 2).map(i => get(i).cvNo), ['327', '328']);
  A.throws(() => go('m', 'saveSettings', { nextCv: 300 }), /already used/);
  s.day = '2027-01-03'; go('f', 'makeVouchers', { ids: [ids[2]] }); A.equal(get(ids[2]).cvNo, '329'); A.equal(get(ids[2]).cvDate, '2027-01-03');
});
test('a full report does not block release and can be retried', () => {
  const { s, go, ask, get } = world(), r = ask(); go('a', 'decide', { id: r.id, approve: true }); go('f', 'makeVouchers', { ids: [r.id] }); s.reportFull = true;
  go('f', 'release', { ids: [r.id] }); A.equal(get(r.id).report, 'no'); s.reportFull = false; go('f', 'retryReport'); go('f', 'retryReport'); A.equal(s.report.length, 1);
});
test('bad input is refused', () => {
  const { ask, go } = world(); for (const o of [{ amount: '0' }, { amount: '-5' }, { amount: 'abc' }, { unit: 'x' }, { side: 'Nope' }, { description: ' ' }, { type: 'Reimbursement' }, { activityDate: '' }]) A.throws(() => ask(o));
  const r = ask(); A.throws(() => go('a', 'decide', { id: r.id, approve: false }), /reason/); go('a', 'decide', { id: r.id, approve: false, note: 'no quote' }); A.throws(() => go('a', 'decide', { id: r.id, approve: true }), /already/);
});
test('sign-in needs the right code and locks after five tries', () => {
  const { c } = world(); c.handle('requestCode', { email: 'New@x.co' });
  for (let i = 0; i < 5; i++) A.throws(() => c.handle('signIn', { email: 'new@x.co', code: '0' })); A.throws(() => c.handle('signIn', { email: 'new@x.co', code: '123456', name: 'N' }), /Too many/);
  c.handle('requestCode', { email: 'new@x.co' }); const { token } = c.handle('signIn', { email: 'new@x.co', code: '123456', name: 'New' }); A.deepEqual(c.handle('load', {}, token).me.roles, []);
  c.handle('signOut', {}, token); A.throws(() => c.handle('load', {}, token));
});
test('old Google Form rows import once and are marked when released', () => {
  const { s, go, get } = world(); s.form = [{ source: 'CURRENT!183', purpose: '', name: 'Ana', email: 'R@x.co', ministry: 'iSwaat', accountType: 'Worship Services', description: 'Snacks', type: 'Cash Advance', center: 'N/A', amount: '999', activityDate: '' }];
  go('f', 'importRows', { sources: ['CURRENT!183'] }); A.equal(go('f', 'formRows').length, 0); const id = s.list('Requests')[0].id; A.equal(get(id).unit, 'iSWAAT');
  go('a', 'decide', { id, approve: true }); go('f', 'makeVouchers', { ids: [id] }); go('f', 'release', { ids: [id] }); A.deepEqual(s.marks[0], ['CURRENT!183', 'DISBURSED', '327']);
});
test('every suggested account exists in the report dropdown', () => {
  for (const side in IkthusCore.ORG) for (const g of IkthusCore.ORG[side]) for (const k of IkthusCore.kindsFor(side, g.area)) A.ok(IkthusCore.ACCOUNTS.includes(IkthusCore.suggestAccount(side, g.area, k)), [side, g.area, k].join());
});
test('receipts can be added later by the requester, and Finance is told', () => {
  const { s, go, ask, get } = world(), r = ask(), pic = [{ name: 'a.jpg', mime: 'image/jpeg', data: 'AA' }];
  go('a', 'decide', { id: r.id, approve: true }); go('f', 'makeVouchers', { ids: [r.id] }); go('f', 'release', { ids: [r.id] });
  A.throws(() => go('a', 'addReceipts', { id: r.id, files: pic }), /cannot add/); A.throws(() => go('r', 'addReceipts', { id: r.id, files: [] }), /at least one/); A.throws(() => go('r', 'addReceipts', { id: r.id, files: [{ name: 'x', mime: 'text/html', data: 'AA' }] }), /photos or PDF/);
  go('r', 'addReceipts', { id: r.id, files: pic }); go('r', 'addReceipts', { id: r.id, files: pic }); A.equal(JSON.parse(get(r.id).files).length, 2); A.match(s.mails.at(-1).subject, /Receipts sent/); A.deepEqual(s.mails.at(-1).to, ['f@x.co']);
  go('f', 'liquidate', { id: r.id, actual: 10 }); A.throws(() => go('r', 'addReceipts', { id: r.id, files: pic }), /closed/);
});
test('weekly payments follow the church pattern without a request or approval', () => {
  const { s, c, go, get } = world(), base = { side: 'Administration', area: 'Ikthus Admin', unit: '', fund: 'General Fund', active: true };
  const gift = { ...base, name: "Pastor's Lovegift", payee: 'Pastor', amount: 6000, per: 'week', account: 'Personnel | Love Gift Expense', nextDate: '2027-01-03', lead: 3 }, mall = { ...base, side: 'Operation', area: 'Worship', unit: 'Worship Admin', name: 'City Mall rental', payee: 'Lead', amount: 6000, per: 'sunday', account: 'Worship | Rental Expense', nextDate: '2027-01-03', lead: 7 };
  A.throws(() => go('f', 'saveAutomatic', gift), /not allowed/); A.throws(() => go('m', 'saveAutomatic', { ...gift, nextDate: '2027-01-04' }), /Sunday/);
  go('m', 'saveAutomatic', gift); go('m', 'saveAutomatic', mall); const all = () => s.list('Requests'); A.equal(all().length, 2);
  const [g, m] = all(); A.equal(g.status, 'approved'); A.equal(g.description, "Pastor's Lovegift: Jan 3-9, 2027"); A.equal(m.description, 'City Mall rental for Jan 3, 2027');
  c.daily(); c.daily(); A.equal(all().length, 2, 'never added twice');
  s.day = '2027-01-08'; c.daily(); A.equal(get(g.id).description, "Pastor's Lovegift: Jan 3-9, Jan 10-16, 2027"); A.equal(get(g.id).amount, '12000'); A.equal(get(m.id).description, 'City Mall rental for Jan 3 & 10, 2027');
  go('f', 'week', { id: m.id, skip: '2027-01-03' }); A.equal(get(m.id).amount, '6000'); A.equal(get(m.id).description, 'City Mall rental for Jan 10, 2027'); c.daily(); A.equal(get(m.id).amount, '6000');
  go('f', 'week', { id: g.id, add: true }); go('f', 'week', { id: g.id, add: true }); go('f', 'week', { id: g.id, add: true }); A.equal(get(g.id).description, "Pastor's Lovegift: Jan 3-9, Jan 10-16, Jan 17-23, Jan 24-30, Jan 31-Feb 6, 2027"); A.equal(get(g.id).amount, '30000');
  go('f', 'makeVouchers', { ids: [g.id] }); go('f', 'release', { ids: [g.id] }); A.equal(s.report[0].amount, 30000); c.daily(); A.equal(all().length, 2, 'paid weeks are not repeated');
  A.throws(() => go('f', 'week', { id: g.id, add: true }), /already prepared/); A.throws(() => go('f', 'liquidate', { id: g.id, actual: 1 }));
  s.day = '2027-02-05'; c.daily(); const n = all().filter(r => r.auto === g.auto).at(-1); A.equal(n.description, "Pastor's Lovegift: Feb 7-13, 2027"); A.equal(n.amount, '6000');
  go('f', 'week', { id: m.id, skip: '2027-01-10' }); A.ok(get(m.id));
});
test('vouchers and the report name the center and team', () => {
  const { s, go, ask } = world(), r = ask({ center: 'Ikthus South (Robinsons)', description: 'Refreshments' }), f = IkthusCore.fullDescription;
  go('a', 'decide', { id: r.id, approve: true }); go('f', 'makeVouchers', { ids: [r.id] }); go('f', 'release', { ids: [r.id] }); A.equal(s.report[0].description, 'Ikthus South: iSWAAT - Refreshments');
  const b = { side: 'Operation', area: 'Worship', unit: 'iSWAAT', center: 'Ikthus North (Citymall)' };
  A.equal(f({ ...b, description: 'IKTHUS NORTH: iSwaat - Water' }), 'IKTHUS NORTH: iSwaat - Water'); A.equal(f({ ...b, description: 'iSwaat stocks' }), 'Ikthus North: iSwaat stocks'); A.equal(f({ ...b, description: 'North side lights' }), 'Ikthus North: iSWAAT - North side lights');
  A.equal(f({ ...b, auto: 'x', description: 'City Mall rental for Jan 10, 2027' }), 'City Mall rental for Jan 10, 2027'); A.equal(f({ ...b, center: 'N/A', description: 'Van' }), 'Van'); A.equal(f({ side: 'Administration', area: 'Rentals', center: 'Ikthus South (Robinsons)', description: 'Rent' }), 'Rent');
});
test('Google Form requests come in by themselves, once, without emailing people who do not know the app', () => {
  const { s, c, go, get } = world(), row = o => ({ sent: '2026-12-29', name: 'Lia', email: 'lia@x.co', ministry: 'OTHERS', accountType: 'Rentals', description: 'Robinsons Cinema & Storage Rental ', purpose: 'June 2026-October 2026', type: 'Cash Advance', center: 'Ikthus South (Robinsons)', amount: '243500', activityDate: '2026-12-29', receipts: '', ...o });
  s.form = [row({ source: 'b' }), row({ source: 'a', sent: '2026-05-19', amount: '500' }), row({ source: 'c', ministry: 'iSwaat', accountType: 'Worship Services', description: 'Snacks', purpose: 'Snacks', amount: '' })];
  A.equal(c.fromForm(), 0, 'off until a start date is set'); s.setSetting('formSince', '2026-12-22'); A.equal(c.fromForm(), 2); A.equal(c.fromForm(), 0);
  const all = s.list('Requests'), rent = all.find(r => r.source === 'b'), snack = all.find(r => r.source === 'c');
  A.equal(rent.status, 'pending'); A.equal(rent.amount, '243500'); A.equal(rent.description, 'Robinsons Cinema & Storage Rental (June 2026-October 2026)'); A.equal(rent.account, 'Worship | Rental Expense'); A.equal(snack.amount, '0'); A.equal(snack.description, 'Snacks');
  A.equal(s.mails.length, 1); A.deepEqual(s.mails[0].to, ['a@x.co']);
  A.throws(() => go('a', 'decide', { id: snack.id, approve: true }), /amount/); go('a', 'decide', { id: snack.id, approve: true, amount: '1,200' }); A.equal(get(snack.id).amount, '1200'); go('a', 'decide', { id: rent.id, approve: true, amount: '5' }); A.equal(get(rent.id).amount, '243500');
  go('f', 'makeVouchers', { ids: [snack.id, rent.id] }); go('f', 'release', { ids: [snack.id] }); A.ok(!s.mails.some(m => m.to.includes('lia@x.co'))); A.deepEqual(s.marks.at(-1).slice(0, 2), ['c', 'DISBURSED']);
});
