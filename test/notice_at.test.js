// ⏰ 공지 예약 시각 (share.js, 12/11) — 기기 시각 기준
process.env.TZ = 'Asia/Seoul';
const assert = require('assert');
const Share = require('../share.js');
const t = (s) => new Date(s).getTime();
let now = t('2026-12-11T14:03:00');
let c = Share.noticeAtChoices(now);
assert.deepStrictEqual(c.map((x) => x.label), ['1시간 뒤', '오늘 저녁 6시', '내일 아침 7시', '내일 아침 8시']);
assert.strictEqual(c[0].at, t('2026-12-11T15:10:00'), '10분 단위로 올림');
assert.strictEqual(c[2].at, t('2026-12-12T07:00:00'));
now = t('2026-12-11T19:00:00');
assert.deepStrictEqual(Share.noticeAtChoices(now).map((x) => x.label), ['1시간 뒤', '내일 아침 7시', '내일 아침 8시'], '저녁 지나면 오늘 6시 없음');
assert.strictEqual(Share.noticeAtLabel(t('2026-12-12T07:00:00'), now), '내일 7:00');
assert.strictEqual(Share.noticeAtLabel(t('2026-12-11T20:05:00'), now), '오늘 20:05');
assert.strictEqual(Share.noticeAtLabel(t('2026-12-14T08:30:00'), now), '12/14(월) 8:30');
assert.strictEqual(Share.localInputValue(t('2026-12-12T07:05:00')), '2026-12-12T07:05');
console.log('notice_at ok');
