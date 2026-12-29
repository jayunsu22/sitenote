// 실행: node test/share.test.js
const assert = require('assert');
const Share = require('../share.js');

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  ✓', name); }
  catch (e) { fail++; console.log('  ✗', name, '\n    ', e.message); }
}

const blank = () => ({
  id: 's1', clientId: 'c1', color: 0, createdAt: 1, updatedAt: 1,
  name: '', unit: '', size: '', address: '', date: '', pwLobby: '', pwUnit: '', gate: '',
  carReg: { v: '미확인', memo: '' }, parking: '', cargoEv: { v: '미확인', memo: '' },
  calRegion: '', toilet: '', films: [], quoteUrl: '', photoUrl: '', memo: ''
});
const full = () => Object.assign(blank(), {
  name: '인천 청학동 시대아파트', unit: '104동 910호', size: '13평',
  address: '인천광역시 부평구 마장로 164', date: '2026-08-18',
  pwLobby: '0000*', pwUnit: '1234*', gate: '정문 방문자 게이트',
  carReg: { v: '필요', memo: '관리실에 번호 알려줌' }, parking: '지상 방문자석',
  cargoEv: { v: '사용', memo: '' }, toilet: '지하1층 관리실 옆',
  note: '앞집이 예민함. 조심조심 들어올 것',
  films: [{ place: '현관문 뒷면', code: 'PS035' }, { place: '세탁실문 뒷면', code: '중백색' }],
  quoteUrl: 'https://songil.netlify.app/q/ab12cd34',
  photoUrl: 'https://songil.netlify.app/g/recABC',
  memo: '입니자 사진은 조대리가 찍어줌'
});

console.log('FIELDS');
test('발주처 담당자: 질문 대상 아님, 이름·번호 없는 줄은 빈 칸, 체크하면 공유 문구에 한 사람씩', () => {
  assert.ok(!Share.DEFAULT_QUESTIONS.owners);
  assert.strictEqual(Share.isEmpty(Object.assign(blank(), { owners: [] }), 'owners'), true);
  assert.strictEqual(Share.isEmpty(Object.assign(blank(), { owners: [{ name: ' ', role: '소장', phone: '' }] }), 'owners'), true);
  const s = Object.assign(full(), { owners: [
    { name: '김과장', role: '현장소장', phone: '010-1234-5678' },
    { name: '박대리', role: '', phone: '010-9876-5432' },
    { name: '', role: '', phone: '' }
  ] });
  assert.strictEqual(Share.isEmpty(s, 'owners'), false);
  const out = Share.buildShare(s, ['owners', 'pwLobby']).split('\n\n');
  assert.deepStrictEqual(out[1], '🏢 발주처 담당자:\n김과장(현장소장) 010-1234-5678\n박대리 010-9876-5432');
  assert.strictEqual(out[2].indexOf('공동현관비번'), 0, '발주처는 비번보다 위');
  assert.strictEqual(Share.buildShare(s, ['pwLobby']).indexOf('발주처'), -1, '체크 안 하면 안 나간다');
});

test('18개 항목, 순서 고정 (동/호수·평형·주소는 칸이 없다, 발주처 담당자는 현장명 바로 아래)', () => {
  assert.deepStrictEqual(Share.FIELDS.map(f => f.key),
    ['name','owners','calRegion','date','pwLobby','pwUnit','barrier','gate','carReg','parking','cargoEv','startTime','toilet','note','films','quoteUrl','photoUrl','memo']);
});
test('입구차단기: 세대 비번과 출입구 사이, 기본값 경비호출, 업자 질문·공유 문구에 나온다', () => {
  assert.strictEqual(Share.DEFAULT_BARRIER, '경비호출');
  assert.ok(Share.DEFAULT_QUESTIONS.barrier);
  const s = Object.assign(full(), { barrier: '비번 1234#' });
  const out = Share.buildShare(s, ['pwUnit', 'barrier', 'gate']).split('\n\n');
  assert.deepStrictEqual(out.slice(1), ['세대비번: 1234*', '입구차단기: 비번 1234#', '출입: 정문 방문자 게이트']);
  const q = Share.buildQuestion(Object.assign(full(), { barrier: '' }), ['barrier'], Share.DEFAULT_QUESTIONS);
  assert.ok(q.indexOf(Share.DEFAULT_QUESTIONS.barrier) !== -1);
});
test('작업 시작시간: 질문 대상이 아니고, 공유 문구에서는 화장실 바로 위', () => {
  assert.ok(!Share.DEFAULT_QUESTIONS.startTime);
  assert.strictEqual(Share.DEFAULT_START_TIME, '오전 8시 시작합니다');
  const s = Object.assign(full(), { startTime: '오전 8시 시작합니다' });
  const out = Share.buildShare(s, ['cargoEv', 'startTime', 'toilet']).split('\n\n');
  assert.deepStrictEqual(out.slice(1), ['화물EV 사용', '🕗 오전 8시 시작합니다', '화장실: 지하1층 관리실 옆']);
  assert.strictEqual(Share.buildShare(s, ['toilet']).indexOf('🕗'), -1, '체크 안 하면 안 나간다');
  assert.strictEqual(Share.isEmpty(Object.assign(blank(), { startTime: '  ' }), 'startTime'), true, '지우면 빈 칸');
});
test('DEFAULT_QUESTIONS에 name/calRegion/note/quoteUrl/photoUrl/memo 없음, 나머지 10개 (입구차단기 포함)', () => {
  const k = Object.keys(Share.DEFAULT_QUESTIONS);
  assert.strictEqual(k.length, 10);
  assert.ok(!k.includes('name') && !k.includes('memo') && !k.includes('quoteUrl')
    && !k.includes('photoUrl') && !k.includes('note') && !k.includes('calRegion'));
  assert.strictEqual(Share.DEFAULT_QUESTIONS.cargoEv, '짐 옮길 때 화물 엘리베이터 사용해야 하나요?');
});

console.log('isEmpty');
test('텍스트 공백은 빈값', () => { const s = blank(); s.parking = '   '; assert.strictEqual(Share.isEmpty(s, 'parking'), true); });
test('텍스트 값 있으면 채움', () => { assert.strictEqual(Share.isEmpty(full(), 'parking'), false); });
test('선택형 미확인은 빈값', () => { assert.strictEqual(Share.isEmpty(blank(), 'carReg'), true); });
test('선택형 불필요는 채움', () => { const s = blank(); s.carReg.v = '불필요'; assert.strictEqual(Share.isEmpty(s, 'carReg'), false); });
test('films 줄 없음 = 빈값', () => { assert.strictEqual(Share.isEmpty(blank(), 'films'), true); });
test('films 코드 전부 빈 줄 = 빈값', () => { const s = blank(); s.films = [{ place: '현관문', code: '' }]; assert.strictEqual(Share.isEmpty(s, 'films'), true); });
test('films 코드 하나라도 있으면 채움', () => { assert.strictEqual(Share.isEmpty(full(), 'films'), false); });
test('undefined 필드도 빈값', () => { const s = blank(); delete s.toilet; assert.strictEqual(Share.isEmpty(s, 'toilet'), true); });

console.log('titleLine');
// 칸은 뺐지만 예전에 저장한 unit/size 는 제목에 그대로 붙어야 한다
test('현장명+동호수+평형 (예전 데이터)', () => { assert.strictEqual(Share.titleLine(full()), '인천 청학동 시대아파트 104동 910호 13평'); });
test('빈 것 생략', () => { const s = full(); s.size = ''; assert.strictEqual(Share.titleLine(s), '인천 청학동 시대아파트 104동 910호'); });
test('전부 빈 경우 (이름없음)', () => { assert.strictEqual(Share.titleLine(blank()), '(이름없음)'); });
test('현장명에 동호수가 이미 있으면 예전 unit 값을 다시 붙이지 않음', () => {
  const s = full(); s.name = '인천 당하동 그랜드비스타 2동 501호'; s.unit = '2동 501호'; s.size = '';
  assert.strictEqual(Share.titleLine(s), '인천 당하동 그랜드비스타 2동 501호');
});
test('현장명에 평형이 이미 있으면 size 도 안 붙임 (공백 차이 무시)', () => {
  const s = full(); s.name = '시대아파트 104동910호 13평'; s.unit = '104동 910호'; s.size = '13평';
  assert.strictEqual(Share.titleLine(s), '시대아파트 104동910호 13평');
});

console.log('filmOrderText');
test('필름 번호만 한 줄에 하나씩', () => {
  assert.strictEqual(Share.filmOrderText(full()), 'PS035\n중백색');
});
test('빈 줄·공백은 빼고, 같은 번호는 한 번만', () => {
  const s = blank();
  s.films = [{ place: '현관', code: ' px454-2 ' }, { place: '문틀', code: 'ps101' }, { place: '', code: '' },
             { place: '샤시틀', code: 'ps101' }, null];
  assert.strictEqual(Share.filmOrderText(s), 'px454-2\nps101');
});
test('필름 없으면 빈 문자열', () => { assert.strictEqual(Share.filmOrderText(blank()), ''); });
test('필요량 (2026-11-01): 번호 뒤에, 같은 번호 줄의 필요량은 + 로 합침', () => {
  const s = { films: [{ place: '기본필름', code: 'pwt1200', qty: '1롤' }, { place: '2m정도', code: 'pwe1501-2', qty: '5m 이상' }, { place: '방', code: 'PWT1200', qty: '10m 이상' }, { place: '몰딩', code: 'ps035', qty: '' }] };
  assert.strictEqual(Share.filmOrderText(s), 'pwt1200 1롤 + 10m 이상\npwe1501-2 5m 이상\nps035');
  assert.deepStrictEqual(Share.FILM_QTYS.slice(-2), ['4롤', '5롤']);
});
test('filmOrderAsk (2026-11-01): 필요량을 다 고르면 텔레그램 주문 본문, 필름명에 든 주문처 담당자 먼저·번호 있는 담당자 전부', () => {
  const settings = { filmVendors: [
    { id: 'a', name: '에이엔디', people: [{ name: '주문담당', phone: '010-1234-5678' }, { name: '번호없음', phone: '' }] },
    { id: 'b', name: '한솔', people: [{ name: '김과장', phone: '010 4321 0000' }, { name: '이대리', phone: '01011112222' }, { name: '박부장', phone: '01033334444' }] }] };
  const s = { id: 's1', name: '미래타운 101동 1203호', films: [{ place: '현관', code: '한솔 ps035', qty: '' }, { place: '', code: '' }] };
  assert.strictEqual(Share.filmOrderAsk(s, settings), null);                       // 아직 필요량 없음
  s.films[0].qty = '1롤';
  const b = Share.filmOrderAsk(s, settings);
  assert.deepStrictEqual(b, { siteId: 's1', name: '미래타운 101동 1203호', text: '필름주문이요.. 내일 오전에 갈께요.\n한솔 ps035 1롤', items: '한솔 ps035 1롤',
    people: [{ label: '한솔·김과장', phone: '01043210000' }, { label: '한솔·이대리', phone: '01011112222' }, { label: '한솔·박부장', phone: '01033334444' }, { label: '에이엔디·주문담당', phone: '01012345678' }] });
  assert.strictEqual(Share.filmOrderAsk(Object.assign({}, s, { filmOrderAsk: b.text }), settings), null);   // 같은 내용은 한 번
  // 퀵서비스용 현장주소를 켰을 때만 [현장명] (사장님 11/1)
  assert.strictEqual(Share.filmOrderAsk(s, Object.assign({ smsSiteName: true }, settings)).text,
    '필름주문이요.. 내일 오전에 갈께요.\n[미래타운 101동 1203호]\n한솔 ps035 1롤');
  assert.strictEqual(Share.filmOrderAsk(Object.assign({}, s, { filmStage: 2 }), settings), null);          // 이미 주문
  assert.strictEqual(Share.filmOrderAsk(Object.assign({}, s, { films: [{ code: 'ps035', qty: '5m 이상' }] }), settings).people[0].label, '에이엔디·주문담당');
});
test('filmOrderLines (2026-11-01): 주문 기록을 필름 번호마다 나눠서', () => {
  const s = { filmOrders: [{ at: '2026-11-01', to: '멋진필름·주문담당', items: 'ps170 10m 이상 · px450 30m 이상' },
    { at: '2026-11-02', to: '에이엔디·주문담당', items: 'PS170 1롤 + 5m 이상' }] };
  assert.deepStrictEqual(Share.filmOrderLines(s, 'ps170'), ['11/1 멋진필름·주문담당 ps170 10m 이상 주문', '11/2 에이엔디·주문담당 PS170 1롤 + 5m 이상 주문']);
  assert.deepStrictEqual(Share.filmOrderLines(s, 'px450'), ['11/1 멋진필름·주문담당 px450 30m 이상 주문']);
  assert.deepStrictEqual(Share.filmOrderLines(s, 'ps17'), []);   // 다른 번호의 앞부분은 아님
  assert.deepStrictEqual(Share.filmOrderLines(s, ''), []);
});
test('주문용이라 같은 필름은 한 번만 — 대소문자·띄어쓰기 차이도 같은 필름으로 본다 (처음 적은 모양으로)', () => {
  const s = blank();
  s.films = [{ place: '방3,화2 문짝', code: '보닥 spw25' }, { place: '방3,화2 문틀', code: '예림 hp602' },
             { place: '현관문', code: '예림  HP602' }, { place: '안방드레스룸', code: ' 예림 hp602' }, { place: '창틀 7개', code: '예림 Hp602' }];
  assert.strictEqual(Share.filmOrderText(s), '보닥 spw25\n예림 hp602');
});
test('newFilmRow: 시공위치는 빈칸, 필름명은 바로 위 줄 것 (위 줄이 비었으면 그 위에서 마지막으로 적은 것)', () => {
  assert.deepStrictEqual(Share.newFilmRow([{ place: '현관문', code: '예림 hp602', ready: true }]), { place: '', code: '예림 hp602', ready: false });
  assert.deepStrictEqual(Share.newFilmRow([{ place: 'a', code: 'ps010' }, { place: 'b', code: '' }]), { place: '', code: 'ps010', ready: false });
  assert.deepStrictEqual(Share.newFilmRow([]), { place: '', code: '', ready: false });
  assert.deepStrictEqual(Share.newFilmRow(null), { place: '', code: '', ready: false });
});
test('☑ 된 줄이 있으면 그 줄들만, 없으면 전부', () => {
  const s = blank();
  s.films = [{ place: 'a', code: 'hp604', ready: false }, { place: 'b', code: 'px449', ready: true }, { place: 'c', code: 'px454-2', ready: true }, { place: 'd', code: 'px454-2', ready: false }];
  assert.strictEqual(Share.filmOrderText(s), 'px449\npx454-2');
  s.films.forEach(r => { r.ready = false; });
  assert.strictEqual(Share.filmOrderText(s), 'hp604\npx449\npx454-2');
});

console.log('filmOrderMessage');
test('문자 본문: 첫 줄은 [현장명], 그 아래 필름명', () => {
  assert.strictEqual(Share.filmOrderMessage(full()), '[' + Share.titleLine(full()) + ']\nPS035\n중백색');
});
test('필름이 없으면 본문도 없다 (문자 버튼 비활성)', () => {
  assert.strictEqual(Share.filmOrderMessage(blank()), '');
});
test('현장명이 없으면 필름명만', () => {
  const s = blank(); s.films = [{ place: '현관', code: 'ps101' }];
  assert.strictEqual(Share.filmOrderMessage(s), 'ps101');
});
test('☑ 된 줄만 문자 본문에 들어간다', () => {
  const s = blank(); s.name = '행복아파트 101동 202호';
  s.films = [{ place: 'a', code: 'hp604', ready: false }, { place: 'b', code: 'px449', ready: true }];
  assert.strictEqual(Share.filmOrderMessage(s), '[행복아파트 101동 202호]\npx449');
});

