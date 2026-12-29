// 폰 위젯 응답 조각(n8n/widget_schedule/cal_label.js)이 앱 달력(share.js calLabel)과 같은 글을 내는지
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const S = require('../share.js');
const withCalTag = new Function(fs.readFileSync(path.join(__dirname, '../n8n/widget_schedule/cal_label.js'), 'utf8') + '\nreturn withCalTag;')();
test('위젯 글 = 앱 달력 글', () => {
  const c = [{ id: 'c1', calTag: '(찬솔)' }, { id: 'c2' }];
  const mk = (name, address, calRegion) => ({ clientId: 'c1', name, address, calRegion });
  const ss = [mk('a', '', '김포'), mk('a', '', '김포(찬솔)'), mk('x', '경기도 김포시 김포한강1로 240'), mk('인천 부평구 삼산동 래미안'), mk('청라 호반 베르디움'), mk('룩스디자인'), mk('')];
  withCalTag(ss, c).forEach((o, i) => assert.strictEqual(o.calRegion || '', S.calLabel(ss[i], c[0]), JSON.stringify(ss[i])));
  assert.strictEqual(ss[0].calRegion, '김포', '원본은 안 바꾼다');
  const other = { clientId: 'c2', name: '송도동 더샵' };
  assert.strictEqual(withCalTag([other], c)[0], other, '이름을 안 적은 거래처는 그대로');
});
