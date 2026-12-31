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
test('an account with a passcode needs it as well as the email code', () => {
  const { s, c, go } = world(), other = (c.handle('requestCode', { email: 'f@x.co' }), c.handle('signIn', { email: 'f@x.co', code: '123456' }).token);
  for (const bad of ['', '12345', '111111', '123456']) A.throws(() => go('f', 'setPasscode', { next: bad })); go('f', 'setPasscode', { next: 'blue-Fish7' });
  A.throws(() => c.handle('load', {}, other), /sign in/, 'others are signed out'); A.equal(go('f', 'load').me.hasPass, true); A.ok(!JSON.stringify(s.tables.People).includes('blue-Fish7')); A.ok(!JSON.stringify(go('m', 'settings')).includes(s.tables.People[2].pass));
  c.handle('requestCode', { email: 'f@x.co' }); A.deepEqual(c.handle('signIn', { email: 'f@x.co', code: '123456' }), { needsPass: true }); A.throws(() => c.handle('signIn', { email: 'f@x.co', code: '123456', passcode: 'nope' }), /not correct/);
  const t = c.handle('signIn', { email: 'f@x.co', code: '123456', passcode: 'blue-Fish7' }).token; A.ok(c.handle('load', {}, t).me); A.throws(() => c.handle('setPasscode', { next: 'another1', current: 'x' }, t), /not correct/);
  c.handle('requestCode', { email: 'f@x.co' }); for (let i = 0; i < 4; i++) A.throws(() => c.handle('signIn', { email: 'f@x.co', code: '123456', passcode: 'nope' })); A.throws(() => c.handle('signIn', { email: 'f@x.co', code: '123456', passcode: 'blue-Fish7' }), /Too many/);
  c.handle('requestCode', { email: 'r@x.co' }); A.ok(c.handle('signIn', { email: 'r@x.co', code: '123456' }).token, 'others need only the code');
});
test('a device can ask for the passcode every time the app is opened', () => {
  const { s, c, go } = world(), again = /sign in/; A.throws(() => go('f', 'lockDevice'), /passcode first/); go('f', 'setPasscode', { next: 'blue-Fish7' });
  const { lock } = go('f', 'lockDevice'); A.ok(!JSON.stringify(s.tables.Sessions).includes(lock)); A.throws(() => c.handle('load', {}, lock), again, 'the lock alone opens nothing');
  A.throws(() => c.handle('load', {}, 'lock-' + lock), again); for (const l of ['', undefined, 'x', 'f@x.co']) A.throws(() => c.handle('unlock', { lock: l, passcode: 'blue-Fish7' }), again);
  A.throws(() => c.handle('unlock', { lock, passcode: '' }), /not correct/); A.throws(() => c.handle('unlock', { lock, passcode: 'nope' }), /not correct/);
  const { token } = c.handle('unlock', { lock, passcode: 'blue-Fish7' }); A.equal(c.handle('load', {}, token).me.email, 'f@x.co'); A.equal(s.tables.Sessions.at(-1).expires, lock.split('.').pop(), 'it does not last longer than the first sign-in');
  c.handle('setPasscode', { current: 'blue-Fish7', next: 'red-Bird88', lock }, token); A.throws(() => c.handle('unlock', { lock, passcode: 'blue-Fish7' }), /not correct/); const t2 = c.handle('unlock', { lock, passcode: 'red-Bird88' }).token;
  A.throws(() => c.handle('unlockDevice', { lock, passcode: 'nope' }, t2), /not correct/); c.handle('signOut', { lock }, t2); A.throws(() => c.handle('unlock', { lock, passcode: 'red-Bird88' }), again);
  const enter = (e, o) => (c.handle('requestCode', { email: e }), c.handle('signIn', { email: e, code: '123456', lock: true, ...o })); A.equal(enter('r@x.co').lock, undefined, 'only accounts with a passcode'); const d = enter('f@x.co', { passcode: 'red-Bird88' }); A.ok(c.handle('unlock', { lock: d.lock, passcode: 'red-Bird88' }).token);
  for (let i = 0; i < 5; i++) A.throws(() => c.handle('unlock', { lock: d.lock, passcode: 'nope' })); A.throws(() => c.handle('unlock', { lock: d.lock, passcode: 'red-Bird88' }), /Too many/);
  s.update('Sessions', s.tables.Sessions.find(x => x.id === 'lock-' + s.hash(d.lock)).id, { expires: '1' }); A.throws(() => c.handle('unlock', { lock: d.lock, passcode: 'red-Bird88' }), again);
});
test('the report counts bills, Sundays, releases and skipped weeks', () => {
  const { s, c, go, ask, get } = world(); s.day = '2027-01-05'; s.setSetting('billsFrom', '2027-01');
  [['gas', 2000, 'week', 'gasoline allowance, gas allowance'], ['house', 9000, 'month', 'housing'], ['mp', 40000, 'month', 'marketplace rental'], ['cin', 11000, 'sunday', 'robinson cinema'], ['sto', 2500, 'month', 'robinson storage']].forEach(b => s.insert('Bills', { id: b[0], name: b[0], amount: String(b[1]), per: b[2], words: b[3], active: 'yes' }));
  const line = (id, m = '2027-01') => go('f', 'money', { month: m }).bills.find(b => b.id === id);
  A.equal(IkthusCore.sundays('2027-01').length, 5); A.equal(line('cin').due, 55000); A.equal(line('cin', '2027-02').due, 44000); A.equal(line('gas').due, 10000); A.equal(line('house').due, 9000); A.equal(go('f', 'money', { month: '2026-12' }).bills, null);
  const pay = (d, a, o) => { const r = ask({ description: d, amount: a, activityDate: '2027-01-05', ...o }); go('a', 'decide', { id: r.id, approve: true }); return r.id; }, rel = id => { go('f', 'makeVouchers', { ids: [id] }); go('f', 'release', { ids: [id] }); };
  const both = pay('Robinsons Cinema & Storage Rental January 2027', 57500); A.deepEqual(go('f', 'load').requests[0].bills.map(b => [b.bill, b.amount]), [['sto', 2500], ['cin', 55000]]); A.equal(line('cin').open, 55000); A.equal(line('cin').left, 55000); rel(both); A.equal(line('cin').left, 0); A.equal(line('sto').paid, 2500);
  const cusa = pay('Marketplace CUSA', 7112); A.deepEqual(go('f', 'load').requests.find(r => r.id === cusa).bills, []); const old = pay('Robinsons Cinema & Storage Rental (June 2026-October 2026)', 243500); A.deepEqual(go('f', 'load').requests.find(r => r.id === old).bills, []);
  const g = pay('Gasoline Allowance', 4000); rel(g); A.equal(line('gas').left, 6000); const feb = pay('Housing for February', 9000); A.equal(line('house').open, 0); A.equal(line('house', '2027-02').open, 9000);
  go('f', 'setBills', { id: feb, month: '2027-01', parts: [{ bill: 'house', amount: 9000 }] }); A.equal(line('house').open, 9000); A.throws(() => go('f', 'setBills', { id: feb, month: '2027-01', parts: [{ bill: 'house', amount: 9001 }] }), /more than/);
  go('f', 'saveBillMonth', { id: 'cin', month: '2027-01', due: '44000', paid: '', note: 'one Sunday off' }); A.equal(line('cin').due, 44000); go('f', 'saveBillMonth', { id: 'mp', month: '2027-01', due: '', paid: '40,000' }); A.equal(line('mp').left, 0);
  const at = { side: 'Operation', area: 'Worship', unit: 'Worship Admin', name: 'Mall', payee: 'L', amount: 6000, per: 'sunday', account: 'Worship | Rental Expense', fund: 'General Fund', nextDate: '2027-01-10', lead: 7, active: true }; go('m', 'saveAutomatic', at);
  const auto = () => go('f', 'money', { month: '2027-01' }).bills.find(b => b.auto); A.equal(auto().due, 24000, 'starts Jan 10'); const v = s.list('Requests').find(r => r.auto); go('f', 'week', { id: v.id, add: true }); go('f', 'week', { id: v.id, skip: '2027-01-10' }); A.equal(auto().due, 18000); rel(v.id); A.equal(auto().left, 12000);
});
test('only finance and people given access see the report', () => {
  const { s, go, ask } = world(); ask(); for (const w of ['r', 'a', 'm']) A.throws(() => go(w, 'money', {}), /not allowed/); go('m', 'savePerson', { email: 'r@x.co', name: 'R', roles: ['reports'] });
  s.insert('People', { id: 'v', email: 'v@x.co', name: 'V', roles: 'reports' }); s.insert('Sessions', { id: s.hash('v@x.co'), email: 'v@x.co', expires: '9e15' });
  const d = go('v', 'money', {}); A.ok(d.report.ok); A.equal(d.editable, false); A.deepEqual(d.waiting.list, []); A.equal(d.waiting.count, 1); A.equal(go('v', 'load').requests.length, 0, 'the report role does not open requests'); A.throws(() => go('v', 'saveBill', { name: 'x', amount: 1 }), /not allowed/);
});
test('months are read from the words in a request', () => { const f = IkthusCore.monthIn; A.equal(f('Marketplace rental', '2027-01-05'), ''); A.equal(f('Rental for March', '2027-01-05'), '2027-03'); A.equal(f('Dec 27-Jan 2', '2027-01-05'), '2026-12'); A.equal(f('May 2026', '2027-01-05'), '2026-05'); });
test('questions and replies on a request reach the right people', () => {
  const { s, go, ask } = world(); s.insert('People', { id: 'q', email: 'q@x.co', name: 'q', roles: '' }); s.insert('Sessions', { id: s.hash('q@x.co'), email: 'q@x.co', expires: '9e15' });
  const id = ask().id, mail = () => s.mails.at(-1), see = w => go(w, 'load').requests.find(r => r.id === id);
  A.throws(() => go('q', 'message', { id, text: 'hi' }), /cannot write/); A.throws(() => go('m', 'message', { id, text: 'hi' }), /cannot write/); A.throws(() => go('a', 'message', { id, text: ' ' }), /Write/);
  go('a', 'message', { id, text: 'What is it for?' }); A.deepEqual(mail().to, ['r@x.co']); A.equal(mail().id, id); A.ok(mail().lines.includes('What is it for?')); A.equal(see('r').turn, 'requester'); A.equal(see('r').status, 'pending');
  go('r', 'message', { id, text: 'For Sunday' }); A.deepEqual(mail().to, ['a@x.co']); A.equal(see('a').turn, 'team'); A.equal(see('f').talk.length, 2); A.equal(see('r').talk[1].mine, true); A.equal(go('q', 'load').requests.length, 0);
  A.deepEqual(go('f', 'load').approvers, ['a@x.co']); A.deepEqual(go('r', 'load').approvers, []); A.throws(() => go('f', 'decide', { id, approve: true }), /not allowed/);
  s.tables.Messages.forEach(m => { m.at = '2020-01-01T00:00:00.000Z'; }); go('a', 'decide', { id, approve: true }); A.equal(see('a').turn, ''); go('f', 'message', { id, text: 'Which day?' }); A.equal(see('r').turn, 'requester');
  go('f', 'cancel', { id, note: 'x' }); A.throws(() => go('r', 'message', { id, text: 'hi' }), /closed/);
});
test('report access is given and removed by an admin, without touching other roles', () => {
  const { s, go } = world(), roles = e => s.tables.People.find(p => p.email === e).roles;
  A.throws(() => go('r', 'money', {}), /not allowed/); A.throws(() => go('f', 'reportAccess', { email: 'r@x.co', on: true }), /not allowed/);
  go('m', 'reportAccess', { email: 'r@x.co', on: true }); go('m', 'reportAccess', { email: 'r@x.co', on: true }); A.equal(roles('r@x.co'), 'reports'); A.equal(go('r', 'money', {}).editable, false); A.throws(() => go('r', 'saveBill', { name: 'x', amount: 1 }), /not allowed/);
  go('m', 'reportAccess', { email: 'a@x.co', on: true }); A.equal(roles('a@x.co'), 'approver,reports'); go('m', 'reportAccess', { email: 'a@x.co', on: false }); A.equal(roles('a@x.co'), 'approver');
  go('m', 'reportAccess', { email: 'r@x.co', on: false }); A.throws(() => go('r', 'money', {}), /not allowed/); A.throws(() => go('m', 'reportAccess', { email: 'new@x.co', on: true }), /name/); go('m', 'reportAccess', { email: 'new@x.co', name: 'New', on: true }); A.equal(roles('new@x.co'), 'reports');
});
test('old form receipts can be read for printing, but only the ones on that request', () => {
  const { s, go, ask } = world(), r = ask(), id = 'A'.repeat(30); s.update('Requests', r.id, { formReceipts: 'https://drive.google.com/open?id=' + id + ', https://evil.example/open?id=' + 'B'.repeat(30) });
  s.readFile = x => ({ id: x }); A.equal(go('f', 'file', { id: r.id, fileId: id }).id, id); A.throws(() => go('f', 'file', { id: r.id, fileId: 'B'.repeat(30) }), /not found/);
});
test('tithes are kept per Sunday and center, and reported in the month they were counted', () => {
  const { s, go } = world(), row = (sunday, center, amount, envelopes) => ({ sunday, center, amount, envelopes }), save = (on, ...rows) => go('f', 'saveTithes', { countedOn: on, countedBy: 'A', rows }); s.setSetting('tithesFrom', '2026-12-20');
  s.day = '2027-01-10'; let d = go('f', 'tithes'); A.deepEqual(d.missing.map(m => m.sunday), ['2026-12-20', '2026-12-27', '2027-01-03', '2027-01-10']);
  d = save('2027-01-10', row('2026-12-27', 'South', '20,000.50', '40'), row('2026-12-27', 'North', 9000, 12), row('2027-01-10', 'South', 1000, 3)); A.equal(d.list.length, 3); A.equal(s.income.length, 3); A.deepEqual(d.missing.map(m => m.centers.length), [2, 2, 1]);
  A.throws(() => save('2027-01-09', row('2027-01-10', 'North', 1, 1)), /before that Sunday/); A.throws(() => save('2027-01-11', row('2027-01-10', 'North', 1, 1)), /future/); A.throws(() => save('2027-01-10', row('2027-01-09', 'North', 1, 1)), /Sunday/); A.throws(() => save('2027-01-10', row('2027-01-03', 'North', 5, '')), /Jan 3, North: enter the number/); A.throws(() => save('2027-01-10', row('2027-01-03', 'North', '', 4)), /Jan 3, North: Enter an amount/); A.equal(s.income.length, 3);
  for (const w of ['r', 'a', 'm']) A.throws(() => go(w, 'saveTithes', { countedOn: '2027-01-10', rows: [row('2027-01-03', 'North', 1, 1)] }), /not allowed/);
  save('2027-01-10', row('2026-12-27', 'South', 21000, 41)); A.equal(s.income.length, 3); A.equal(s.income.find(x => x.sunday === '2026-12-27' && x.center === 'South').amount, 21000);
  const dec = go('f', 'money', { month: '2026-12' }).tithes, jan = go('f', 'money', { month: '2027-01' }).tithes; A.equal(dec.sundays.length, 2); A.equal(dec.sundays[1].counts.length, 2); A.equal(jan.late.length, 2); A.equal(jan.sundays[2].future, true); A.equal(go('f', 'money', { month: '2026-11' }).tithes, null);
  d = go('f', 'saveTithes', { countedOn: '2027-01-10', rows: [{ sunday: '2026-12-20', center: 'South', none: true }, { sunday: '2026-12-20', center: 'North', none: true }] }); A.equal(s.income.length, 3); A.equal(d.missing[0].sunday, '2027-01-03');
  s.reportFull = true; d = save('2027-01-10', row('2027-01-03', 'South', 5, 1)); A.equal(d.list.find(t => t.id === '2027-01-03|South').report, 'no'); s.reportFull = false; go('f', 'retryTithes'); A.equal(s.income.length, 4);
  d = go('f', 'removeTithes', { id: '2027-01-03|South' }); A.equal(s.income.length, 3); A.equal(d.missing[0].sunday, '2027-01-03'); A.equal(go('f', 'load').tithesDue, 2); A.equal(go('r', 'load').tithesDue, 0);
});
test('deleting takes a request out everywhere and closes the gap in the CV numbers', () => {
  const { s, go, ask, get } = world(), three = ['A', 'B', 'C'].map(d => { const id = ask({ description: d }).id; go('a', 'decide', { id, approve: true }); return id; }); three.forEach(id => go('f', 'makeVouchers', { ids: [id] })); go('f', 'release', { ids: three });
  A.deepEqual(s.report.map(x => [x.cv, x.description]), [['327', 'A'], ['328', 'B'], ['329', 'C']]);
  for (const w of ['r', 'a', 'm']) A.throws(() => go(w, 'remove', { id: three[1] }), /not allowed/);
  // released vouchers keep their numbers; the freed one goes to the first voucher that is not released, or to the next one made
  go('f', 'message', { id: three[1], text: 'hi' }); go('f', 'remove', { id: three[1] }); A.equal(get(three[1]), undefined); A.equal(get(three[2]).cvNo, '329'); A.deepEqual(s.report.map(x => [x.cv, x.description]), [['327', 'A'], ['329', 'C']]); A.equal(s.tables.Messages.length, 0); A.ok(s.tables.Log.some(l => l.action === 'Request deleted' && /CV 328/.test(l.note)));
  const more = ['D', 'E', 'F'].map(d => { const id = ask({ description: d }).id; go('a', 'decide', { id, approve: true }); return id; }); A.equal(go('m', 'settings').settings.nextCv, 328); go('f', 'makeVouchers', { ids: more }); A.deepEqual(more.map(id => get(id).cvNo), ['328', '330', '331']);
  go('f', 'remove', { id: more[0], back: true }); A.equal(get(more[0]).status, 'approved'); A.equal(get(more[0]).cvNo, ''); A.deepEqual([get(three[2]).cvNo, get(more[1]).cvNo, get(more[2]).cvNo], ['329', '328', '330']); A.equal(go('m', 'settings').settings.nextCv, 331);
  go('m', 'saveSettings', { nextCv: 331 }); go('f', 'remove', { id: more[1] }); A.equal(get(more[2]).cvNo, '328'); go('f', 'remove', { id: more[2] }); go('f', 'remove', { id: more[0] }); A.equal(go('m', 'settings').settings.nextCv, 328); go('f', 'remove', { id: three[0] }); go('f', 'remove', { id: three[2] }); A.equal(go('m', 'settings').settings.nextCv, 327); A.equal(s.report.length, 0); A.equal(ask().id, 'REQ-2026-0001');
  s.form = [{ source: 'x', sent: '2026-12-30', name: 'G', email: 'g@x.co', ministry: '', accountType: '', description: 'form', type: 'Cash Advance', center: 'N/A', amount: '5', activityDate: '', receipts: '' }]; s.setSetting('formSince', '2026-12-01');
  const c = global.IkthusCore.create(s); c.fromForm(); const f = s.tables.Requests.find(r => r.source === 'x'); go('f', 'remove', { id: f.id }); A.equal(c.fromForm(), 0);
});
test('tithes can be counted by bills and coins, and the release date decides the report month', () => {
  const { s, go, ask } = world(); s.day = '2027-01-10'; s.setSetting('tithesFrom', '2027-01-03'); const save = row => go('f', 'saveTithes', { countedOn: '2027-01-10', rows: [{ sunday: '2027-01-03', center: 'South', envelopes: 4, ...row }] }).list[0];
  let t = save({ amount: 'ignored', cash: { 1000: '3', 500: '', 100: 2, 0.25: 3, 0.1: 1, 0.05: 1 } }); A.equal(t.amount, 3200.9); A.deepEqual(t.cash, { 1000: 3, 100: 2, 0.25: 3, 0.1: 1, 0.05: 1 }); A.equal(s.income[0].cash[1000], 3); A.throws(() => save({ cash: { 1000: '1.5' } }), /whole number/); A.throws(() => save({ cash: {} , amount: '' }), /Enter an amount/);
  t = save({ amount: 50, cash: { 1000: '' } }); A.equal(t.amount, 50); A.equal(t.cash, null);
  const id = ask({ description: 'Late' }).id; go('a', 'decide', { id, approve: true }); go('f', 'makeVouchers', { ids: [id] }); A.throws(() => go('f', 'release', { ids: [id], date: '2027-01-11' }), /future/); go('f', 'release', { ids: [id], date: '2026-12-30' }); A.equal(s.report[0].date, '2026-12-30');
});
test('other money in goes to the chosen fund, and can be corrected and removed', () => {
  const { s, go } = world(); const e = { account: 'Donations with Restrictions', fund: 'Missions', way: 'Online', description: 'Gift for missions', amount: '5,000', date: '2026-12-31' }, save = (o, w = 'f') => go(w, 'saveIncome', { ...e, ...o });
  for (const w of ['r', 'a', 'm']) A.throws(() => save({}, w), /not allowed/); A.throws(() => save({ account: 'Transfers' }), /kind/); A.throws(() => save({ fund: 'x' }), /fund/); A.throws(() => save({ date: '2027-01-01' }), /future/); A.throws(() => save({ date: '2026-08-01' }), /far back/); A.throws(() => save({ amount: 0 }), /greater/); A.throws(() => save({ description: ' ' }), /Describe/);
  let x = save().income[0]; A.deepEqual(s.other, [{ date: '2026-12-31', account: 'Donations with Restrictions', fund: 'Missions', amount: 5000, description: 'Gift for missions (Online)' }]);
  save({ description: 'Online tithes', account: 'Tithes and Offering', fund: 'General Fund' }); A.equal(s.other[1].description, 'Online tithes');
  save({ id: x.id, amount: 6000 }); A.equal(s.other.length, 2); A.ok(s.other.some(y => y.amount === 6000)); go('f', 'removeIncome', { id: x.id }); A.equal(s.other.length, 1);
  s.reportFull = true; x = save({ description: 'Late' }).income.find(y => y.description === 'Late'); A.equal(x.report, 'no'); s.reportFull = false; A.ok(go('f', 'retryTithes').income.every(y => y.report === 'yes')); A.equal(s.other.length, 2);
});
