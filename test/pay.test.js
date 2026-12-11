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
test('noticeScopes: 전체 + 일차별, 사장님 빼고 한 번씩', () => {
  const s = { id: 'a', name: '소사sk뷰', days: [{ date: '2026-12-10', staff: ['윤인재', '김정헌'] }, { date: '2026-12-11', staff: ['윤인재', '안병군'] }, { date: '2026-12-12', staff: [] }] };
  const r = Share.noticeScopes(s);
  assert.deepStrictEqual(r.map(x => [x.key, x.names]), [['all', ['윤인재', '안병군']], [0, ['윤인재']], [1, ['윤인재', '안병군']]]);
  assert.strictEqual(r[0].label, '전체 3일');
  assert.strictEqual(Share.noticeText(s, ' 주차 B2 '), '[소사sk뷰 공지]\n주차 B2');
  assert.strictEqual(Share.smsGroupHref(['010-1', '010-2'], 'a b', false), 'sms:0101,0102?body=a%20b');
  assert.strictEqual(Share.smsGroupHref(['010-1'], '', true), 'sms:/open?addresses=0101');
});
