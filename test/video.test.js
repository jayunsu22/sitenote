// 🎬 현장 영상 (video.js · store.js)
const assert = require('assert');
const mem = {};
global.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
global.window = { addEventListener() {}, crypto: require('crypto').webcrypto };
const Share = global.Share = require('../share.js');
const Store = require('../store.js');
const Video = require('../video.js');
Store.load();
const ids = (v) => Video.shots(v).map((g) => g.list.map((x) => x.id));

// 순서대로 1 소개 · 2 현장 · 3 전후. 아무것도 안 적어도 핵심구역 2곳이 나온다
assert.deepStrictEqual(ids(null), [['intro'], ['film'], ['p1:before', 'p1:work', 'p1:after', 'p2:before', 'p2:work', 'p2:after', 'all:before', 'all:after']]);
// 도배·바닥을 고르면 보양·커버링이 2단계 찍을 것과 주의사항에 들어간다. 전에 체크한 것은 그대로 센다
const v = { finishes: ['도배', '바닥'], care: '몰딩 찍힘\n', done: { 'all:before': 1, 'gone:before': 1 } };
assert.deepStrictEqual(ids(v)[1], ['film', 'finished', 'cover', 'floor', 'uncover']);
const sum = Video.summary(v);
assert.deepStrictEqual([sum.beforeLeft, sum.beforeStep, sum.steps[2].done, sum.steps[1].next], [6, 2, 1, '필름 넘버 (롤 라벨)']);
assert.strictEqual(Video.summary({ done: { film: 1 } }).beforeStep, 3);
assert.strictEqual(Video.careLines(v).length, 4);
assert.strictEqual(Video.progress(v).done, 1, '없는 컷의 체크는 세지 않는다');

const c = Store.addClient('가나디자인'), s = Store.addSite(c.id);
assert.ok(Store.isBlankSite(s));
Store.updateSite(s.id, { name: '하늘마을 101동 305호', calRegion: '김포(가나)', films: [{ place: '선반', code: 'ps000' }], video: Video.normalize(v) });
const t = Video.script(Store.getSite(s.id), '소개');
assert.ok(t.indexOf('1. ') < t.indexOf('2. ') && t.indexOf('2. ') < t.indexOf('3. ') && t.indexOf('3. ') < t.indexOf('전체 전후'));
assert.ok(t.includes('선반: ps000') && t.includes('지역: 김포'));
assert.ok(!t.includes('305호') && !t.includes('가나'), '대본에 현장명·동호수·업체는 안 나간다');
// 다시 열어도 남고, 빈 현장으로 지워지지 않는다. 소개 글은 백업에 실린다
Store.setSettings({ videoIntro: '우리 소개' });
assert.strictEqual(Store.state.syncQueue.filter((o) => o.type === 'settings').pop().data.videoIntro, '우리 소개');
Store.load();
assert.deepStrictEqual(Store.getSite(s.id).video.finishes, ['도배', '바닥']);
assert.strictEqual(Store.isBlankSite(Object.assign({}, Store.addSite(c.id), { video: {} })), false);
assert.strictEqual(Video.collect(Store.state.sites, -1).length, 1);
assert.strictEqual(Video.linkOf('javascript:alert(1)'), '');
// 유튜브 주소, 내려받는 파일 이름
assert.ok(Video.isYoutube('https://youtu.be/abc') && Video.isYoutube('https://m.youtube.com/watch?v=a') && !Video.isYoutube('https://youtube.com.evil.kr/a'));
assert.strictEqual(Video.pickUrl('영상 https://youtu.be/abc 입니다'), 'https://youtu.be/abc');
const fn = (p) => Video.fileName(p, 0, '2026-12-31', [{ id: 'p1' }, { id: 'px' }]);
assert.strictEqual(fn({ mine: true, 구역: 'px 후' }), 'video_261231_spot2_2after_01.jpg');
assert.strictEqual(fn({ mine: true, 구역: 'all 전' }), 'video_261231_all_1before_01.jpg');
assert.strictEqual(fn({ mine: true, 구역: '끝난 뒤' }), 'video_261231_after_01.jpg');
assert.strictEqual(fn({ 구역: '거실' }), 'video_261231_site_01.jpg');
console.log('video ok');
