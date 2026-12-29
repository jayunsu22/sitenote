// 거래처 찾기 묶음 (share.js clientGroups, 2026-12-30) — 이름은 지어낸 것
const test = require('node:test');
const assert = require('node:assert');
const S = require('../share.js');
const T = '2026-12-30', ms = (d) => new Date(d + 'T12:00:00').getTime();
const cid = (d, n) => 'c_' + ms(d).toString(36) + n;
const names = (rows) => rows.map((r) => r.client.name);

test('최근 6곳 · 나머지 가나다순 · 두 달 지난 곳', () => {
  const cs = [], ss = [];
  const add = (name, made, site) => { const c = { id: cid(made, cs.length), name }; cs.push(c); if (site) ss.push(Object.assign({ clientId: c.id }, site)); };
  ['28', '27', '26', '25', '24', '23'].forEach((d) => add('최근' + d, '2026-09-01', { createdAt: ms('2026-10-01'), date: '2026-12-' + d }));
  add('하늘', '2026-09-01', { createdAt: ms('2026-12-01'), date: '' });
  add('가람', '2026-09-01', { createdAt: ms('2026-11-01'), date: '2026-11-02' });
  add('ABC디자인', '2026-09-01', { createdAt: ms('2026-10-30') });
  add('옛날', '2026-09-01', { createdAt: ms('2026-10-01'), days: [{ date: '2026-10-29' }] });
  add('앞으로', '2026-09-01', { createdAt: ms('2026-10-01'), date: '2027-02-01' });
  add('새거래처', '2026-12-29');
  add('빈거래처', '2026-10-01');
  add(S.PRIVATE_NAME, '2026-09-01');
  const g = S.clientGroups(cs, ss, T);
  assert.deepStrictEqual(names(g.recent), ['최근28', '최근27', '최근26', '최근25', '최근24', '최근23']);
  assert.deepStrictEqual(names(g.rest), ['ABC디자인', '가람', S.PRIVATE_NAME, '새거래처', '앞으로', '하늘']);
  assert.deepStrictEqual(names(g.old), ['빈거래처', '옛날']);
  assert.strictEqual(g.recent.length + g.rest.length + g.old.length, cs.length);
});
