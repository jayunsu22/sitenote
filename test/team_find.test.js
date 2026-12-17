// 🔍 팀원 이름 찾기 (share.js nameMatch, 2026-12-17)
const test = require('node:test');
const assert = require('node:assert');
const S = require('../share.js');

test('초성으로 찾기', () => {
  assert.deepStrictEqual(S.nameMatch('고정욱', 'ㄱㅈ'), [0, 2]);
  assert.deepStrictEqual(S.nameMatch('서영호', 'ㅇㅎ'), [1, 2]);
  assert.strictEqual(S.nameMatch('서영호', 'ㄱ'), null);
});
test('글자·섞어서·빈칸', () => {
  assert.deepStrictEqual(S.nameMatch('고정욱', '정욱'), [1, 2]);
  assert.deepStrictEqual(S.nameMatch('고정욱', '고ㅈ'), [0, 2]);
  assert.deepStrictEqual(S.nameMatch('고정욱', 'ㄱ ㅈ'), [0, 2]);
  assert.strictEqual(S.nameMatch('고정욱', ''), null);
});
test('초성 뽑기', () => {
  assert.strictEqual(S.choOf('신'), 'ㅅ');
  assert.strictEqual(S.choOf('A'), 'A');
});
