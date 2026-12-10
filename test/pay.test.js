const test = require('node:test'); const assert = require('assert'); const Share = require('../share.js');
test('payListOn: 그날 일한 사람 한 번씩, 사장님 빼고, 두 현장이면 현장 둘', () => {
  const people = { 안병군: { pay: '25', bank: '국민은행', account: '123-45-678' }, 윤인재: { pay: '20' } };
  const sites = [
    { id: 'a', name: '송도 자이', days: [{ date: '2026-12-10', staff: ['안병군', '김정헌'] }] },
    { id: 'b', name: '부평 래미안', days: [{ date: '2026-12-10', staff: ['안병군', '윤인재'] }, { date: '2026-12-11', staff: ['신동민'] }] }
  ];
  const r = Share.payListOn(sites, people, '2026-12-10');
  assert.deepStrictEqual(r.map(x => x.name), ['안병군', '윤인재']);
  assert.strictEqual(r[0].pay, 25); assert.strictEqual(r[0].sites.length, 2); assert.strictEqual(r[0].bank, '국민은행');
});
test('tossSendHref / payCopyText', () => {
  assert.strictEqual(Share.tossSendHref('국민은행', '123-45-678', 250000), 'supertoss://send?amount=250000&bank=' + encodeURIComponent('국민은행') + '&accountNo=12345678&origin=qr');
  assert.strictEqual(Share.tossSendHref('국민은행', '', 1), '');
  assert.strictEqual(Share.payCopyText({ name: '안병군', pay: 25, bank: '국민은행', account: '123-45-678' }), '국민은행 123-45-678 안병군 250,000원');
});
test('normalizePaySent: 90일 지난 건 버림', () => {
  assert.deepStrictEqual(Share.normalizePaySent({ '2026-12-10': { 안병군: 1 }, '2026-08-01': { a: 1 }, x: 1 }, '2026-12-10'), { '2026-12-10': { 안병군: 1 } });
});