console.log('telHref / smsHref');
test('전화 주소 — 숫자와 + 만 남긴다', () => {
  assert.strictEqual(Share.telHref('010-1234-5678'), 'tel:01012345678');
  assert.strictEqual(Share.telHref(' +82 10 1234 5678 '), 'tel:+821012345678');
});
test('번호가 없으면 빈 문자열 (버튼을 흐리게 하라는 뜻)', () => {
  assert.strictEqual(Share.telHref(''), '');
  assert.strictEqual(Share.telHref('연락처없음'), '');
  assert.strictEqual(Share.smsHref('', '안녕'), '');
});
test('문자 주소 — 본문이 없으면 번호만', () => {
  assert.strictEqual(Share.smsHref('010-1234-5678'), 'sms:01012345678');
});
test('문자 본문 구분자: 안드로이드 ? / 아이폰 &', () => {
  assert.strictEqual(Share.smsHref('010-1234-5678', '가 나', false), 'sms:01012345678?body=%EA%B0%80%20%EB%82%98');
  assert.strictEqual(Share.smsHref('010-1234-5678', '가 나', true), 'sms:01012345678&body=%EA%B0%80%20%EB%82%98');
});
test('줄바꿈도 그대로 실려 간다', () => {
  assert.strictEqual(Share.smsHref('01011112222', 'a\nb'), 'sms:01011112222?body=a%0Ab');
});
test('isIosUA', () => {
  assert.strictEqual(Share.isIosUA('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), true);
  assert.strictEqual(Share.isIosUA('Mozilla/5.0 (iPad; CPU OS 17_0)'), true);
  assert.strictEqual(Share.isIosUA('Mozilla/5.0 (Linux; Android 14)'), false);
  assert.strictEqual(Share.isIosUA(''), false);
});

console.log('buildQuestion');
test('빈 항목만 질문으로, 순서는 FIELDS 순', () => {
  const s = full(); s.gate = ''; s.toilet = ''; s.cargoEv.v = '미확인';
  const out = Share.buildQuestion(s, ['gate','toilet','cargoEv','parking'], Share.DEFAULT_QUESTIONS);
  assert.strictEqual(out,
    '[인천 청학동 시대아파트 104동 910호 13평]\n\n' +
    '- 방문객 차량 출입구가 따로 있나요?\n\n' +
    '- 짐 옮길 때 화물 엘리베이터 사용해야 하나요?\n\n' +
    '- 화장실 사용할 곳 위치 알려주세요');
});
test('커스텀 문구 적용', () => {
  const s = blank(); s.name = 'A';
  const out = Share.buildQuestion(s, ['toilet'], Object.assign({}, Share.DEFAULT_QUESTIONS, { toilet: '화장실 어디 써요?' }));
  assert.strictEqual(out, '[A]\n\n- 화장실 어디 써요?');
});
test('name/calRegion/quoteUrl/photoUrl/memo 키는 무시', () => {
  const s = blank(); s.name = 'A';
  assert.strictEqual(Share.buildQuestion(s, ['name','calRegion','quoteUrl','photoUrl','memo'], Share.DEFAULT_QUESTIONS), '');
});
test('질문할 게 없으면 빈 문자열', () => {
  assert.strictEqual(Share.buildQuestion(full(), ['gate','toilet'], Share.DEFAULT_QUESTIONS), '');
});

console.log('buildShare');
test('채워진 항목만, 형식 고정', () => {
  const keys = Share.FIELDS.map(f => f.key);
  const out = Share.buildShare(full(), keys);
  assert.strictEqual(out,
    '[인천 청학동 시대아파트 104동 910호 13평] 8/18\n\n' +
    '공동현관비번: 0000*\n\n' +
    '세대비번: 1234*\n\n' +
    '출입: 정문 방문자 게이트\n\n' +
    '차량등록 필요 (관리실에 번호 알려줌)\n\n' +
    '주차: 지상 방문자석\n\n' +
    '화물EV 사용\n\n' +
    '화장실: 지하1층 관리실 옆\n\n' +
    '⚠ 특이사항: 앞집이 예민함. 조심조심 들어올 것\n\n' +
    '필름:\n현관문 뒷면 PS035\n세탁실문 뒷면 중백색\n\n' +
    '📄 견적서: https://songil.netlify.app/q/ab12cd34\n\n' +
    '📷 현장사진: https://songil.netlify.app/g/recABC\n\n' +
    '입니자 사진은 조대리가 찍어줌');
});
test('비번 하나만 있으면 그 줄만', () => {
  const s = full(); s.pwLobby = '';
  const out = Share.buildShare(s, ['pwLobby','pwUnit']);
  assert.strictEqual(out, '[인천 청학동 시대아파트 104동 910호 13평]\n\n세대비번: 1234*');
});
test('선택된 키 외에는 안 나옴 (date 미선택이면 제목에 날짜 없음)', () => {
  const out = Share.buildShare(full(), ['parking']);
  assert.strictEqual(out, '[인천 청학동 시대아파트 104동 910호 13평]\n\n주차: 지상 방문자석');
});
test('빈 항목은 선택돼도 제외', () => {
  const s = full(); s.parking = '';
  assert.strictEqual(Share.buildShare(s, ['parking']), '[인천 청학동 시대아파트 104동 910호 13평]');
});
test('films 코드 빈 줄은 건너뜀', () => {
  const s = full(); s.films.push({ place: '방문', code: '' });
  assert.strictEqual(Share.buildShare(s, ['films']), '[인천 청학동 시대아파트 104동 910호 13평]\n\n필름:\n현관문 뒷면 PS035\n세탁실문 뒷면 중백색');
});
test('선택형 메모 없으면 괄호 없음, 일반사용 표기', () => {
  const s = full(); s.carReg = { v: '불필요', memo: '' }; s.cargoEv = { v: '일반사용', memo: '예약 불필요' };
  assert.strictEqual(Share.buildShare(s, ['carReg','cargoEv']),
    '[인천 청학동 시대아파트 104동 910호 13평]\n\n차량등록 불필요\n\n화물EV 일반사용 (예약 불필요)');
});

test('linkUrl: http(s) 없으면 붙이고, 있으면 그대로, 빈값은 빈 문자열', () => {
  assert.strictEqual(Share.linkUrl('songil.netlify.app/g/recABC'), 'https://songil.netlify.app/g/recABC');
  assert.strictEqual(Share.linkUrl('https://songil.netlify.app/g/recABC'), 'https://songil.netlify.app/g/recABC');
  assert.strictEqual(Share.linkUrl('http://a.b/c'), 'http://a.b/c');
  assert.strictEqual(Share.linkUrl('  //songil.netlify.app/g/x '), 'https://songil.netlify.app/g/x');
  assert.strictEqual(Share.linkUrl('   '), '');
});
test('공유문의 사진 링크는 http 없이 넣어도 https:// 가 붙어서 나간다', () => {
  const s = full(); s.photoUrl = 'songil.netlify.app/g/recABC';
  assert.strictEqual(Share.buildShare(s, ['photoUrl']),
    '[인천 청학동 시대아파트 104동 910호 13평]\n\n📷 현장사진: https://songil.netlify.app/g/recABC');
});
test('견적서 링크: 붙여넣은 주소가 현장사진 바로 앞줄로 나간다', () => {
  const s = full();
  assert.strictEqual(Share.buildShare(s, ['quoteUrl', 'photoUrl']),
    '[인천 청학동 시대아파트 104동 910호 13평]\n\n' +
    '📄 견적서: https://songil.netlify.app/q/ab12cd34\n\n' +
    '📷 현장사진: https://songil.netlify.app/g/recABC');
});
test('견적서 링크: 비어있으면 공유문에서 빠진다', () => {
  const s = full(); s.quoteUrl = '   ';
  assert.strictEqual(Share.isEmpty(s, 'quoteUrl'), true);
  assert.strictEqual(Share.buildShare(s, ['quoteUrl']), '[인천 청학동 시대아파트 104동 910호 13평]');
});
test('현장사진 링크: 비어있으면 공유문에서 빠지고, 있으면 메모 앞줄에', () => {
  const s = full();
  assert.strictEqual(Share.isEmpty(s, 'photoUrl'), false);
  s.photoUrl = '   ';
  assert.strictEqual(Share.isEmpty(s, 'photoUrl'), true);
  assert.strictEqual(Share.buildShare(s, ['photoUrl']), '[인천 청학동 시대아파트 104동 910호 13평]');
});

console.log('sortSites');
test('날짜 없음 우선, 날짜 내림차순(최근이 위), 동률은 최근 생성 우선', () => {
  const mk = (id, date, createdAt) => Object.assign(blank(), { id, date, createdAt });
  const out = Share.sortSites([mk('a','2026-09-20',1), mk('b','',1), mk('c','2026-09-01',1), mk('d','',5), mk('e','2026-09-01',9)]);
  assert.deepStrictEqual(out.map(s => s.id), ['d','b','a','e','c']);
});
test('원본 배열 변경 안 함', () => {
  const arr = [Object.assign(blank(), { id: 'a', date: '2026-01-02' }), Object.assign(blank(), { id: 'b', date: '2026-01-01' })];
  Share.sortSites(arr);
  assert.deepStrictEqual(arr.map(s => s.id), ['a','b']);
});

console.log('workSummary');
test('하루짜리: 날짜 (1일)', () => {
  const s = Object.assign(blank(), { date: '2026-09-18', days: [{ date: '2026-09-18', staff: [] }] });
  assert.strictEqual(Share.workSummary(s), '9/18 (1일)');
});
test('여러 날 + 필요 인원', () => {
  const s = Object.assign(blank(), {
    date: '2026-09-18', needStaff: 2,
    days: [{ date: '2026-09-18', staff: [] }, { date: '2026-09-19', staff: [] }, { date: '2026-10-07', staff: [] }]
  });
  assert.strictEqual(Share.workSummary(s), '9/18 (3일) 👤 0/2명', '아직 아무도 안 넣었으면 0/2');
});
test('필요 인원을 안 정했으면 다 더한 사람 수 (이틀 나오면 두 번 센다)', () => {
  const s = Object.assign(blank(), {
    date: '2026-09-18',
    days: [{ date: '2026-09-18', staff: ['김기사', '박기사'] }, { date: '2026-09-19', staff: ['김기사'] }]
  });
  assert.strictEqual(Share.workSummary(s), '9/18 (2일) 👤 3명');
});
test('날짜 안 넣은 2일차 줄은 일수에 안 센다', () => {
  const s = Object.assign(blank(), {
    date: '2026-09-18',
    days: [{ date: '2026-09-18', staff: [] }, { date: '', staff: [] }]
  });
  assert.strictEqual(Share.workSummary(s), '9/18 (1일)');
});
test('시작날짜가 2일차보다 뒤여도 첫날은 가장 이른 날', () => {
  const s = Object.assign(blank(), {
    date: '2026-10-07',
    days: [{ date: '2026-10-07', staff: [] }, { date: '2026-09-30', staff: [] }]
  });
  assert.strictEqual(Share.workSummary(s), '9/30 (2일)');
});
test('days 없이 date 만 있는 예전 데이터', () => {
  const s = Object.assign(blank(), { date: '2026-09-18' });
  assert.strictEqual(Share.workSummary(s), '9/18 (1일)');
});
test('날짜가 아예 없으면 빈 문자열', () => {
  assert.strictEqual(Share.workSummary(blank()), '');
});

console.log('regionOf / dateRegions');
const rgSite = (o) => Object.assign(blank(), o);
test('현장명에 동·구가 있으면 그것 (건물 동은 빼고)', () => {
  assert.strictEqual(Share.regionOf(rgSite({ name: '인천 당하동 1084-2 그랜드비스타 2동 501호' })), '당하동');
  assert.strictEqual(Share.regionOf(rgSite({ name: '인천 부평구 삼산동 래미안 104동 901호' })), '삼산동', '구보다 동이 좁아서 낫다');
  assert.strictEqual(Share.regionOf(rgSite({ name: '인천 부평구 래미안 104동 901호' })), '부평구', '동이 없으면 구');
  assert.strictEqual(Share.regionOf(rgSite({ name: '송도동 더샵 2동 1503호' })), '송도동');
});
test('동·구가 없으면 첫 낱말이 지역', () => {
  assert.strictEqual(Share.regionOf(rgSite({ name: '군포 우륵아파트 704동 606호 30평' })), '군포');
  assert.strictEqual(Share.regionOf(rgSite({ name: '청라 호반 베르디움' })), '청라');
  assert.strictEqual(Share.regionOf(rgSite({ name: '인천 도림로8 벽산블루밍 104동 901호' })), '인천');
});
test('상호만 적힌 현장은 지역 없음', () => {
  assert.strictEqual(Share.regionOf(rgSite({ name: '룩스디자인' })), '');
  assert.strictEqual(Share.regionOf(rgSite({ name: '월곡래미안' })), '');
  assert.strictEqual(Share.regionOf(rgSite({ name: '' })), '');
  assert.strictEqual(Share.regionOf(rgSite({ name: '테스트현장 101동 1001호' })), '', '첫 낱말이 길면 지역으로 안 본다');
});
test('주소가 있으면 주소를 먼저 본다', () => {
  assert.strictEqual(Share.regionOf(rgSite({ name: '룩스디자인', address: '인천 연수구 송도동 123' })), '송도동');
});
test('dateRegions: 날짜별로, 같은 동네는 한 번만', () => {
  const a = rgSite({ id: 'a', name: '인천 당하동 1084-2', days: [{ date: '2026-10-05', staff: [] }, { date: '2026-10-06', staff: [] }] });
  const b = rgSite({ id: 'b', name: '인천 당하동 900', days: [{ date: '2026-10-05', staff: [] }] });
  const c = rgSite({ id: 'c', name: '부평구 삼산동 101동', days: [{ date: '2026-10-05', staff: [] }] });
  const d = rgSite({ id: 'd', name: '룩스디자인', days: [{ date: '2026-10-05', staff: [] }] });
  assert.deepStrictEqual(Share.dateRegions([a, b, c, d]), {
    '2026-10-05': ['당하동', '삼산동', '룩스디자인'],   // 지역 없는 현장은 현장명 (12/9)
    '2026-10-06': ['당하동']
  });
});
test('dateRegions: 날짜 없는 줄은 건너뛴다', () => {
  const a = rgSite({ id: 'a', name: '인천 당하동 1084-2', days: [{ date: '', staff: [] }] });
  assert.deepStrictEqual(Share.dateRegions([a]), {});
});

test('달력지역 칸에 적은 게 있으면 그게 이긴다', () => {
  const s = rgSite({ name: '인천 도림로8 벽산블루밍 104동 901호', calRegion: '인천 송도동' });
  assert.strictEqual(Share.autoRegion(s), '인천', '현장명에서 뽑으면 인천까지밖에 안 나온다');
  assert.strictEqual(Share.regionOf(s), '인천 송도동');
});
test('달력지역이 비었거나 공백뿐이면 현장명에서 뽑은 것', () => {
  assert.strictEqual(Share.regionOf(rgSite({ name: '인천 당하동 1084-2', calRegion: '' })), '당하동');
  assert.strictEqual(Share.regionOf(rgSite({ name: '인천 당하동 1084-2', calRegion: '   ' })), '당하동');
});
test('현장명에서 못 뽑는 현장도 달력지역을 적으면 달력에 뜬다', () => {
  assert.strictEqual(Share.regionOf(rgSite({ name: '룩스디자인' })), '');
  assert.strictEqual(Share.regionOf(rgSite({ name: '룩스디자인', calRegion: '부평구' })), '부평구');
});
test('dateRegions 도 달력지역 칸을 따른다', () => {
  const a = rgSite({ id: 'a', name: '월곡래미안', calRegion: '성북구', days: [{ date: '2026-10-05', staff: [] }] });
  assert.deepStrictEqual(Share.dateRegions([a]), { '2026-10-05': ['성북구'] });
});
test('공유 문구에는 달력지역이 안 나간다', () => {
  const s = rgSite({ name: '인천 당하동 1084-2', calRegion: '인천 송도동' });
  assert.strictEqual(Share.buildShare(s, ['calRegion']), '[인천 당하동 1084-2]');
});

console.log('monthGridFull');
test('빈 칸 없이 앞뒤 달 날짜로 채운다 (9/30 다음에 10/1·2·3)', () => {
  const g = Share.monthGridFull(2026, 9);
  assert.strictEqual(g.length, 5);
  assert.ok(g.every(w => w.length === 7 && w.every(Boolean)), '빈 칸이 없어야');
  assert.deepStrictEqual(g[0].slice(0, 3), ['2026-08-30', '2026-08-31', '2026-09-01']);
  assert.deepStrictEqual(g[4].slice(3), ['2026-09-30', '2026-10-01', '2026-10-02', '2026-10-03']);
});
test('1일이 일요일이고 28일인 달은 딱 4줄 (군더더기 줄 없음)', () => {
  const g = Share.monthGridFull(2026, 2);
  assert.strictEqual(g.length, 4);
  assert.strictEqual(g[0][0], '2026-02-01');
  assert.strictEqual(g[3][6], '2026-02-28');
});
test('해를 넘어가도 이어진다', () => {
  const g = Share.monthGridFull(2026, 12);
  assert.strictEqual(g[0][0], '2026-11-29');
  assert.ok(g[g.length - 1].some(d => d.startsWith('2027-01')));
});
test('모든 칸이 하루씩 이어진다', () => {
  const all = Share.monthGridFull(2027, 2).flat();
  for (let i = 1; i < all.length; i++) {
    assert.strictEqual(all[i], Share.addDays(all[i - 1], 1), all[i - 1] + ' 다음은 ' + all[i]);
  }
});

console.log('연락처 주고받기');
const 현장 = () => Object.assign(blank(), { name: '인천 벽산블루밍 104동 901호', days: [
  { date: '2026-09-28', staff: ['서영호', '염문철'] },
  { date: '2026-09-29', staff: ['서영호'] }
] });
const 명부 = { '서영호': { phone: '010-1111-2222', car: '12가3456' }, '염문철': { phone: '010-3333-4444' } };
test('dayLabel: 9/28(월)', () => {
  assert.strictEqual(Share.dayLabel('2026-09-28'), '9/28(월)');
  assert.strictEqual(Share.dayLabel(''), '');
});
test('업자에게: 작업자 연락처·차량, 오는 날', () => {
  const missing = [];
  assert.strictEqual(Share.buildWorkerContacts(현장(), 명부, '2026-09-24', missing),
    '[인천 벽산블루밍 104동 901호] 작업자 연락처\n' +
    '서영호 010-1111-2222 (차량 12가3456) — 9/28(월), 9/29(화)\n' +
    '염문철 010-3333-4444 — 9/28(월)');
  assert.deepStrictEqual(missing, []);
});
test('명부에 없는 사람은 이름만, 연락처 없는 사람을 알려준다', () => {
  const s = 현장(); s.days[0].staff.push('일당 최기사');
  const missing = [];
  const t = Share.buildWorkerContacts(s, 명부, '2026-09-24', missing);
  assert.ok(t.endsWith('\n일당 최기사 — 9/28(월)'));
  assert.deepStrictEqual(missing, ['일당 최기사']);
});
test('지난 날은 빼고 남은 날 인원만 (남은 날이 있으면)', () => {
  assert.strictEqual(Share.buildWorkerContacts(현장(), 명부, '2026-09-29'),
    '[인천 벽산블루밍 104동 901호] 작업자 연락처\n서영호 010-1111-2222 (차량 12가3456) — 9/29(화)');
});
test('다 지났으면 전부, 날짜 안 정한 날 인원도 날짜 없이', () => {
  const s = 현장(); s.days.push({ date: '', staff: ['염문철', '문승규'] });
  const t = Share.buildWorkerContacts(s, 명부, '2026-10-30');
  assert.ok(t.includes('염문철 010-3333-4444 — 9/28(월)'));
  assert.ok(t.endsWith('\n문승규'));
});
test('아무도 없으면 빈 문자열', () => {
  assert.strictEqual(Share.buildWorkerContacts(blank(), 명부, '2026-09-24'), '');
  assert.strictEqual(Share.buildCarList(blank(), 명부, '2026-09-24'), '');
});
test('관리실·차량등록: 차량번호와 날짜만, 전화번호는 안 나간다', () => {
  const missing = [];
  const t = Share.buildCarList(현장(), 명부, '2026-09-24', missing);
  assert.strictEqual(t, '[인천 벽산블루밍 104동 901호] 방문 차량\n12가3456 (서영호) — 9/28(월), 9/29(화)');
  assert.ok(!t.includes('010'));
  assert.deepStrictEqual(missing, ['염문철']);
});
test('차량번호 있는 사람이 없으면 빈 문자열', () => {
  assert.strictEqual(Share.buildCarList(현장(), { '서영호': { phone: '010' } }, '2026-09-24'), '');
});
test('작업자에게: 업자 담당자 연락처 (빈 줄은 뺀다)', () => {
  const client = { name: '이레토탈 인테리어', contacts: [{ name: '김실장', phone: '010-7132-3491' }, { name: '', phone: '' }] };
  assert.strictEqual(Share.buildClientContacts(현장(), client),
    '[인천 벽산블루밍 104동 901호]\n업체 이레토탈 인테리어\n김실장 010-7132-3491');
  assert.strictEqual(Share.buildClientContacts(현장(), { name: 'A', contacts: [] }), '');
});

console.log('AS·추가작업');
const as현장 = () => Object.assign(blank(), {
  id: 'sA', name: '인천 당하동 1084-2 그랜드비스타 2동 501호', createdAt: 1,
  pwLobby: '0000*', parking: '지하 2층', films: [{ place: '현관문', code: 'PS035' }],
  days: [{ date: '2026-09-18', staff: ['서영호'] }],
  services: [
    { id: 'v1', kind: 'AS', request: '현관문 필름 들뜸 재시공', date: '2026-09-30', staff: ['서영호'], done: false, createdAt: 10 },
    { id: 'v2', kind: '추가', request: '방문 2개 추가', date: '', staff: [], done: false, createdAt: 11 },
    { id: 'v3', kind: 'AS', request: '끝난 AS', date: '2026-09-20', staff: [], done: true, createdAt: 5 },
    { id: 'v4', kind: 'AS', request: '날짜 지났는데 안 끝남', date: '2026-09-21', staff: [], done: false, createdAt: 6 }
  ]
});
console.log('dateStaff (달력 인원 보기)');
test('dateStaff: 그날 나가는 사람 (필요 인원은 현장 전체 수라 날짜로 안 쪼갠다)', () => {
  const a = Object.assign(blank(), { id: 'a', needStaff: 4, days: [{ date: '2026-09-28', staff: ['김기사', '박기사'] }] });
  const b = Object.assign(blank(), { id: 'b', needStaff: 3, days: [{ date: '2026-09-28', staff: ['최기사'] }] });
  assert.deepStrictEqual(Share.dateStaff([a, b]), {
    '2026-09-28': { names: ['김기사', '박기사', '최기사'], have: 3, slots: 3 }
  });
});
test('dateStaff: 같은 사람이 두 현장이면 한 명 (slots 로 겹침을 알 수 있다)', () => {
  const a = Object.assign(blank(), { id: 'a', needStaff: 1, days: [{ date: '2026-09-28', staff: ['김기사'] }] });
  const b = Object.assign(blank(), { id: 'b', needStaff: 1, days: [{ date: '2026-09-28', staff: ['김 기사'] }] });
  const r = Share.dateStaff([a, b])['2026-09-28'];
  assert.deepStrictEqual(r.names, ['김기사'], '이름도 한 번만');
  assert.strictEqual(r.have, 1, '몸은 하나');
  assert.strictEqual(r.slots, 2, '두 번 넣은 건 slots 로 안다');
});
test('dateStaff: 아무도 안 넣은 날도 줄은 있다 (이름만 빈다)', () => {
  const a = Object.assign(blank(), { id: 'a', days: [{ date: '2026-09-28', staff: [] }] });
  assert.deepStrictEqual(Share.dateStaff([a]), { '2026-09-28': { names: [], have: 0, slots: 0 } });
});
test('dateStaff: AS 인원도 그날 나가는 사람', () => {
  const a = Object.assign(blank(), {
    id: 'a', needStaff: 2, days: [{ date: '2026-09-28', staff: ['김기사'] }],
    services: [{ id: 'v1', kind: 'AS', request: 'x', date: '2026-09-28', staff: ['최기사'], done: false, createdAt: 1 }]
  });
  assert.deepStrictEqual(Share.dateStaff([a])['2026-09-28'], { names: ['김기사', '최기사'], have: 2, slots: 2 });
});
test('dateStaff: 날짜 없는 줄·빈 목록은 건너뛴다', () => {
  const a = Object.assign(blank(), { id: 'a', needStaff: 2, days: [{ date: '', staff: ['김기사'] }] });
  assert.deepStrictEqual(Share.dateStaff([a]), {});
  assert.deepStrictEqual(Share.dateStaff([]), {});
});

test('달력: AS 날짜도 건수·지역에 들어가고, 🔧 는 따로 센다', () => {
  const s = as현장();
  const c = Share.dateCounts([s]);
  assert.strictEqual(c['2026-09-30'], 1);
  assert.strictEqual(c['2026-09-18'], 1, '원래 현장 날은 그대로');
  assert.strictEqual(c['2026-09-20'], 1, '끝난 AS 도 그날 있었던 일');
  assert.deepStrictEqual(Share.dateRegions([s])['2026-09-30'], ['당하동']);
  assert.deepStrictEqual(Share.dateServices([s]), { '2026-09-30': 1, '2026-09-20': 1, '2026-09-21': 1 });
});
test('같은 날 같은 동네 현장+AS 는 동네 한 번 (빨강 아님)', () => {
  const s = as현장(); s.services[0].date = '2026-09-18';
  assert.deepStrictEqual(Share.dateRegions([s])['2026-09-18'], ['당하동']);
  assert.strictEqual(Share.dateCounts([s])['2026-09-18'], 2);
});
test('일정 목록에 끼울 AS: 오늘 이후·안 끝난 것만', () => {
  const up = Share.upcomingServices([as현장()], '2026-09-24');
  assert.deepStrictEqual(up.map(x => x.service.id), ['v1']);
});
test('AS 대기: 날짜 지났는데 안 끝난 것 먼저, 그다음 날짜 없는 것', () => {
  const w = Share.waitingServices([as현장()], '2026-09-24');
  assert.deepStrictEqual(w.map(x => [x.service.id, x.overdue]), [['v4', true], ['v2', false]]);
  assert.strictEqual(Share.openServiceCount(as현장()), 3);
});
test('작업자에게 AS 지시: 요청 + 출입 정보 + 업자 담당자 (원래 작업 인원은 안 나간다)', () => {
  const s = as현장();
  const client = { name: '룩스디자인', contacts: [{ name: '김실장', phone: '010-7777-8888' }] };
  assert.strictEqual(Share.buildServiceOrder(s, s.services[0], client),
    '[인천 당하동 1084-2 그랜드비스타 2동 501호] 🔧 AS 9/30(수)\n' +
    '요청: 현관문 필름 들뜸 재시공\n' +
    '👤 서영호\n' +
    '공동현관비번: 0000*\n' +
    '주차: 지하 2층\n' +
    '필름:\n현관문 PS035\n' +
    '업체 룩스디자인\n담당자 김실장 010-7777-8888');
});
test('작업자에게 AS 지시: 고객 연락처는 요청 바로 아래', () => {
  const s = as현장();
  const v = Object.assign({}, s.services[0], { customer: '홍길동', phone: '010-1234-5678' });
  const lines = Share.buildServiceOrder(s, v, null).split('\n');
  assert.strictEqual(lines[1], '요청: 현관문 필름 들뜸 재시공');
  assert.strictEqual(lines[2], '📞 고객 홍길동 010-1234-5678');
  assert.strictEqual(lines[3], '👤 서영호');
});
test('고객명이나 번호 하나만 있어도 그것만 나간다', () => {
  const s = as현장();
  const only = (p) => Share.buildServiceOrder(s, Object.assign({}, s.services[0], p), null).split('\n')[2];
  assert.strictEqual(only({ phone: '010-1234-5678' }), '📞 고객 010-1234-5678');
  assert.strictEqual(only({ customer: '홍길동' }), '📞 고객 홍길동');
});
test('작업자에게 AS 지시: 챙길 부자재·공구는 담당 바로 아래 (없으면 줄 없음)', () => {
  const s = as현장();
  const lines = Share.buildServiceOrder(s, Object.assign({}, s.services[0], { tools: ['사포', '퍼티', '열풍기'] }), null).split('\n');
  assert.strictEqual(lines[2], '👤 서영호');
  assert.strictEqual(lines[3], '🧰 챙길 것: 사포, 퍼티, 열풍기');
  assert.strictEqual(Share.buildServiceOrder(s, s.services[0], null).indexOf('🧰'), -1);
});
test('고객 연락처가 없으면 그 줄은 안 나간다', () => {
  const s = as현장();
  assert.ok(!Share.buildServiceOrder(s, s.services[0], null).includes('고객'));
});
test('업자 담당자: 1명이면 그 사람, 없으면 빈칸, 여럿이면 고른 사람 · 안 골랐으면 null', () => {
  const one = { name: '룩스', contacts: [{ name: '김실장', phone: '010-1' }] };
  const two = { name: '룩스', contacts: [{ name: '김실장', phone: '010-1' }, { name: '이실장', phone: '010-2' }, { name: '', phone: '' }] };
  assert.strictEqual(Share.serviceBizContact(one, {}).name, '김실장');
  assert.strictEqual(Share.serviceBizContact({ contacts: [] }, {}), '');
  assert.strictEqual(Share.serviceBizContact(null, {}), '');
  assert.strictEqual(Share.serviceBizContact(two, {}), null, '여럿인데 안 고름');
  assert.strictEqual(Share.serviceBizContact(two, { bizContact: '이실장' }).phone, '010-2');
  assert.strictEqual(Share.serviceBizContact(two, { bizContact: '지워진사람' }), null, '고른 사람이 거래처에서 지워짐');
  assert.strictEqual(Share.clientContactsOf(two).length, 2, '이름·번호 둘 다 빈 줄은 뺀다');
});
test('작업자에게 AS 지시: 업자 담당자가 여럿이면 고른 한 명만 나간다', () => {
  const s = as현장();
  const client = { name: '룩스디자인', contacts: [{ name: '김실장', phone: '010-7777-8888' }, { name: '이실장', phone: '010-5555-6666' }] };
  const t = Share.buildServiceOrder(s, Object.assign({}, s.services[0], { bizContact: '이실장' }), client);
  assert.ok(t.endsWith('업체 룩스디자인\n담당자 이실장 010-5555-6666'));
  assert.ok(!t.includes('김실장'));
  assert.ok(!Share.buildServiceOrder(s, s.services[0], client).includes('업체'), '안 골랐으면 업체 줄 없음 (화면에서 복사를 막는다)');
});
test('날짜 미정 추가작업은 머리줄에 날짜 없이', () => {
  const s = as현장();
  assert.ok(Share.buildServiceOrder(s, s.services[1], null).startsWith('[인천 당하동 1084-2 그랜드비스타 2동 501호] 🔧 추가작업\n요청: 방문 2개 추가'));
});
test('업자에게 AS 방문 안내: 가는 사람 연락처·차량 + 요청, 담당 없으면 빈 문자열', () => {
  const s = as현장();
  const people = { '서영호': { phone: '010-1111-2222', car: '12가3456' } };
  assert.strictEqual(Share.buildServiceVisit(s, s.services[0], people),
    '[인천 당하동 1084-2 그랜드비스타 2동 501호] 🔧 AS 9/30(수) 방문\n' +
    '서영호 010-1111-2222 (차량 12가3456)\n요청: 현관문 필름 들뜸 재시공');
  assert.strictEqual(Share.buildServiceVisit(s, s.services[1], people), '');
});
test('관리실·차량등록: AS 날 오는 차량', () => {
  const s = as현장();
  const people = { '서영호': { phone: '010-1111-2222', car: '12가3456' } };
  assert.strictEqual(Share.buildServiceCars(s, s.services[0], people),
    '[인천 당하동 1084-2 그랜드비스타 2동 501호] 방문 차량\n12가3456 (서영호) — 9/30(수)');
});
test('AS 가 없는 예전 현장은 그대로', () => {
  const s = full();
  assert.deepStrictEqual(Share.servicesOf(s), []);
  assert.strictEqual(Share.openServiceCount(s), 0);
});

console.log('nextColor');
test('거래처 내 현장 수 mod 8', () => {
  const sites = [];
  for (let i = 0; i < 9; i++) sites.push(Object.assign(blank(), { id: 's' + i, clientId: 'c1' }));
  sites.push(Object.assign(blank(), { id: 'x', clientId: 'c2' }));
  assert.strictEqual(Share.nextColor(sites, 'c1'), 1);
  assert.strictEqual(Share.nextColor(sites, 'c2'), 1);
  assert.strictEqual(Share.nextColor(sites, 'c3'), 0);
});

console.log('mergeQueue');
test('같은 type+id upsert는 마지막으로 교체', () => {
  let q = [];
  q = Share.mergeQueue(q, { op: 'upsert', type: 'site', id: 's1', data: { a: 1 }, ts: 1 });
  q = Share.mergeQueue(q, { op: 'upsert', type: 'client', id: 'c1', data: {}, ts: 2 });
  q = Share.mergeQueue(q, { op: 'upsert', type: 'site', id: 's1', data: { a: 2 }, ts: 3 });
  assert.strictEqual(q.length, 2);
  assert.deepStrictEqual(q.map(o => o.id), ['c1','s1']);
  assert.strictEqual(q[1].data.a, 2);
});
test('delete는 이전 upsert 제거 후 추가', () => {
  let q = [{ op: 'upsert', type: 'site', id: 's1', data: {}, ts: 1 }];
  q = Share.mergeQueue(q, { op: 'delete', type: 'site', id: 's1', ts: 2 });
  assert.deepStrictEqual(q, [{ op: 'delete', type: 'site', id: 's1', ts: 2 }]);
});
test('원본 큐 변경 안 함', () => {
  const q = [];
  Share.mergeQueue(q, { op: 'upsert', type: 'site', id: 's1', data: {}, ts: 1 });
  assert.strictEqual(q.length, 0);
});

console.log('사진 도우미');
test('dataUrlBytes: base64 실제 바이트 (패딩 반영)', () => {
  assert.strictEqual(Share.dataUrlBytes('data:image/jpeg;base64,QUJD'), 3);      // ABC
  assert.strictEqual(Share.dataUrlBytes('data:image/jpeg;base64,QUJDRA=='), 4);  // ABCD
  assert.strictEqual(Share.dataUrlBytes(''), 0);
  assert.strictEqual(Share.dataUrlBytes(null), 0);
});
test('isImageDataUrl: 이미지 data URL 만 통과', () => {
  assert.ok(Share.isImageDataUrl('data:image/jpeg;base64,QUJD'));
  assert.ok(Share.isImageDataUrl('data:image/png;base64,QUJDRA=='));
  assert.ok(!Share.isImageDataUrl('data:text/html;base64,QUJD'));
  assert.ok(!Share.isImageDataUrl('https://example.com/a.jpg'));
  assert.ok(!Share.isImageDataUrl('data:image/jpeg;base64,"><script>'));
  assert.ok(!Share.isImageDataUrl(''));
});
test('splitChunks / joinChunks: 잘랐다 붙이면 원래대로', () => {
  const big = 'x'.repeat(250);
  const parts = Share.splitChunks(big, 100);
  assert.strictEqual(parts.length, 3);
  assert.deepStrictEqual(parts.map(p => p.length), [100, 100, 50]);
  const rows = parts.map((chunk, i) => ({ i, chunk }));
  assert.strictEqual(Share.joinChunks(rows.slice().reverse()), big, '순서가 섞여도 i 로 정렬');
  assert.strictEqual(Share.joinChunks([]), '');
});
test('joinChunks: 조각이 빠졌으면 버림', () => {
  assert.strictEqual(Share.joinChunks([{ i: 0, chunk: 'a' }, { i: 2, chunk: 'c' }]), '');
  assert.strictEqual(Share.joinChunks([{ i: 1, chunk: 'b' }]), '');
});
test('fmtBytes', () => {
  assert.strictEqual(Share.fmtBytes(900), '900B');
  assert.strictEqual(Share.fmtBytes(50 * 1024), '50KB');
  assert.strictEqual(Share.fmtBytes(2.5 * 1024 * 1024), '2.5MB');
});


console.log('SCHEDULE — 날짜·일차');
test('isIsoDate / addDays: 월말·연말·윤년 경계', () => {
  assert.ok(Share.isIsoDate('2026-09-19'));
  assert.ok(!Share.isIsoDate('2026-9-19'));
  assert.ok(!Share.isIsoDate('2026-02-30'));
  assert.ok(!Share.isIsoDate(''));
  assert.strictEqual(Share.addDays('2026-09-30', 1), '2026-10-01');
  assert.strictEqual(Share.addDays('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(Share.addDays('2028-02-28', 1), '2028-02-29');
  assert.strictEqual(Share.addDays('2026-09-19', -1), '2026-09-18');
  assert.strictEqual(Share.addDays('', 1), '');
  assert.strictEqual(Share.addDays('abc', 1), '');
});
test('todayIso: 로컬 날짜', () => {
  assert.strictEqual(Share.todayIso(new Date(2026, 8, 19, 23, 30)), '2026-09-19');
  assert.strictEqual(Share.todayIso(new Date(2026, 0, 5)), '2026-01-05');
});
test('shiftDays: 시작을 옮기면 나머지 일차가 같은 일수만큼 밀리고 인원은 유지', () => {
  const days = [{ date: '2026-09-19', staff: ['김기사'] }, { date: '2026-09-20', staff: ['박기사'] }];
  const out = Share.shiftDays(days, '2026-09-22');
  assert.deepStrictEqual(out, [{ date: '2026-09-22', staff: ['김기사'] }, { date: '2026-09-23', staff: ['박기사'] }]);
  assert.notStrictEqual(out, days, '새 배열');
  assert.strictEqual(days[0].date, '2026-09-19', '원본 유지');
  assert.deepStrictEqual(Share.shiftDays([], '2026-09-22'), [{ date: '2026-09-22', staff: [] }]);
  assert.deepStrictEqual(Share.shiftDays(days, ''), [{ date: '', staff: ['김기사'] }, { date: '2026-09-20', staff: ['박기사'] }], '시작을 지우면 1일차만 비움');
  assert.deepStrictEqual(Share.shiftDays([{ date: '', staff: [] }, { date: '', staff: [] }], '2026-09-22'),
    [{ date: '2026-09-22', staff: [] }, { date: '', staff: [] }], '원래 날짜가 없던 줄은 못 밀어서 그대로');
});

console.log('SCHEDULE — 날짜별 묶기');
const site = (id, name, days, extra) => Object.assign(blank(), { id, name, createdAt: parseInt(id.slice(1), 10), days }, extra || {});
const S = () => [
  site('s1', '군포', [{ date: '2026-09-19', staff: ['김기사', '박기사'] }]),
  site('s2', '인천', [{ date: '2026-09-20', staff: ['김기사'] }, { date: '2026-09-21', staff: ['김기사'] }]),
  site('s3', '부천', [{ date: '2026-09-20', staff: ['김 기사', '최기사'] }]),
  site('s4', '수원', [{ date: '2026-10-05', staff: [] }]),
  site('s5', '미정', [{ date: '', staff: [] }]),
  site('s6', '어제', [{ date: '2026-09-18', staff: ['박기사'] }]),
  site('s7', '이상한날짜', [{ date: '9/25', staff: [] }])
];
test('groupByDate: 14일은 빈 날도 줄이 있고, 그 뒤는 later 로, 어제·날짜없음·잘못된 날짜는 빠짐', () => {
  const g = Share.groupByDate(S(), '2026-09-19', 14);
  assert.strictEqual(g.days.length, 14);
  assert.strictEqual(g.days[0].date, '2026-09-19');
  assert.strictEqual(g.days[13].date, '2026-10-02');
  assert.deepStrictEqual(g.days[0].entries.map(e => e.site.id), ['s1']);
  assert.deepStrictEqual(g.days[1].entries.map(e => e.site.id), ['s2', 's3'], '생성순');
  assert.deepStrictEqual(g.days[1].entries.map(e => [e.dayIndex, e.dayCount]), [[0, 2], [0, 1]]);
  assert.deepStrictEqual(g.days[2].entries.map(e => [e.site.id, e.dayIndex]), [['s2', 1]]);
  assert.strictEqual(g.days[3].entries.length, 0);
  assert.deepStrictEqual(g.later.map(d => d.date), ['2026-10-05']);
  assert.deepStrictEqual(g.later[0].entries.map(e => e.site.id), ['s4']);
  assert.strictEqual(g.laterCount, 1);
  const all = g.days.concat(g.later).flatMap(d => d.entries.map(e => e.site.id));
  ['s5', 's6', 's7'].forEach(id => assert.ok(!all.includes(id), id + ' 는 안 나와야'));
  assert.deepStrictEqual(g.past.map(d => d.date), ['2026-09-18'], '어제는 past 로');
  assert.deepStrictEqual(g.past[0].entries.map(e => e.site.id), ['s6']);
  assert.strictEqual(g.pastCount, 1);
});
test('groupByDate: past 는 최근 날짜가 먼저', () => {
  const sites = [
    site('s1', 'a', [{ date: '2026-09-01', staff: [] }]),
    site('s2', 'b', [{ date: '2026-09-10', staff: [] }, { date: '2026-09-11', staff: [] }]),
    site('s3', 'c', [{ date: '2026-09-05', staff: [] }])
  ];
  const g = Share.groupByDate(sites, '2026-09-19', 14);
  assert.deepStrictEqual(g.past.map(d => d.date), ['2026-09-11', '2026-09-10', '2026-09-05', '2026-09-01']);
  assert.strictEqual(g.pastCount, 4);
  assert.strictEqual(g.laterCount, 0);
});
test('groupByDate: days 가 없는 구버전 현장은 date 를 1일차로 본다', () => {
  const old = Object.assign(blank(), { id: 's9', name: '구버전', date: '2026-09-19' });
  delete old.days;
  const g = Share.groupByDate([old], '2026-09-19', 3);
  assert.deepStrictEqual(g.days[0].entries.map(e => [e.site.id, e.dayIndex, e.dayCount]), [['s9', 0, 1]]);
});
test('findOverlaps: 같은 날 다른 현장의 같은 이름(공백 무시)만', () => {
  const o = Share.findOverlaps(S());
  assert.deepStrictEqual(o, { '2026-09-20': { '김기사': 2 } });
  const same = [site('s1', 'a', [{ date: '2026-09-19', staff: ['김기사'] }, { date: '2026-09-19', staff: ['김기사'] }])];
  assert.deepStrictEqual(Share.findOverlaps(same), {}, '같은 현장 안은 겹침 아님');
  assert.deepStrictEqual(Share.findOverlaps([]), {});
});

console.log('SCHEDULE — 준비 상태');
test('readyCount: 필름은 번호 빈 줄 제외', () => {
  const s = Object.assign(blank(), {
    films: [{ place: 'a', code: 'PS035', ready: true }, { place: 'b', code: '', ready: false }, { place: 'c', code: 'W211' }],
    supplies: [{ name: '본드', ready: true }, { name: '장갑', ready: false }]
  });
  assert.deepStrictEqual(Share.readyCount(s), { films: [1, 2], supplies: [1, 2] });
  assert.deepStrictEqual(Share.readyCount(blank()), { films: [0, 0], supplies: [0, 0] });
});
test('isReady: 필름 수령 + 전부 체크 + 인원 1명 이상', () => {
  const s = Object.assign(blank(), {
    films: [{ place: 'a', code: 'PS035', ready: true }], supplies: [{ name: '본드', ready: true }],
    days: [{ date: '2026-09-19', staff: ['김기사'] }], filmStage: 3
  });
  assert.ok(Share.isReady(s));
  assert.ok(!Share.isReady(Object.assign({}, s, { filmStage: 2 })), '필름 주문 단계면 아직 아님');
  assert.ok(!Share.isReady(Object.assign({}, s, { filmStage: undefined })), '단계 없으면 미확정');
  assert.ok(!Share.isReady(Object.assign(s, { days: [{ date: '2026-09-19', staff: [] }] })), '인원 0');
  assert.ok(!Share.isReady(Object.assign(s, { days: [{ date: '2026-09-19', staff: ['김기사'] }], supplies: [{ name: '본드', ready: false }] })));
  assert.ok(Share.isReady(Object.assign(blank(), { days: [{ date: '', staff: ['김기사'] }], filmStage: 3 })), '필름·부자재 없으면 인원만 보면 됨');
});
test('isUrgent: 시공일 3일 전부터(오늘·지난 날 포함) true, 4일 전은 false, 날짜 없으면 false', () => {
  const t = '2026-09-20';
  assert.ok(Share.isUrgent('2026-09-23', t));
  assert.ok(!Share.isUrgent('2026-09-24', t));
  assert.ok(Share.isUrgent('2026-09-20', t));
  assert.ok(Share.isUrgent('2026-09-01', t), '지났는데 미완료면 계속 급함');
  assert.ok(!Share.isUrgent('', t));
});
test('filmStageOf: 0~3 만, 그 외는 0(미확정)', () => {
  assert.strictEqual(Share.FILM_STAGES.length, 4);
  assert.strictEqual(Share.filmStageOf({ filmStage: 2 }), 2);
  assert.strictEqual(Share.filmStageOf({ filmStage: '3' }), 3);
  assert.strictEqual(Share.filmStageOf({}), 0);
  assert.strictEqual(Share.filmStageOf({ filmStage: 7 }), 0);
  assert.strictEqual(Share.filmStageOf({ filmStage: -1 }), 0);
});

console.log('SCHEDULE — 공유 문구');
test('staffLine: 하루 / 여러 날 / 빈 날 건너뜀 / 전부 빔', () => {
  assert.strictEqual(Share.staffLine({ days: [{ date: '2026-09-19', staff: ['김기사', '박기사'] }] }), '👤 김기사·박기사');
  assert.strictEqual(Share.staffLine({ days: [{ date: '2026-09-19', staff: ['김기사', '박기사'] }, { date: '2026-09-20', staff: ['김기사'] }] }),
    '👤 9/19 김기사·박기사 / 9/20 김기사');
  assert.strictEqual(Share.staffLine({ days: [{ date: '2026-09-19', staff: [] }, { date: '2026-09-20', staff: ['김기사'] }] }), '👤 9/20 김기사');
  assert.strictEqual(Share.staffLine({ days: [{ date: '2026-09-19', staff: [] }] }), '');
  assert.strictEqual(Share.staffLine({}), '');
});
test('datesLine / buildShare 제목: 여러 날이면 날짜를 쉼표로 나열', () => {
  const s = Object.assign(full(), { days: [{ date: '2026-08-18', staff: [] }, { date: '2026-08-19', staff: [] }, { date: '2026-08-21', staff: [] }] });
  assert.strictEqual(Share.datesLine(s), '8/18, 8/19, 8/21');
  assert.strictEqual(Share.datesLine(full()), '8/18');
  assert.strictEqual(Share.buildShare(s, ['name', 'date']).split('\n\n')[0], '[인천 청학동 시대아파트 104동 910호 13평] 8/18, 8/19, 8/21');
});
test('monthGrid: 2026년 9월은 화요일 시작, 5주', () => {
  const g = Share.monthGrid(2026, 9);
  assert.strictEqual(g.length, 5);
  assert.deepStrictEqual(g[0], [null, null, '2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05']);
  assert.deepStrictEqual(g[4], ['2026-09-27', '2026-09-28', '2026-09-29', '2026-09-30', null, null, null]);
  assert.strictEqual(Share.monthGrid(2026, 2)[0][0], '2026-02-01', '일요일 시작이면 빈 칸 없음');
});
test('buildShare: 인원 줄은 제목(날짜) 줄 바로 다음, days 없으면 예전 그대로', () => {
  const s = Object.assign(full(), { days: [{ date: '2026-08-18', staff: ['김기사', '박기사'] }] });
  const lines = Share.buildShare(s, ['name', 'date', 'pwLobby']).split('\n\n');
  assert.strictEqual(lines[0], '[인천 청학동 시대아파트 104동 910호 13평] 8/18');
  assert.strictEqual(lines[1], '👤 김기사·박기사');
  assert.strictEqual(lines[2], '공동현관비번: 0000*');
  assert.strictEqual(Share.buildShare(full(), ['name', 'date', 'pwLobby']).split('\n\n').length, 2);
  assert.strictEqual(Share.buildShare(s, ['name', 'pwLobby']).indexOf('👤'), -1, '시공날짜를 체크 안 하면 인원 줄도 안 나간다');
});

console.log('필요 인원 (총 필요 인원 대비 날짜별 배치)');
test('needStaffOf: 숫자만, 0·음수·빈값은 0(미정), 99 넘으면 99', () => {
  assert.strictEqual(Share.needStaffOf({ needStaff: 3 }), 3);
  assert.strictEqual(Share.needStaffOf({ needStaff: '3' }), 3);
  assert.strictEqual(Share.needStaffOf({}), 0);
  assert.strictEqual(Share.needStaffOf({ needStaff: 0 }), 0);
  assert.strictEqual(Share.needStaffOf({ needStaff: -2 }), 0);
  assert.strictEqual(Share.needStaffOf({ needStaff: '가나' }), 0);
  assert.strictEqual(Share.needStaffOf({ needStaff: 500 }), 99);
});
test('staffTotal / staffStatus: 필요 인원은 날마다가 아니라 다 더한 수와 견준다', () => {
  // 1일차 1명 + 2일차 5명 + 3일차 4명 = 10명 → 필요 10명을 다 채운 것 (날마다 10명이 아니다)
  const s = { needStaff: 10, days: [
    { date: '2026-09-27', staff: ['이의성'] },
    { date: '2026-09-28', staff: ['염문철', '문승규', '김정헌', '서영호', '이의성'] },
    { date: '2026-09-29', staff: ['서영호', '염문철', '문승규', '김정헌'] }
  ] };
  assert.strictEqual(Share.staffTotal(s), 10);
  assert.deepStrictEqual(Share.staffStatus(s), { have: 10, need: 10, short: 0, over: 0, ok: true });
  assert.strictEqual(Share.staffTotalLabel(s), '10/10');
  const 모자람 = { needStaff: 10, days: [{ date: '2026-09-27', staff: ['가', '나'] }] };
  assert.deepStrictEqual(Share.staffStatus(모자람), { have: 2, need: 10, short: 8, over: 0, ok: false });
  const 넘침 = { needStaff: 2, days: [{ date: '2026-09-27', staff: ['가', '나', '다'] }] };
  assert.deepStrictEqual(Share.staffStatus(넘침), { have: 3, need: 2, short: 0, over: 1, ok: true });
  const 미정 = { days: [{ date: '2026-09-28', staff: ['가'] }, { date: '2026-09-29', staff: [] }] };
  assert.deepStrictEqual(Share.staffStatus(미정), { have: 1, need: 0, short: 0, over: 0, ok: true });
  assert.strictEqual(Share.staffTotalLabel(미정), '1명');
  assert.strictEqual(Share.staffTotalLabel({ days: [{ date: '', staff: [] }] }), '미배정');
});
test('staffCountLabel: 그날 사람 수만 (날마다 필요 인원을 따로 정하지 않는다)', () => {
  const s = { needStaff: 10, days: [{ date: '2026-09-28', staff: ['가', '나'] }, { date: '2026-09-29', staff: [] }] };
  assert.strictEqual(Share.staffCountLabel(s, 0), '2명');
  assert.strictEqual(Share.staffCountLabel(s, 1), '미배정');
  assert.strictEqual(Share.dayStaffCount(s, 0), 2);
});
test('isReady: 다 더한 인원이 필요 인원을 채워야 준비 완료', () => {
  const base = { filmStage: 3, films: [], supplies: [], needStaff: 3 };
  assert.ok(Share.isReady(Object.assign({}, base, { days: [{ date: '2026-09-28', staff: ['가', '나'] }, { date: '2026-09-29', staff: ['다'] }] })), '2+1=3');
  assert.ok(!Share.isReady(Object.assign({}, base, { days: [{ date: '2026-09-28', staff: ['가'] }, { date: '2026-09-29', staff: ['나'] }] })), '1+1=2 라 1명 모자람');
  assert.ok(Share.isReady(Object.assign({}, base, { needStaff: 0, days: [{ date: '2026-09-28', staff: ['가'] }, { date: '2026-09-29', staff: [] }] })), '필요 인원 미정이면 한 명이라도 있으면 됨');
});
test('staffLine / staffShortLine: 필요 인원을 정하면 공유 문구에도 나간다', () => {
  const s = { needStaff: 3, days: [{ date: '2026-09-28', staff: ['서영호', '염문철', '문승규'] }, { date: '2026-09-29', staff: ['서영호'] }] };
  assert.strictEqual(Share.staffLine(s), '👤 필요 3명 — 9/28 서영호·염문철·문승규 / 9/29 서영호');
  assert.strictEqual(Share.staffShortLine(s), '', '3명 + 1명 = 4명이라 필요 3명을 넘겼다');
  assert.strictEqual(Share.staffShortLine({ needStaff: 10, days: [{ date: '2026-09-28', staff: ['가', '나'] }] }),
    '⚠ 인원 부족: 10명 중 2명 (8명 더 필요)');
  assert.strictEqual(Share.staffLine({ needStaff: 3, days: [{ date: '2026-09-28', staff: [] }] }), '👤 필요 3명 — 아직 미배정');
  assert.strictEqual(Share.staffShortLine({ days: [{ date: '2026-09-28', staff: [] }] }), '', '필요 인원 미정이면 경고 없음');
  const one = { needStaff: 2, days: [{ date: '2026-09-28', staff: ['서영호', '염문철'] }] };
  assert.strictEqual(Share.staffLine(one), '👤 필요 2명 — 서영호·염문철');
  assert.strictEqual(Share.staffShortLine(one), '');
});
test('buildShare: 인원 줄 다음에 부족 경고 줄', () => {
  const s = Object.assign(full(), { needStaff: 3, days: [{ date: '2026-08-18', staff: ['김기사'] }] });
  const lines = Share.buildShare(s, ['name', 'date', 'pwLobby']).split('\n\n');
  assert.strictEqual(lines[1], '👤 필요 3명 — 김기사');
  assert.strictEqual(lines[2], '⚠ 인원 부족: 3명 중 1명 (2명 더 필요)');
  assert.strictEqual(lines[3], '공동현관비번: 0000*');
});

// ---------- 날짜별 건수 · 이어진 날 묶기 (2026-09-23 일정 화면) ----------
const siteOn = (id, dates, extra) => Object.assign(blank(), {
  id: id, createdAt: 1, date: dates[0],
  days: dates.map((d) => ({ date: d, staff: [] }))
}, extra || {});

test('dateCounts: 날짜마다 현장 수를 센다 (여러 날 현장은 날마다 1건)', () => {
  const c = Share.dateCounts([
    siteOn('a', ['2026-09-28', '2026-09-29']),
    siteOn('b', ['2026-09-28'])
  ]);
  assert.deepStrictEqual(c, { '2026-09-28': 2, '2026-09-29': 1 });
});
test('dateCounts: 날짜가 없거나 엉터리면 안 센다', () => {
  assert.deepStrictEqual(Share.dateCounts([siteOn('a', ['', '2026-02-30', '헛것'])]), {});
  assert.deepStrictEqual(Share.dateCounts([]), {});
  assert.deepStrictEqual(Share.dateCounts(null), {});
});

test('siteSchedule: 떨어진 날도 한 현장이면 한 덩어리 (일차 번호 유지)', () => {
  const r = Share.siteSchedule(siteOn('a', ['2026-09-28', '2026-09-29', '2026-10-07']), '2026-09-23');
  assert.deepStrictEqual(r.dates, ['2026-09-28', '2026-09-29', '2026-10-07']);
  assert.deepStrictEqual(r.dayIndexes, [0, 1, 2]);
  assert.strictEqual(r.start, '2026-09-28');
  assert.strictEqual(r.end, '2026-10-07');
  assert.strictEqual(r.dayCount, 3);
  assert.strictEqual(r.이어짐, false, '10/7 이 떨어져 있으니 연속이 아니다');
});
test('siteSchedule: 하루도 안 건너뛰면 이어짐', () => {
  assert.strictEqual(Share.siteSchedule(siteOn('a', ['2026-09-28', '2026-09-29']), '2026-09-23').이어짐, true);
  assert.strictEqual(Share.siteSchedule(siteOn('a', ['2026-09-30', '2026-10-01']), '2026-09-23').이어짐, true, '달을 넘겨도 이어짐');
  assert.strictEqual(Share.siteSchedule(siteOn('a', ['2026-09-28']), '2026-09-23').이어짐, true, '하루짜리도 이어짐');
});
test('siteSchedule: next 는 오늘 이후로 남은 첫 날, 다 지났으면 빈 값', () => {
  assert.strictEqual(Share.siteSchedule(siteOn('a', ['2026-09-17', '2026-10-07']), '2026-09-23').next, '2026-10-07');
  assert.strictEqual(Share.siteSchedule(siteOn('a', ['2026-09-23']), '2026-09-23').next, '2026-09-23', '오늘도 남은 날');
  assert.strictEqual(Share.siteSchedule(siteOn('a', ['2026-09-17', '2026-09-18']), '2026-09-23').next, '');
});
test('siteSchedule: 날짜를 거꾸로 넣어도 날짜순, 날짜 없으면 null', () => {
  const r = Share.siteSchedule(siteOn('a', ['2026-09-29', '2026-09-28']), '2026-09-23');
  assert.deepStrictEqual(r.dates, ['2026-09-28', '2026-09-29']);
  assert.deepStrictEqual(r.dayIndexes, [1, 0]);
  assert.strictEqual(Share.siteSchedule(blank(), '2026-09-23'), null);
});

test('scheduleSites: 떨어진 날이 있어도 현장 하나는 카드 하나', () => {
  const g = Share.scheduleSites([siteOn('a', ['2026-09-28', '2026-09-29', '2026-10-07'])], '2026-09-23', 30);
  assert.strictEqual(g.runs.length, 1, '두 장으로 쪼개지 않는다');
  assert.deepStrictEqual(g.runs[0].dates.length, 3);
  assert.strictEqual(g.past.length, 0);
  assert.strictEqual(g.later.length, 0);
});
test('scheduleSites: 지난 날이 섞여 있어도 남은 날이 있으면 목록에 남는다', () => {
  const g = Share.scheduleSites([siteOn('a', ['2026-09-17', '2026-10-07'])], '2026-09-23', 30);
  assert.deepStrictEqual(g.runs.map((r) => r.site.id), ['a']);
  assert.strictEqual(g.pastCount, 0, '한 현장을 지난/앞으로 로 갈라 세지 않는다');
});
test('scheduleSites: 모든 날이 지나야 past, 건수는 날 수로', () => {
  const g = Share.scheduleSites([siteOn('p', ['2026-09-17', '2026-09-18'])], '2026-09-23', 30);
  assert.deepStrictEqual(g.past.map((r) => r.site.id), ['p']);
  assert.strictEqual(g.pastCount, 2);
});
test('scheduleSites: 남은 첫 날이 창 뒤면 later', () => {
  const inWin = Share.scheduleSites([siteOn('a', ['2026-10-22'])], '2026-09-23', 30);
  assert.strictEqual(inWin.runs.length, 1, '10/22 는 30일 창 안');
  const out = Share.scheduleSites([siteOn('a', ['2026-11-05'])], '2026-09-23', 30);
  assert.strictEqual(out.runs.length, 0);
  assert.strictEqual(out.laterCount, 1);
});
test('scheduleSites: 남은 첫 날 순으로 줄 세운다 (할 일 순서)', () => {
  const g = Share.scheduleSites([
    siteOn('늦음', ['2026-10-05']),
    siteOn('빠름', ['2026-09-28']),
    siteOn('지난날섞임', ['2026-09-10', '2026-10-01'])
  ], '2026-09-23', 30);
  assert.deepStrictEqual(g.runs.map((r) => r.site.id), ['빠름', '지난날섞임', '늦음']);
});
test('scheduleSites: past 는 최근 끝난 것이 먼저', () => {
  const g = Share.scheduleSites([
    siteOn('p1', ['2026-09-17']),
    siteOn('p2', ['2026-09-19'])
  ], '2026-09-23', 30);
  assert.deepStrictEqual(g.past.map((r) => r.site.id), ['p2', 'p1']);
});

// ---------- 현장 후기 (2026-09-27) ----------
test('normalizeReview: 빈 값·이상한 값은 빈 후기', () => {
  assert.deepStrictEqual(Share.normalizeReview(null), { answers: {}, tags: [] });
  assert.deepStrictEqual(Share.normalizeReview({ answers: 'x', tags: 'y' }), { answers: {}, tags: [] });
});

test('normalizeReview: 답은 문자열로, 태그는 앞뒤 공백·빈값·중복 빼고 5개까지', () => {
  const r = Share.normalizeReview({
    answers: { '시공후기': '좋았음', '개선사항': 3, '빈': null },
    tags: [' 도배시공후 ', '', '도배시공후', 'a', 'b', 'c', 'd', 'e']
  });
  assert.deepStrictEqual(r.answers, { '시공후기': '좋았음', '개선사항': '3', '빈': '' });
  assert.deepStrictEqual(r.tags, ['도배시공후', 'a', 'b', 'c', 'd']);
});

test('reviewHasContent: 공백뿐인 답은 없는 것, 태그만 있어도 있는 것', () => {
  assert.strictEqual(Share.reviewHasContent({ review: { answers: { q: '  ' }, tags: [] } }), false);
  assert.strictEqual(Share.reviewHasContent({ review: { answers: { q: '메모' }, tags: [] } }), true);
  assert.strictEqual(Share.reviewHasContent({ review: { answers: {}, tags: ['도배시공후'] } }), true);
  assert.strictEqual(Share.reviewHasContent({}), false);
});

test('reviewNeeded: 시공 날짜가 모두 지났고 후기가 비었을 때만', () => {
  const on = (dates, review) => ({ days: dates.map((d) => ({ date: d, staff: [] })), review });
  assert.strictEqual(Share.reviewNeeded(on(['2026-09-20', '2026-09-21']), '2026-09-27'), true);
  assert.strictEqual(Share.reviewNeeded(on(['2026-09-20', '2026-09-27']), '2026-09-27'), false);   // 오늘 작업 중
  assert.strictEqual(Share.reviewNeeded(on(['']), '2026-09-27'), false);                          // 날짜 미정
  assert.strictEqual(Share.reviewNeeded(on(['2026-09-20'], { answers: { q: '적음' }, tags: [] }), '2026-09-27'), false);
});

test('reviewQuestionsOf: 설정 질문 + 설정엔 없지만 답이 남은 질문', () => {
  const s = { review: { answers: { '옛 질문': '남은 답', '시공후기': '', '빈 옛 질문': ' ' }, tags: [] } };
  assert.deepStrictEqual(Share.reviewQuestionsOf(s, ['시공후기', '개선사항']), ['시공후기', '개선사항', '옛 질문']);
});

test('collectReviews: 후기 있는 현장만, 마지막 시공일 최신순, 날짜 없는 현장은 뒤', () => {
  const mk = (id, dates, answers, tags) => ({ id, days: dates.map((d) => ({ date: d, staff: [] })), review: { answers, tags: tags || [] } });
  const sites = [
    mk('a', ['2026-09-01'], { '개선사항': '퍼티 두껍게' }, ['도배시공후']),
    mk('b', ['2026-09-10', '2026-09-12'], { '시공후기': '깔끔' }, ['바닥시공후']),
    mk('c', ['2026-09-20'], {}, []),                        // 후기 없음 → 빠짐
    mk('d', [''], { '개선사항': '날짜 없음' }, ['도배시공후'])
  ];
  const all = Share.collectReviews(sites, {});
  assert.deepStrictEqual(all.map((x) => x.site.id), ['b', 'a', 'd']);
  assert.strictEqual(all[0].lastDate, '2026-09-12');
  assert.deepStrictEqual(all[0].items, [{ q: '시공후기', a: '깔끔' }]);
});

test('collectReviews: 태그·질문으로 거르면 그 질문 답만 남고, 답 없는 현장은 빠진다', () => {
  const mk = (id, d, answers, tags) => ({ id, days: [{ date: d, staff: [] }], review: { answers, tags } });
  const sites = [
    mk('a', '2026-09-01', { '개선사항': '퍼티', '시공후기': '좋음' }, ['도배시공후']),
    mk('b', '2026-09-02', { '시공후기': '보통' }, ['도배시공후']),
    mk('c', '2026-09-03', { '개선사항': '문틀' }, ['바닥시공후'])
  ];
  const r = Share.collectReviews(sites, { tag: '도배시공후', question: '개선사항' });
  assert.deepStrictEqual(r.map((x) => x.site.id), ['a']);
  assert.deepStrictEqual(r[0].items, [{ q: '개선사항', a: '퍼티' }]);
  assert.deepStrictEqual(Share.collectReviews(sites, { tag: '도배시공후' }).map((x) => x.site.id), ['b', 'a']);
});

test('공휴일·일요일은 빨간 날, 토요일·평일은 아니다', () => {
  assert.strictEqual(Share.dayLabel('2026-10-08'), '10/8(목)');
  assert.strictEqual(Share.isRedDay('2026-10-09'), true);   // 한글날
  assert.strictEqual(Share.holidayName('2026-10-09'), '한글날');
  assert.strictEqual(Share.isRedDay('2026-10-05'), true);   // 개천절(토) 대체
  assert.strictEqual(Share.isRedDay('2026-10-11'), true);   // 일요일
  assert.strictEqual(Share.holidayName('2026-10-11'), '');
  assert.strictEqual(Share.isRedDay('2026-10-10'), false);  // 토요일
  assert.strictEqual(Share.isRedDay('2026-10-08'), false);
  assert.strictEqual(Share.isRedDay(''), false);
});

console.log('기사 정보 (경력·페이·사는곳·메모)');
const 풀명부 = { '서영호': { phone: '010-1111-2222', car: '12가3456', career: '샤시 전문 10년', pay: '일 28만 비밀페이', home: '부천 중동 비밀동네', memo: '지각 잦음 비밀메모' } };   // pay 는 예전처럼 글자로 적힌 값 — 숫자만 읽힌다
test('personOf: 칸을 모두 돌려주고 없는 칸은 빈 문자열', () => {
  assert.deepStrictEqual(Share.personOf(풀명부, '서영호'),
    { name: '서영호', phone: '010-1111-2222', car: '12가3456', career: '샤시 전문 10년', pay: '28', home: '부천 중동 비밀동네', memo: '지각 잦음 비밀메모', grade: '', photo: '', bank: '', account: '' });
  assert.deepStrictEqual(Share.personOf({}, '없는사람'),
    { name: '없는사람', phone: '', car: '', career: '', pay: '', home: '', memo: '', grade: '', photo: '', bank: '', account: '' });
});
test('mergePerson: 일부 칸만 바꿔도 나머지는 그대로, 원본은 안 바뀐다', () => {
  const 다음 = Share.mergePerson(풀명부, '서영호', { phone: '010-9999-0000' });
  assert.strictEqual(다음['서영호'].phone, '010-9999-0000');
  assert.strictEqual(다음['서영호'].pay, '28', '글자로 적힌 예전 페이는 숫자만 남는다');
  assert.strictEqual(다음['서영호'].memo, '지각 잦음 비밀메모');
  assert.strictEqual(풀명부['서영호'].phone, '010-1111-2222');
});
test('mergePerson: 앞뒤 공백을 지우고, 모르는 칸은 무시하며, 새 이름도 만든다', () => {
  const 다음 = Share.mergePerson({}, '염문철', { career: '  3년  ', 이상한칸: 'x', phone: '010-3333-4444' });
  assert.deepStrictEqual(다음['염문철'], { phone: '010-3333-4444', car: '', career: '3년', pay: '', home: '', memo: '', grade: '', photo: '', bank: '', account: '' });
});
test('mergePerson: 모든 칸이 비면 그 이름을 지운다 (사진 id 포함)', () => {
  const 시작 = { '염문철': { phone: '010', car: '', career: '', pay: '', home: '', memo: '' }, '서영호': { phone: '1' } };
  const 다음 = Share.mergePerson(시작, '염문철', { phone: '' });
  assert.ok(!('염문철' in 다음));
  assert.ok('서영호' in 다음);
});
test('카톡 복사 문구에는 전화·차량 말고 경력·페이·사는곳·메모가 절대 안 나간다', () => {
  const s = 현장();
  const 문구들 = [
    Share.buildWorkerContacts(s, 풀명부, '2026-09-24'),
    Share.buildCarList(s, 풀명부, '2026-09-24'),
  ];
  const a = as현장();
  문구들.push(Share.buildServiceVisit(a, a.services[0], 풀명부), Share.buildServiceCars(a, a.services[0], 풀명부));
  문구들.forEach((t) => {
    assert.ok(t.length > 0);
    ['비밀페이', '비밀동네', '비밀메모', '샤시 전문'].forEach((w) => assert.ok(!t.includes(w), w + ' 가 문구에 들어감: ' + t));
  });
  assert.ok(문구들[0].includes('010-1111-2222'));   // 전화는 그대로 나간다
});

console.log('기사 등급 (A·B·C·F)');
test('PERSON_GRADES 는 A·B·C·F', () => {
  assert.deepStrictEqual(Share.PERSON_GRADES, ['A', 'B', 'C', 'F']);
});
test('payOf: 8~30 숫자만, 글자로 적은 예전 값은 숫자만 남기고, 벗어나면 미정', () => {
  assert.strictEqual(Share.payOf('23'), '23');
  assert.strictEqual(Share.payOf(23), '23');
  assert.strictEqual(Share.payOf('일 28만 식대포함'), '28');
  assert.strictEqual(Share.payOf('8'), '8');
  assert.strictEqual(Share.payOf('30'), '30');
  assert.strictEqual(Share.payOf('7'), '', '8 아래는 미정');
  assert.strictEqual(Share.payOf('31'), '', '30 위는 미정');
  assert.strictEqual(Share.payOf('일당 150000'), '', '원 단위로 적힌 값은 미정');
  assert.strictEqual(Share.payOf(''), '');
  assert.strictEqual(Share.payOf('식대포함'), '');
});
test('mergePerson: 페이는 숫자만 저장된다', () => {
  let p = Share.mergePerson({}, '염문철', { pay: '일 23만 식대포함' });
  assert.strictEqual(p['염문철'].pay, '23');
  p = Share.mergePerson(p, '염문철', { pay: '' });
  assert.strictEqual(Share.personOf(p, '염문철').pay, '');
});
test('mergePerson: 사진 id 칸은 그대로 오가고, 사진만 남아도 이름이 유지된다', () => {
  let p = Share.mergePerson({}, '염문철', { photo: 'p_abc' });
  assert.strictEqual(Share.personOf(p, '염문철').photo, 'p_abc');
  p = Share.mergePerson(p, '염문철', { phone: '010-1111-2222' });
  assert.strictEqual(Share.personOf(p, '염문철').photo, 'p_abc', '다른 칸을 고쳐도 사진은 그대로');
  p = Share.mergePerson(p, '염문철', { photo: '' });
  assert.strictEqual(Share.personOf(p, '염문철').photo, '', '사진만 지우기');
});
test('mergePerson: 등급은 A·B·C·F 만, 다른 값은 무시하고 기존 값을 유지', () => {
  let p = Share.mergePerson({}, '염문철', { grade: 'B' });
  assert.strictEqual(p['염문철'].grade, 'B');
  p = Share.mergePerson(p, '염문철', { grade: 'D' });
  assert.strictEqual(p['염문철'].grade, 'B');
  p = Share.mergePerson(p, '염문철', { grade: '' });   // 미정으로 되돌리기
  assert.ok(!('염문철' in p), '등급만 있던 사람이 미정이 되면 칸이 모두 빈다');
});
test('등급만 적은 사람도 지워지지 않는다', () => {
  const p = Share.mergePerson({}, '서영호', { grade: 'A' });
  assert.strictEqual(Share.personOf(p, '서영호').grade, 'A');
});
test('카톡 복사 문구에 등급은 안 나간다', () => {
  const 명부 = { '서영호': { phone: '010-1111-2222', car: '12가3456', grade: 'F' } };
  const t = Share.buildWorkerContacts(현장(), 명부, '2026-09-24');
  assert.ok(t.includes('010-1111-2222'));
  assert.ok(!t.includes('등급') && !/\bF\b/.test(t), t);
});

test('navAddress: 내비용 — 호수·평형은 빼고 아파트 이름과 동까지', () => {
  assert.strictEqual(Share.navAddress({ name: '군포 우륵아파트 704동 606호 30평' }), '군포 우륵아파트 704동');
  assert.strictEqual(Share.navAddress({ name: '군포 세종아파트', unit: '645동 601호' }), '군포 세종아파트 645동');
  assert.strictEqual(Share.navAddress({ name: '성남 포스테크노 b104호' }), '성남 포스테크노 b104호');   // 상가 호수는 그대로
  assert.strictEqual(Share.navAddress({ name: '호반베르디움 3호선' }), '호반베르디움 3호선');
  assert.strictEqual(Share.navAddress({ name: '아무개', address: '경기 군포시 산본로 123' }), '경기 군포시 산본로 123');
  assert.strictEqual(Share.navAddress({ name: '' }), '');
});


test('하루 수익: 만원 표시·입력 읽기·합계', () => {
  assert.deepStrictEqual([400000, 425000, 85000, -50000, 3000].map(Share.manwon), ['40만', '42.5만', '8.5만', '-5만', '3천']);
  assert.deepStrictEqual(['40', '40만', '42.5', '425000', '-5', '40만원', '1,200,000', 'abc'].map(Share.parseManwon),
    [400000, 400000, 425000, 425000, -50000, 400000, 1200000, 0]);
  const inc = Share.normalizeIncome({ '2026-10-01': [{ id: 'a', amt: 400000 }, { amt: 0 }], '2026-10-02': [{ amt: 250000 }, { amt: -50000 }], 'x': [{ amt: 1 }] });
  assert.strictEqual(Share.incomeOfDay(inc, '2026-10-02'), 200000);
  assert.deepStrictEqual(Share.incomeOfMonth(inc, '2026-10'), { total: 600000, days: 2 });
  assert.strictEqual(Share.wonText(1234567), '1,234,567원');
  assert.strictEqual(Share.incomeRunning(inc, '2026-10-01'), 400000);
  assert.strictEqual(Share.incomeRunning(inc, '2026-10-02'), 600000);
  assert.strictEqual(Share.incomeRunning(inc, '2026-11-01'), 0);
});

console.log('거래처 탭 색');
test('tabColorOf: 0~7 만, 그 밖이면 -1(기본)', () => {
  assert.strictEqual(Share.TAB_COLORS, 8);
  assert.strictEqual(Share.tabColorOf({ tabColor: 0 }), 0);
  assert.strictEqual(Share.tabColorOf({ tabColor: 7 }), 7);
  assert.strictEqual(Share.tabColorOf({ tabColor: '3' }), 3);
  assert.strictEqual(Share.tabColorOf({}), -1);
  assert.strictEqual(Share.tabColorOf({ tabColor: -1 }), -1);
  assert.strictEqual(Share.tabColorOf({ tabColor: 8 }), -1);
  assert.strictEqual(Share.tabColorOf({ tabColor: '파랑' }), -1);
  assert.strictEqual(Share.tabColorOf(null), -1);
});

console.log('필름 거래처 (주문처)');
test('filmVendors: 이름 없는 건 빼고, 담당자는 이름이나 번호가 있는 줄만', () => {
  const vs = Share.filmVendors({ filmVendors: [
    { name: '한솔', people: [{ name: '김부장', phone: '010-1' }, { name: '', phone: '' }, { name: '이과장', phone: '' }] },
    { name: '', people: [] },
    { name: '레놀릿' },
  ] });
  assert.deepStrictEqual(vs.map(v => v.name), ['한솔', '레놀릿']);
  assert.deepStrictEqual(vs[0].people, [{ name: '김부장', phone: '010-1' }, { name: '이과장', phone: '' }]);
  assert.deepStrictEqual(vs[1].people, [], '담당자 칸이 없어도 거래처는 남는다');
  assert.ok(vs[0].id && vs[1].id, 'id 는 없으면 만들어 준다');
});
test('vendorForSite: 필름명에 거래처 이름이 들어 있으면 그 거래처 (띄어쓰기·대소문자 무시)', () => {
  const vs = Share.filmVendors({ filmVendors: [{ name: '한솔' }, { name: '레놀릿' }] });
  assert.strictEqual(Share.vendorForSite({ films: [{ code: '한솔 콘크리트화이트' }] }, vs).name, '한솔');
  assert.strictEqual(Share.vendorForSite({ films: [{ code: 'ps170' }, { code: '레 놀릿 CW' }] }, vs).name, '레놀릿');
  assert.strictEqual(Share.vendorForSite({ films: [{ code: 'ps170' }] }, vs), null);
  assert.strictEqual(Share.vendorForSite({ films: [] }, vs), null);
});

test('기사접속 링크: 현장업무 연결된 현장만, 관리자 앱과 같은 주소, 체크하면 공유 문구 맨 끝에 빈 줄 두 개 띄워서 (2026-10-22)', () => {
  const site = { name: '학익동 동아풍림apt 103동 1702호', adminId: 'recABC123', pwLobby: '1702열쇠 8458종' };
  const url = Share.workerLink(site);
  const n = Buffer.from('학익동 동아풍림apt 103동 1702호', 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.strictEqual(url, 'https://songil.netlify.app/w/recABC123?n=' + n);
  assert.strictEqual(Share.workerLink({ name: 'x' }), '');
  assert.strictEqual(Share.isEmpty(site, Share.WORKER_KEY), false);
  assert.strictEqual(Share.isEmpty({ name: 'x' }, Share.WORKER_KEY), true);
  const t = Share.buildShare(site, ['pwLobby', 'workerLink']);
  assert.strictEqual(t, '[학익동 동아풍림apt 103동 1702호]\n\n공동현관비번: 1702열쇠 8458종\n\n\n🔗 기사접속: ' + url);
  assert.ok(Share.buildShare(site, ['pwLobby']).indexOf('기사접속') < 0, '체크 안 하면 안 나간다');
});

test('personHistory: 첫 작업부터 N일차(같은 날 두 현장은 하루), 경과일, 혼자·함께, 이후 AS, 예정 (2026-10-23)', () => {
  const sites = [
    { id: 'a', name: '학익동', days: [{ date: '2026-10-20', staff: ['윤인재', '김정헌'] }, { date: '2026-10-21', staff: ['윤 인재'] }], services: [{ kind: 'AS', date: '2026-10-25', staff: ['김정헌'] }] },
    { id: 'b', name: '소사', days: [{ date: '2026-10-21', staff: ['윤인재', '안광윤'] }, { date: '2026-10-24', staff: ['윤인재'] }], services: [{ kind: 'AS', date: '2026-10-22', staff: ['윤인재'] }] },
    { id: 'c', name: '남의 현장', days: [{ date: '2026-10-21', staff: ['김정헌'] }] },
  ];
  const h = Share.personHistory(sites, '윤인재', '2026-10-23');
  assert.strictEqual(h.first, '2026-10-20');
  assert.strictEqual(h.workDays, 3, '20·21·22 — 21일은 두 현장이어도 하루');
  assert.strictEqual(h.elapsed, 4);
  assert.strictEqual(h.sites, 2);
  assert.strictEqual(h.asSites, 2, '두 현장 모두 시공 뒤 AS 가 잡혀 있다');
  assert.deepStrictEqual(h.past.map(e => [e.date, e.site.id, e.kind, e.workDayNo]),
    [['2026-10-22', 'b', 'AS', 3], ['2026-10-21', 'a', '시공', 2], ['2026-10-21', 'b', '시공', 2], ['2026-10-20', 'a', '시공', 1]]);
  assert.deepStrictEqual(h.past[1].with, [], '혼자 맡은 날');
  assert.deepStrictEqual(h.upcoming.map(e => e.date), ['2026-10-24']);
  assert.deepStrictEqual(h.partners.map(p => p.name + p.days), ['김정헌1', '안광윤1']);
  assert.strictEqual(h.weeks.length, 8);
  assert.strictEqual(h.weeks[7].count, 3);
  assert.strictEqual(Share.personHistory(sites, '없는사람', '2026-10-23').workDays, 0);
});

test('workerExperience: 품목별(구역 떼고 묶음, 펼치면 현장별 줄)·현장별(이 앱 현장 날짜·이름, 기록 없는 현장도), 뒷정리는 뺀다 (2026-10-24)', () => {
  const T = (o) => Object.assign({ 현장ID: 'A1', 현장명: '관리자 이름', 시공일자: '2026-10-20', 뒷정리: false, 밑작업: false, 시공: false, 밑작업완료: false, 시공완료: false }, o);
  const tasks = [
    T({ 품목: '방2샤시 2', 밑작업: true, 밑작업완료: true }),
    T({ 품목: '방1샤시', 밑작업: true }),
    T({ 품목: '거실화장실문', 현장ID: 'A2', 현장명: '송도', 시공일자: '2026-10-08', 시공: true, 시공완료: true }),
    T({ 품목: '현장세팅', 뒷정리: true, 시공: true }),
  ];
  const sites = [
    { id: 's1', name: '학익동 1702호', adminId: 'A1', days: [{ date: '2026-10-19', staff: ['김정헌'] }, { date: '2026-10-21', staff: ['윤 인재'] }] },
    { id: 's9', name: '연결 안 한 현장', days: [{ date: '2026-10-15', staff: ['윤인재'] }] },
    { id: 's8', name: '남의 현장', days: [{ date: '2026-10-15', staff: ['김정헌'] }] },
  ];
  const ex = Share.workerExperience(tasks, sites, '윤인재');
  assert.deepStrictEqual(ex.kinds.map(k => [k.name, k.밑, k.밑완료, k.시, k.rows.length]), [['샤시', 2, 1, 0, 2], ['화장실문', 0, 0, 1, 1]]);
  assert.deepStrictEqual(ex.kinds[0].rows.map(r => [r.현장명, r.date, r.품목]), [['학익동 1702호', '2026-10-21', '방1샤시'], ['학익동 1702호', '2026-10-21', '방2샤시 2']]);
  assert.deepStrictEqual(ex.sites.map(s => [s.현장명, s.date, s.items.length, s.noAdmin, s.cleanup]),
    [['학익동 1702호', '2026-10-21', 2, false, 1], ['연결 안 한 현장', '2026-10-15', 0, true, 0], ['송도', '2026-10-08', 1, false, 0]]);
  assert.strictEqual(ex.sites[0].siteId, 's1');
  // 현장업무를 안 이었어도 이름이 같으면 한 현장으로
  const ex2 = Share.workerExperience([T({ 품목: '방1샤시', 현장ID: 'Z9', 현장명: '연결 안 한 현장', 밑작업: true })], sites, '윤인재');
  assert.deepStrictEqual(ex2.sites.map(s => [s.현장명, s.siteId, s.date, s.items.length]), [['학익동 1702호', 's1', '2026-10-21', 0], ['연결 안 한 현장', 's9', '2026-10-15', 1]]);
});

test('filmOrderLate: 시공 첫날 2일 전부터 주문 단계(2) 전이면 빨간불, 첫날 지나도 계속 (2026-10-24)', () => {
  const T = '2026-10-24';
  assert.strictEqual(Share.filmOrderLate({ date: '2026-10-27', filmStage: 1 }, T), false, '3일 전은 아직');
  assert.strictEqual(Share.filmOrderLate({ date: '2026-10-26', filmStage: 1 }, T), true, '2일 전');
  assert.strictEqual(Share.filmOrderLate({ date: '2026-10-26', filmStage: 0 }, T), true);
  assert.strictEqual(Share.filmOrderLate({ date: '2026-10-26', filmStage: 2 }, T), false, '주문했으면 끔');
  assert.strictEqual(Share.filmOrderLate({ date: '2026-10-20', filmStage: 1 }, T), true, '시작했는데 아직');
  assert.strictEqual(Share.filmOrderLate({ date: '', filmStage: 0 }, T), false);
});

test('인원 고르기: 초성·글자 검색, 가나다 묶음, 자주 6명, 그날 다른 현장 (2026-10-24)', () => {
  assert.strictEqual(Share.choseong('윤인재 A'), 'ㅇㅇㅈ A');
  assert.deepStrictEqual(Share.nameMatch('윤인재', 'ㅇㅇㅈ'), [0, 3]);
  assert.deepStrictEqual(Share.nameMatch('안광윤', '윤'), [2, 1]);
  assert.strictEqual(Share.nameMatch('김동진', 'ㅇㅇ'), null);
  assert.deepStrictEqual(Share.nameMatch('Tom', 'to'), [0, 2]);
  assert.strictEqual(Share.nameInitial('쌍용'), 'ㅅ');
  assert.strictEqual(Share.nameInitial('Tom'), '기타');
  const g = Share.staffPickGroups(['서영호', '김정헌', '윤인재', '권윤범', '송세준', 'Tom', '윤인재'], { 윤인재: 12, 김정헌: 10, 서영호: 10 }, 2);
  assert.deepStrictEqual(g.fav, [{ name: '윤인재', n: 12 }, { name: '김정헌', n: 10 }], '횟수 같으면 가나다');
  assert.deepStrictEqual(g.groups, [{ ini: 'ㄱ', names: ['권윤범'] }, { ini: 'ㅅ', names: ['서영호', '송세준'] }, { ini: '기타', names: ['Tom'] }]);
  const sites = [
    { id: 'a', date: '2026-10-20', days: [{ date: '2026-10-20', staff: ['윤인재'] }, { date: '2026-10-27', staff: ['윤인재', '김정헌'] }] },
    { id: 'b', date: '2026-08-01', days: [{ date: '2026-08-01', staff: ['윤인재'] }], services: [{ id: 'v', date: '2026-10-27', staff: ['서영호'] }] },
  ];
  assert.deepStrictEqual(Share.staffFrequency(sites, '2026-10-24', 30), { 윤인재: 2, 김정헌: 1, 서영호: 1 });
  assert.deepStrictEqual(Share.busyElsewhere(sites, '2026-10-27', 'a'), ['서영호'], '자기 현장은 빼고 AS 는 넣는다');
  assert.deepStrictEqual(Share.busyElsewhere(sites, '2026-10-27', 'b'), ['윤인재', '김정헌', '서영호']);
});

test('작업시간: 공지 확인 → 완료 간격, 점심 12~1시 뺌, 연달아 완료는 나눔, 시작 기록 없으면 첫 품목은 못 잼 (2026-10-24)', () => {
  const T = (h, m, d = '2026-10-23') => new Date(Date.parse(d + 'T00:00:00Z') + ((h - 9) * 60 + m) * 60000).toISOString();
  const tasks = [
    { 현장ID: 'A', 품목: '방2샤시', 밑작업: true, 밑작업완료시각: T(10, 5) },
    { 현장ID: 'A', 품목: '방3샤시', 밑작업: true, 밑작업완료시각: T(11, 20) },
    { 현장ID: 'A', 품목: '안방문+틀', 밑작업: true, 밑작업완료시각: T(13, 40) },
    { 현장ID: 'A', 품목: '방1문+틀', 밑작업: true, 밑작업완료시각: T(15, 0) },
    { 현장ID: 'A', 품목: '방2문+틀', 밑작업: true, 밑작업완료시각: T(15, 2) },
    { 현장ID: 'A', 품목: '현장정리', 뒷정리: true, 시공: true, 시공완료시각: T(15, 30) },
    { 현장ID: 'A', 품목: '방4샤시', 밑작업: true, 밑작업완료시각: T(9, 30, '2026-10-24') },
  ];
  assert.deepStrictEqual(Share.workDurations(tasks, { A: ['2026-10-23 08:52', '2026-10-24 09:00'] }),
    { '0|밑작업': 73, '1|밑작업': 75, '2|밑작업': 80, '3|밑작업': 41, '4|밑작업': 41, '6|밑작업': 30 });
  assert.deepStrictEqual(Share.workDurations(tasks, {}), { '1|밑작업': 75, '2|밑작업': 80, '3|밑작업': 41, '4|밑작업': 41 });
});
test('작업시간 묶음: 샤시는 종류·면별 1m당, 문+틀은 1개당, 추세는 첫 3번 → 최근 3번', () => {
  assert.deepStrictEqual(Share.timeTrend([40, 38, 36, 30, 28, 26]), { avg: 33, n: 6, first: 38, last: 28, k: 3 });
  assert.deepStrictEqual(Share.timeTrend([20, 30]), { avg: 25, n: 2 });
  assert.strictEqual(Share.timeTrend([]), null);
  const T = (d, h, m) => new Date(Date.parse(d + 'T00:00:00Z') + ((h - 9) * 60 + m) * 60000).toISOString();
  const tasks = [
    { 현장ID: 'A', 현장명: '소사역', 시공일자: '2026-10-23', 품목: '방2샤시', 밑작업: true, 밑작업완료: true, 밑작업완료시각: T('2026-10-23', 10, 0), 샤시종류: '이중창', 시공면: '앞뒤', 길이m: 2.5 },
    { 현장ID: 'A', 현장명: '소사역', 시공일자: '2026-10-23', 품목: '방3샤시', 밑작업: true, 밑작업완료: true, 밑작업완료시각: T('2026-10-23', 11, 0) },
    { 현장ID: 'A', 현장명: '소사역', 시공일자: '2026-10-23', 품목: '안방문+틀', 밑작업: true, 밑작업완료: true, 밑작업완료시각: T('2026-10-23', 11, 50) },
  ];
  const ex = Share.workerExperience(tasks, [], '윤인재', { A: ['2026-10-23 09:00'] });
  const sash = ex.kinds.find(k => k.name === '샤시');
  assert.deepStrictEqual(sash.times.map(g => [g.label, g.unit, g.rows.map(r => r.per)]), [['이중창 앞뒤', 'm', [24]], ['종류 모름', 'm', [null]]]);
  const door = ex.kinds.find(k => k.name === '문+틀');
  assert.deepStrictEqual(door.times.map(g => [g.label, g.rows.map(r => r.per)]), [['1개당', [50]]]);
  assert.deepStrictEqual(ex.kinds.find(k => k.name === '샤시').rows.find(r => r.품목 === '방3샤시').밑분, 60);
  // 측정 필요없음: 시간은 재도 통계(1m당)에서는 뺀다
  const ex2 = Share.workerExperience(tasks.map((t, i) => i === 0 ? Object.assign({}, t, { 측정제외: true }) : t), [], '윤인재', { A: ['2026-10-23 09:00'] });
  const g2 = ex2.kinds.find(k => k.name === '샤시').times.find(g => g.label === '이중창 앞뒤');
  assert.deepStrictEqual([g2.rows[0].per, g2.rows[0].측정제외, g2.trend], [null, true, null]);
});

test('업체 확인 질문 (2026-11-01): 기본 3개, {날짜} 바꾸기, 이상한 줄 버림, 답 읽기', () => {
  const def = Share.normalizeChecks();
  assert.deepStrictEqual(def.map((c) => [c.id, c.ok]), [['door', false], ['overlap', false], ['xmark', true]]);
  assert.strictEqual(Share.checkText(def[1], { date: '2026-11-25' }), '11/25에 겹치는 다른 공정');
  assert.deepStrictEqual(Share.normalizeChecks([{ id: 'a', text: ' x ' }, { id: 'a', text: 'dup' }, { id: '', text: 'no id' }]), [{ id: 'a', text: 'x', ok: false, off: false, opts: [], free: true }]);
  // 📋 질문폼 보기 (11/13): 기본 질문은 기본 보기, 같은 보기·빈 보기는 버림, 8개까지
  assert.deepStrictEqual(def[0].opts, ['안 닿음', '닿음 → 목수님 조정', '아직 모름']);
  assert.deepStrictEqual(Share.normalizeChecks([{ id: 'b', text: 'y', opts: [' 네 ', '네', '', '1', '2', '3', '4', '5', '6', '7', '8'], free: false }])[0], { id: 'b', text: 'y', ok: false, off: false, opts: ['네', '1', '2', '3', '4', '5', '6', '7'], free: false });
  assert.strictEqual(Share.checkAnswer({ checks: { door: { v: '안 닿음' } } }, 'door'), '안 닿음');
  assert.strictEqual(Share.checkAnswer({}, 'door'), '');
  assert.strictEqual(Share.checkSkipped({ checks: {} }, 'xmark'), true, '11/13: 기본은 이 현장은 안 물음');
  assert.strictEqual(Share.checkSkipped({ askOn: { door: true } }, 'door'), false, '사장님이 풀어 준 것만 묻는다');
});

console.log('인원 모집 (2026-11-01)');
{
  // 가짜 팀원 — 번호는 지어낸 것
  const settings = {
    team: ['고정', '가A', '나B', '다C', '라D', '번호없음', '일당없음', '바쁨'],
    people: { 고정: { pay: '8', phone: '01000000001' }, 가A: { pay: '25', phone: '01000000002' }, 나B: { pay: '23', phone: '01000000003' },
      다C: { pay: '17', phone: '01000000004' }, 라D: { pay: '30', phone: '01000000005' }, 번호없음: { pay: '10' },
      일당없음: { phone: '01000000006' }, 바쁨: { pay: '9', phone: '01000000007' } },
    holds: {}
  };
  const picks = { recruitPick: ['가A', '나B', '다C', '라D', '번호없음', '일당없음', '바쁨', '명단밖'] };
  const cfg = Object.assign({}, settings, picks);
  const site = { id: 's1', days: [{ date: '2026-11-05', staff: ['고정'] }, { date: '2026-11-06', staff: [] }],
    dayPlan: { '2026-11-05': { need: 3 } } };
  const other = { id: 's2', days: [{ date: '2026-11-05', staff: ['바쁨'] }] };
  test('recruitPlan: 고른 사람만 고른 순서대로, 바쁜 사람·번호 없는 사람은 빠지고 페이는 안 따짐', () => {
    const p = Share.recruitPlan(site, '2026-11-05', [site, other], cfg);
    assert.strictEqual(p.slots, 2);
    assert.deepStrictEqual(p.queue.map((c) => c.name), ['가A', '나B', '다C', '라D', '일당없음']);
    assert.deepStrictEqual(p.first.map((c) => c.name), ['가A', '나B']);
  });
  test('recruitPlan: 아무도 안 고르면 보낼 사람 없음', () => {
    assert.deepStrictEqual(Share.recruitPlan(site, '2026-11-05', [site, other], settings).queue, []);
  });
  test('recruitPickOf: 현장에서 고른 명단이 먼저, 없으면 기본 명단, 팀원이 아니면 버림', () => {
    assert.deepStrictEqual(Share.recruitPickOf({ recruitOrder: ['다C', '없는사람', '가A'] }, cfg), ['다C', '가A']);
    assert.deepStrictEqual(Share.recruitPickOf({}, { team: ['가A', '나B'], recruitPick: ['나B'] }), ['나B']);
    assert.deepStrictEqual(Share.recruitPickOf(null, { team: ['가A'] }), []);
  });
  test('needStaffOf: 날짜별 필요 합계, 없으면 예전에 적어 둔 수', () => {
    const s = { days: [{ date: '2026-11-05', staff: [] }, { date: '2026-11-06', staff: [] }], needStaff: 9, dayPlan: { '2026-11-05': { need: 2 }, '2026-11-06': { need: 3 } } };
    assert.strictEqual(Share.needStaffOf(s), 5);
    assert.strictEqual(Share.needStaffOf({ days: s.days, needStaff: 9 }), 9);
    assert.strictEqual(Share.needStaffOf({ needStaff: 4 }), 4);
  });
  test('직접 구인: 문자에서 빠지고, 다 찰 때까지 자동 할 일로 남음', () => {
    const s = { id: 'sh', name: '현장', date: '2026-11-13', days: [{ date: '2026-11-13', staff: [] }, { date: '2026-11-14', staff: ['가A'] }],
      dayPlan: { '2026-11-13': { need: 2 }, '2026-11-14': { need: 2, selfHire: true } } };
    const m = Share.recruitMulti(s, ['2026-11-13', '2026-11-14'], [s], cfg);
    assert.deepStrictEqual(m.days.map((d) => d.iso), ['2026-11-13']);
    assert.strictEqual(Share.recruitShort(s), 2, '직접 구인 날은 문자로 구할 수에서 뺌');
    assert.deepStrictEqual(Share.selfHireLeft(s, '2026-11-06'), [{ iso: '2026-11-14', left: 1 }]);
    const ids = Share.autoTasks([s], '2026-11-06', {}, {}, {}).map((t) => t.id);
    assert.ok(ids.includes('auto:selfhire:sh:2026-11-14'), '며칠 전이어도 남음');
    const filled = Object.assign({}, s, { days: [s.days[0], { date: '2026-11-14', staff: ['가A', '나B'] }] });
    assert.deepStrictEqual(Share.selfHireLeft(filled, '2026-11-06'), []);
    assert.strictEqual(Share.reportItemDone({ id: 'selfhire:sh:2026-11-14', kind: 'selfhire', siteId: 'sh' }, '2026-11-06', [filled], {}, []), true, '다 차면 카드가 끝남');
    assert.strictEqual(Share.reportItemDone({ id: 'selfhire:sh:2026-11-14', kind: 'selfhire', siteId: 'sh' }, '2026-11-06', [s], {}, []), false);
    assert.deepStrictEqual(Share.selfHireLeft(s, '2026-11-15'), [], '시공일이 지나면 안 남음');
    const noNeed = { id: 'n', days: [{ date: '2026-11-14', staff: [] }], dayPlan: { '2026-11-14': { selfHire: true } } };
    assert.deepStrictEqual(Share.selfHireLeft(noNeed, '2026-11-06'), [{ iso: '2026-11-14', left: 1 }]);
  });
  test('인건비 예산: 현장에 하나, 20~300만 10만 단위, 합계는 참고', () => {
    assert.strictEqual(Share.LABOR_BUDGETS[0], 20);
    assert.strictEqual(Share.LABOR_BUDGETS[Share.LABOR_BUDGETS.length - 1], 300);
    assert.strictEqual(Share.LABOR_BUDGETS.length, 29);
    assert.strictEqual(Share.laborBudgetOf({ laborBudget: '110' }), 110);
    assert.strictEqual(Share.laborBudgetOf({}), 0);
    assert.strictEqual(Share.laborPaySum({ days: [{ date: '2026-11-05', staff: ['가A', '나B'] }, { date: '2026-11-06', staff: ['가A'] }] }, settings.people), 73);
  });
  test('teamSorted: 페이별·등급별 스위치, 다 끄면 가나다 순', () => {
    const people = { 가: { pay: '16', grade: 'B' }, 나: { pay: '25', grade: 'A' }, 다: { pay: '23', grade: 'A' }, 라: { pay: '20' } };
    const names = ['가', '나', '다', '라'];
    assert.deepStrictEqual(Share.teamSorted(names, people, {}), names);
    assert.deepStrictEqual(Share.teamSorted(['안병군', '서영호', '이종암', '염문철'], {}, {}), ['서영호', '안병군', '염문철', '이종암']);
    assert.deepStrictEqual(Share.teamSorted(names, people, { pay: true }), ['나', '다', '라', '가']);
    assert.deepStrictEqual(Share.teamSorted(names, people, { grade: true }), ['나', '다', '가', '라']);
    assert.deepStrictEqual(Share.teamSorted(['다', '나', '라', '가'], people, { grade: true, pay: true }), ['나', '다', '가', '라']);
  });
  test('recruitAskText: 여러 날 한 문자, 일당·현장명 없음 (사장님 11/1)', () => {
    assert.strictEqual(Share.recruitAskText(['2026-11-15', '2026-11-16', '2026-11-18']),
      '안녕하세요. 김정헌실장님의\nAI 인원모집비서입니다.\n\n11월 15일,16일,18일 구인중입니다.\n일정 되시는날을 알려주세요.\n\n15일 가능\n16일 불가능\n18일 가능\n\n이렇게 보내주시면 됩니다.\n감사합니다.');
    assert.ok(Share.recruitAskText(['2026-11-30', '2026-12-01']).includes('11월 30일, 12월 1일 구인중입니다.'));
  });
  test('recruitMulti: 날마다 되는 사람, 처음 묻는 사람은 빈 날을 잡아 가며', () => {
    const s2 = { id: 's1', days: [{ date: '2026-11-05', staff: ['고정'] }, { date: '2026-11-06', staff: ['고정'] }],
      dayPlan: { '2026-11-05': { need: 3 }, '2026-11-06': { need: 2 } } };
    const m = Share.recruitMulti(s2, ['2026-11-05', '2026-11-06'], [s2, other], cfg);
    assert.deepStrictEqual(m.days.map((d) => [d.iso, d.slots]), [['2026-11-05', 2], ['2026-11-06', 1]]);
    assert.deepStrictEqual(m.queue.find((c) => c.name === '바쁨').dates, ['2026-11-06']);
    // 가A: 5·6일, 그다음 5일 1자리 → 나B
    assert.deepStrictEqual(m.first.map((c) => [c.name, c.dates.length]), [['가A', 2], ['나B', 1]]);
  });
  test('parseTeamPaste: 이름·번호·일당·메모, 번호 없는 줄은 버림 (번호는 지어낸 것)', () => {
    const rows = Share.parseTeamPaste('가나다 준기공 010-0000-1111 15\n라마 조공 01000002222\n\n번호없음 기공\n바사아 | 기공 | +82 10-0000-3333 | 23만');
    assert.deepStrictEqual(rows, [
      { name: '가나다', phone: '010-0000-1111', pay: '15', memo: '준기공' },
      { name: '라마', phone: '010-0000-2222', pay: '', memo: '조공' },
      { name: '바사아', phone: '010-0000-3333', pay: '23', memo: '기공' }]);
  });
  test('mergeTeamPaste: 새 이름은 뒤에, 있는 이름은 빈 칸만, 번호 다른 동명이인은 건너뜀', () => {
    const people = { 가나다: { pay: '20' }, 라마: { phone: '010-9999-9999' } };
    const r = Share.mergeTeamPaste(['가나다', '라마'], people, [
      { name: '가나다', phone: '010-0000-1111', pay: '15', memo: '준기공' },
      { name: '라마', phone: '010-0000-2222', pay: '', memo: '' },
      { name: '새사람', phone: '010-0000-3333', pay: '', memo: '조공' }]);
    assert.deepStrictEqual(r.team, ['가나다', '라마', '새사람']);
    assert.deepStrictEqual([r.added, r.filled, r.skipped], [['새사람'], ['가나다'], ['라마']]);
    assert.strictEqual(r.people.가나다.pay, '20');   // 있던 일당은 그대로
    assert.strictEqual(r.people.가나다.phone, '010-0000-1111');
    assert.strictEqual(r.people.새사람.memo, '조공');
  });
  test('dailyReport: 오늘 결과(필름 주문·입금·끝낸 할 일)와 내일 예정(필름·모집·AS·질문·잔금·할 일)', () => {
    const today = '2026-11-03';
    const sites = [
      { id: 'a', name: '필름현장', date: '2026-11-06', days: [{ date: '2026-11-06', staff: [] }], films: [{ code: 'ps035', qty: '2롤' }],
        filmOrders: [{ at: '2026-11-03', to: '에이엔디·주문담당', items: 'pwt1200 5롤' }], needStaff: 2, pwLobby: '1', pwUnit: '1', toilet: '있음' },
      { id: 'b', name: '질문현장', date: '2026-11-11', days: [{ date: '2026-11-11', staff: [] }], pwLobby: '', pwUnit: '', toilet: '있음', askOn: { pwLobby: 1, pwUnit: 1, toilet: 1, films: 1, door: 1, overlap: 1, xmark: 1, off: 1 },
        services: [{ id: 'v1', kind: 'AS', date: '2026-11-04', request: '문틀 들뜸' }] },
      { id: 'c', name: '끝난현장', date: '2026-10-28', days: [{ date: '2026-10-28', staff: ['가'] }], settleManual: [] },
      { id: 'd', name: '입금현장', date: '2026-10-25', days: [{ date: '2026-10-25', staff: ['가'] }],
        settleManual: [{ id: 'm1', 종류: '입금', 날짜: '2026-11-03', 금액: 1500000 }] },
    ];
    const tasks = [{ id: 't1', title: '세금계산서', done: true, doneAt: Date.parse('2026-11-03T03:00:00Z') },
      { id: 't2', title: '샘플 챙기기', date: '2026-11-04', done: false }];
    const r = Share.dailyReport(sites, { taskRules: { filmDays: 3, staffDays: 3, supplyDays: 1 } }, tasks, today);
    assert.strictEqual(r.date, '2026-11-04');
    assert.deepStrictEqual(r.done.map((d) => d.kind), ['film', 'pay', 'task']);
    assert.strictEqual(r.done[1].res, '150만원');
    const by = Object.fromEntries(r.next.map((n) => [n.id, n]));
    assert.strictEqual(by['as:b:v1'].res, '문틀 들뜸');
    assert.strictEqual(by['ask:b'].res, '필름 번호·공동현관·세대 비번·확인 질문 3개');
    assert.ok(!by['pay:c'] && !by['pay:d']);   // 잔금 받기는 업무보고에 안 올린다 (사장님 11/30: 직접 받음)
    assert.strictEqual(by['film:a'].act, 'film');
    assert.ok(by['film:a'].res.includes('ps035'));
    assert.strictEqual(by['staff:a'].act, 'crew');
    assert.ok(by['task:t2']);
    const k = Share.dailyReportKakao(r, 'https://x/#approve/2026-11-04');
    assert.ok(k.startsWith('📋 11/4(수) 업무일정표') && k.endsWith('👉 결재하기: https://x/#approve/2026-11-04'));
  });
}

console.log('❓ 출입정보 질문 담당 (11/5)');
test('askTarget·askChoices·askQuestion: 현장 담당자 → 거래처 질문 담당 → 하나뿐이면 그 사람, 방법 기본은 카톡방 있으면 카톡', () => {
  const site = { id: 's', name: '보현나이스 802호', date: '2026-11-12', pwLobby: '', pwUnit: '1', toilet: '', films: [{ code: 'x' }], owners: [], checks: {}, askOn: { pwLobby: 1, pwUnit: 1, toilet: 1, films: 1, door: 1, overlap: 1, xmark: 1, off: 1 } };
  const client = { name: '블라블라', contacts: [{ name: '대표님', phone: '010-1111-2222' }, { name: '실장님', phone: '010-3333-4444', kakaoRoom: '블라 실장님' }] };
  assert.strictEqual(Share.askWho(Share.askTarget(site, client)), '대표님 · 💬 카톡', '거래처에 카톡방(실장님 방)이 있으면 카톡 (11/11)');
  client.contacts[1].ask = true;
  assert.strictEqual(Share.askWho(Share.askTarget(site, client)), '실장님 · 💬 카톡');
  // 카톡방이 있으면 문자로 정해 뒀어도 카톡 (11/11 사장님)
  client.contacts[1].via = 'sms';
  assert.ok(Share.askChoices(site, client)[0].label.startsWith('실장님 · 💬 카톡'));
  // 방이 노트북 설정에만 있어도(laptopRooms) 거래처 담당자는 카톡 — 오니브디자인 (11/11)
  const oniv = { name: '오니브디자인', contacts: [{ name: '실장님', phone: '010-7777-8888' }], laptopRooms: ['오니브디자인[안산]'] };
  assert.deepStrictEqual([Share.askTarget(site, oniv).via, Share.askTarget(site, oniv).kakaoRoom], ['kakao', '오니브디자인[안산]']);
  assert.strictEqual(Share.askTarget(site, Object.assign({}, oniv, { kakaoRoomsOff: ['오니브디자인[안산]'] })).via, 'sms', '뺀 방은 없는 것');
  assert.strictEqual(Share.askTarget(site, { name: 'x', contacts: [{ name: 'a', phone: '01011112222' }] }).via, 'sms', '방이 없으면 문자');
  site.owners = [{ name: '김소장', phone: '01055556666', ask: true }];
  assert.strictEqual(Share.askTarget(site, client).name, '김소장');
  assert.ok(!Share.askChoices(site, client).some((c) => c.value.name === '김소장' && c.value.via === 'kakao'), '발주처 담당자 카톡은 방 이름이 있어야');
  const q = Share.askQuestion(site, {});
  assert.ok(q.startsWith('안녕하세요. 실장님~\n보현나이스 802호 (11/12 시공) 확인 부탁드려요.'));
  assert.ok(q.includes('1. 공동현관 비번\n2. 화장실 위치\n3. '), q);
  assert.strictEqual(Share.askQuestion(Object.assign({}, site, { pwLobby: '1', toilet: '1', checks: { door: { v: '네' }, overlap: { v: '없음' } }, askOn: { pwLobby: 1, toilet: 1, door: 1, overlap: 1 } }), {}), '');
  // 📋 질문폼 (11/13): 열쇠가 있으면 번호 질문 대신 짧은 글 + 그 현장 전용 링크
  const withKey = Object.assign({}, site, { askKey: 'abcdef0123456789' });
  const q2 = Share.askQuestion(withKey, {});
  assert.ok(q2.endsWith('\nhttps://jayunsu22.github.io/sitenote/ask.html#abcdef0123456789') && !q2.includes('1. '), q2);
  assert.strictEqual(Share.askLink(Object.assign({}, site, { askKey: 'BAD KEY' })), '', '이상한 열쇠는 링크 안 만듦');
  const form = Share.askFormItems(withKey, { toiletOpts: ['안방', '거실'] });
  assert.deepStrictEqual(form.map((x) => [x.id, x.type]), [['pwLobby', 'pw'], ['toilet', 'choice'], ['door', 'choice'], ['overlap', 'choice'], ['xmark', 'choice']]);
  assert.deepStrictEqual(form[1].opts, ['안방', '거실']);
  assert.strictEqual(form[3].label, '11/12에 겹치는 다른 공정');
  assert.deepStrictEqual(Share.askFormItems(Object.assign({}, withKey, { askOn: { toilet: 1 } }), {}).map((x) => x.id), ['toilet'], '안 물음인 것은 폼에도 없음');
});

test('filmPendingRows·filmLastVendor: 주문 뒤 새로 적은 필름만 (11/11)', () => {
  const site = { filmOrders: [{ at: '2026-11-09', to: '에이엔디·주문담당', items: 'ps170 2롤' }],
    films: [{ code: 'ps170', qty: '2롤' }, { code: 'ps170', qty: '' }, { code: 'PS170', qty: '1롤' }, { code: 'px451', qty: '1롤', orderedAt: '2026-11-10' }, { code: 'ps170', qty: '2롤' }] };
  assert.deepStrictEqual(Share.filmPendingRows(site), [2, 4], '필요량 없는 줄·이미 주문한 줄은 빼고, 같은 주문 조각은 한 줄만 지움');
  assert.deepStrictEqual(Share.filmLastVendor(site, { filmVendors: [{ name: '에이엔디', people: [{ name: '주문담당', phone: '010' }] }] }), { to: '에이엔디·주문담당', phone: '010' });
  assert.strictEqual(Share.filmLastVendor({ films: [] }, {}), null);
});

test('siteAskItems: 📞 통화로 확인(askStop) 한 현장은 묻지 않음 (11/13)', () => {
  const s = { pwLobby: '', pwUnit: '', toilet: '', films: [], checks: {}, askOn: { pwLobby: 1, pwUnit: 1, toilet: 1, films: 1, door: 1, overlap: 1, xmark: 1, off: 1 } };
  assert.ok(Share.siteAskItems(s, {}).missing.length > 0);
  assert.deepStrictEqual(Share.siteAskItems(Object.assign({}, s, { askStop: '2026-11-13' }), {}), { missing: [], checks: [] });
  assert.strictEqual(Share.askQuestion(Object.assign({}, s, { askStop: '2026-11-13' }), {}), '');
});

test('quoteLaborOf·laborPlan: 견적 인건비 → 페이 예산(÷(1+이득비율)) → 이득 (11/13)', () => {
  const q = { 소계: 2000000, 총액: 1800000, 라인들: [{ 인건비표시금액: 1200000, 표시금액: 1500000 }, { 인건비표시금액: 300000, 표시금액: 400000 }, { 인건비표시금액: null, 표시금액: 100000 }] };
  assert.deepStrictEqual(Share.quoteLaborOf(q), { labor: 1500000, unknown: 1, factor: 1, adj: -200000, sum: 2000000 }, '할인은 인건비에 손대지 않고 adj 로 (11/13)');
  const sd = { quoteCode: 'D1', quoteLabor: { code: 'D1', labor: 1500000, adj: -100000 } };
  const pd = Share.laborPlan(sd, {});
  assert.deepStrictEqual([pd.budget, pd.profit, pd.adj], [100, 40, -10], '업체 할인 10만은 이득에서만');
  const site = { quoteCode: 'AB12', quoteLabor: { code: 'AB12', labor: 1500000 }, days: [{ date: '2026-11-19', staff: ['가', '나'] }] };
  const settings = { people: { 가: { pay: '15' }, 나: { pay: '18' } } };
  const lp0 = Share.laborPlan(site, settings);
  assert.deepStrictEqual(['labor', 'rate', 'budget', 'profit', 'paid', 'left', 'unknown', 'code', 'adj'].map((k) => lp0[k]), [150, 50, 100, 50, 33, 67, 0, 'AB12', 0]);
  assert.strictEqual(Share.laborPlan(Object.assign({}, site, { profitRate: 25 }), settings).budget, 120, '이득 25% → 150 ÷ 1.25');
  assert.strictEqual(Share.laborPlan(Object.assign({}, site, { quoteCode: 'ZZ99' }), settings), null, '다른 견적서로 바꾸면 다시 받을 때까지 없음');
});

test('workerLoads: 밑작업 ⅓ · 시공 ⅔, 기준 = 페이 × 날수 × (1+이득비율) (11/13)', () => {
  const site = { days: [{ date: '2026-11-19', staff: ['가', '나'] }, { date: '2026-11-20', staff: ['나'] }] };
  const settings = { people: { 가: { pay: '15' }, 나: { pay: '18' } } };
  const r = Share.workerLoads(site, settings, { '방1문+틀': 90000, '거실아트월': 180000, '현장정리': 30000 },
    [{ fields: { 시공품목: '방1문+틀', 밑작업기사: '가', 시공기사: '나' } }, { fields: { 시공품목: '거실아트월', 밑작업기사: '가', 시공기사: '가' } },
     { fields: { 시공품목: '현장정리', 시공기사: '나' } }], ['현장정리']);
  const by = Object.fromEntries(r.map((w) => [w.name, w]));
  assert.deepStrictEqual([by.가.value, by.가.goal, by.가.state], [21, 22.5, 'ok'], '가: 3 + 6 + 12 = 21만 / 15 × 1.5');
  assert.deepStrictEqual([by.나.value, by.나.days, by.나.goal, by.나.state], [9, 2, 54, 'low'], '나: 6 + 3 = 9만, 이틀이라 18 × 2 × 1.5');
});

test('사장님(김정헌)이 직접 일하면 페이로 안 셈 — 사장님 몫은 이득 (11/13 A안)', () => {
  const site = { quoteCode: 'AB12', quoteLabor: { code: 'AB12', labor: 1500000 }, days: [{ date: '2026-11-19', staff: ['김정헌', '가'] }] };
  const settings = { people: { 김정헌: { pay: '25' }, 가: { pay: '15' } } };
  assert.strictEqual(Share.laborPlan(site, settings).paid, 15);
  const r = Share.workerLoads(site, settings, { 'x': 90000 }, [{ fields: { 시공품목: 'x', 밑작업기사: '가', 시공기사: '김정헌' } }], []);
  const o = r.find((w) => w.name === '김정헌');
  assert.deepStrictEqual([o.owner, o.pay, o.goal, o.value, o.state], [true, 25, 37.5, 6, 'low'], 'B안: 가상 일당(설정 25만)으로 기준선');
  const r2 = Share.workerLoads(site, { people: { 가: { pay: '15' } } }, { 'x': 90000 }, [{ fields: { 시공품목: 'x', 시공기사: '김정헌' } }], []);
  assert.strictEqual(r2.find((w) => w.name === '김정헌').pay, 20, '일당이 비면 20만');
});


{
  // 🙋 내 근로소득·실제 이득·총이익 (11/14 사장님 2번) — 영남아파트: 견적 224만, 인건비 172.5만, 할인 24만, 기사 96만, 사장님 1일(25만)
  const site = { quoteCode: 'G1', quoteLabor: { code: 'G1', labor: 1725000, adj: -240000, sum: 2240000 },
    days: [{ date: '2026-11-16', staff: ['서영호', '안병군', '김정헌'] }, { date: '2026-11-17', staff: ['서영호', '염문철', '윤인재'] }] };
  const settings = { people: { 서영호: { pay: '23' }, 안병군: { pay: '25' }, 염문철: { pay: '16' }, 윤인재: { pay: '9' }, 김정헌: { pay: '25' } } };
  const lp = Share.laborPlan(site, settings);
  assert.deepStrictEqual([lp.quote, lp.material, lp.budget, lp.paid, lp.left, lp.own, lp.ownDays, lp.net, lp.total], [224, 51.5, 115, 96, 19, 25, 1, 27.5, 52.5]);
  console.log('  ✓ 내 근로소득·실제 이득·총이익 (11/14)');
}

console.log('calLabel (달력 뒤 이름)');
test('거래처 고정값의 달력 뒤 이름을 지역 뒤에 붙인다', () => {
  const c = { id: 'c1', calTag: '찬솔' };
  assert.strictEqual(Share.calLabel(rgSite({ name: 'a b', calRegion: '김포' }), c), '김포(찬솔)');
  assert.strictEqual(Share.calLabel(rgSite({ name: '인천 당하동 1084-2' }), c), '당하동(찬솔)', '지역을 비워둬도');
  assert.strictEqual(Share.calLabel(rgSite({ name: 'a', calRegion: '김포(찬솔)' }), c), '김포(찬솔)', '손으로 적은 건 두 번 안 붙는다');
  assert.strictEqual(Share.calLabel(rgSite({ name: 'a', calRegion: '김포' }), { calTag: '(찬솔)' }), '김포(찬솔)', '괄호째 적어도 같다');
  assert.strictEqual(Share.calLabel(rgSite({ name: 'a', calRegion: '김포' }), { calTag: ' ' }), '김포');
  assert.strictEqual(Share.calLabel(rgSite({ name: 'a', calRegion: '김포' }), null), '김포');
  const a = rgSite({ id: 'a', clientId: 'c1', name: 'x', calRegion: '김포', days: [{ date: '2026-10-05', staff: [] }] });
  const b = rgSite({ id: 'b', clientId: 'c2', name: 'y', calRegion: '김포', days: [{ date: '2026-10-05', staff: [] }] });
  assert.deepStrictEqual(Share.dateRegions([a, b], [c]), { '2026-10-05': ['김포(찬솔)', '김포'] });
  assert.ok(!Share.buildRecruitText(a).includes('찬솔'), '밴드 모집 글에는 업체 이름이 안 나간다');
});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
