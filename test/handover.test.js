// 🤝 현장 넘기기 (share.js · store.js) — 이름·번호는 지어낸 것
const assert = require('assert');
const mem = {};
global.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
global.window = { addEventListener() {}, crypto: require('crypto').webcrypto };
const Share = global.Share = require('../share.js');
const Store = require('../store.js');
Store.load();

const c = Store.addClient('가나디자인');
Store.updateClient(c.id, { contacts: [{ name: '이다라', phone: '010-0000-0002' }] });
const s0 = Store.addSite(c.id);
const DAY = Share.addDays(Share.todayIso(), 1), DAY2 = Share.addDays(DAY, 1);
Store.updateSite(s0.id, { name: '하늘마을 101동 305호', memo: '현관문\n방문틀 5개', films: [{ place: '문틀', code: 'ps000', qty: '10m 이상' }], filmStage: 1,
  date: DAY, days: [{ date: DAY, staff: ['박기사'] }, { date: DAY2, staff: [] }], half: { [DAY]: '오전' }, askSched: { date: DAY } });
const settings = { people: { 박기사: { phone: '010-0000-0003' } } };
const site = () => Store.getSite(s0.id);
assert.strictEqual(Share.workerNotices([site()], settings, Share.todayIso()).length, 1, '넘기기 전에는 안내 문자가 나간다');
assert.ok(Share.autoTasks([site()], Share.todayIso()).length > 0);

assert.strictEqual(Store.handOverSite(s0.id, '  '), null, '이름이 없으면 안 넘긴다');
Store.handOverSite(s0.id, ' 최시공 ');
assert.strictEqual(Share.handoverOf(site()).to, '최시공');
assert.strictEqual(Share.workerNotices([site()], settings, Share.todayIso()).length, 0, '안내 문자 없음');
assert.deepStrictEqual(Share.autoTasks([site()], Share.todayIso()), [], '할 일 없음');
assert.deepStrictEqual(Share.dateCounts([site()]), {}, '달력에서 빠짐');
assert.strictEqual(Share.askQuestion(site(), settings), '', '업체에 안 묻는다');
assert.strictEqual(site().askSched, null);
assert.strictEqual(site().films[0].code, 'ps000', '정보는 남는다');
assert.strictEqual(Store.handOverSite(s0.id, '다른사람'), null, '두 번 넘기지 않는다');

const text = Share.handoverText(site(), Store.getClient(c.id), { settings });
['하늘마을 101동 305호', '가나디자인', '이다라 010-0000-0002', '방문틀 5개', '문틀 ps000 (10m 이상)', Share.shortDate(DAY) + ', ' + Share.shortDate(DAY2), '아직 모르는 것'].forEach((t) => assert.ok(text.includes(t), t));
assert.ok(!text.includes('박기사'), '우리 팀원 이름은 안 나간다');

// AS 는 넘긴 뒤에도 접수되고 달력에 나온다
Store.addService(s0.id, { kind: 'AS', request: '들뜸', date: DAY2 });
assert.strictEqual(Share.dateCounts([site()])[DAY2], 1);

// 앱을 다시 열어도 남고, 취소하면 원래대로
Store.load();
Store.undoHandOver(s0.id);
assert.strictEqual(Share.handoverOf(site()), null);
assert.strictEqual(site().date, DAY);
assert.deepStrictEqual(site().days, [{ date: DAY, staff: ['박기사'] }, { date: DAY2, staff: [] }]);
assert.deepStrictEqual(site().half, { [DAY]: '오전' });
assert.strictEqual(site().askStop, '');

// 목록 자리: 넘긴 현장은 원래 시공일 자리에
const L = [{ id: 'old', date: '2026-01-01' }, { id: 'h', date: '', handover: { to: '최시공', at: '2026-02-01', date: '2026-03-01' } }, { id: 'new', date: '2026-05-01' }];
assert.deepStrictEqual(Share.sortSites(L).map((x) => x.id), ['new', 'h', 'old']);
console.log('handover ok');
process.exit(0);
