// store.js — 상태 저장소
// localStorage 에 즉시 저장하고, 변경분을 syncQueue 에 쌓아 3초 뒤 n8n webhook 으로 백업한다.
// 백업 실패/오프라인이면 큐를 유지했다가 다음 기회(온라인 복귀, 앱 재실행)에 재시도.
// Share(share.js) 에 의존. 브라우저에서는 전역 Store, node 에서는 module.exports.
(function (root) {
  'use strict';

  var Share = root.Share || (typeof require === 'function' ? require('./share.js') : null);

  var KEY = 'sitenote.v1';
  var N8N_BASE = 'https://primary-production-a6fa.up.railway.app';
  var SYNC_URL = N8N_BASE + '/webhook/sitenote-sync';
  var RESTORE_URL = N8N_BASE + '/webhook/sitenote-restore';
  // 현장견적 앱이 발행한 견적 목록을 현장 id 로 찾아온다 (2026-09-23).
  // 읽기만 한다 - 이 앱 데이터는 손대지 않는다.
  var DEBOUNCE_MS = 3000;
  var FETCH_TIMEOUT_MS = 15000;

  var state = null;
  var listeners = [];
  var timer = null;
  var flushing = false;
  var seq = 0; // 큐 항목 식별용 단조 증가 번호 (같은 ms 에 두 번 갱신돼도 구분됨)

  function enqueue(op) {
    seq += 1;
    state.syncQueue = Share.mergeQueue(state.syncQueue, Object.assign({ ts: Date.now(), seq: seq }, op));
  }

  // ---------- 기본값 ----------
  var DEFAULT_SERVICE_TOOLS = ['사포', '퍼티', '열풍기', '재단판'];
  // 할 일 넣기 창의 빠른 버튼 (2026-10-14) — 누르면 '무엇을' 칸에 들어간다. 창 안 '⚙ 편집' 에서 고친다
  var DEFAULT_TASK_PRESETS = ['담당자 전화하기', '필름 발주하기', '일정 확인하기', '인원 모집하기', '부자재 챙기기', '견적서 보내기', '현장 방문하기', 'AS 일정 잡기'];
  function defaultSettings() {
    return {
      questions: Object.assign({}, Share.DEFAULT_QUESTIONS),
      backupKey: '',
      lastTab: '',
      lastView: 'main',          // 앱을 다시 열 때 보여줄 화면: main | schedule
      calShow: 'count',          // 일정 달력 칸에 뭘 보여줄까: count(건수) | region(시공지역) | staff(인원)
      team: [],                  // 팀원 명단 (이름 문자열)
      people: {},                // 팀원 연락처·차량 { 이름: { phone, car } } — 이름으로 찾는다
      supplyDefaults: ['본드', '장갑'],  // 내 차 상비 부자재 (새 현장 체크리스트로도 깔린다)
      stockLow: {},                     // 그중 지금 모자란 것 { 품목명: true } — 할 일 '🚚 차 보충' (2026-10-19)
      filmVendors: [],                  // 필름 주문처 [{id,name,people:[{name,phone}]}] (2026-10-19)
      smsSiteName: false,               // 필름 주문 문자에 [현장명] 을 넣을까 — 퀵서비스 부를 때만 켠다 (2026-10-19)
      reviewQuestions: Share.DEFAULT_REVIEW_QUESTIONS.slice(),  // 현장 후기 탭 질문 (2026-09-27)
      reviewTags: Share.DEFAULT_REVIEW_TAGS.slice(),           // 현장 후기 태그 목록
      serviceTools: DEFAULT_SERVICE_TOOLS.slice(),             // AS·추가작업 접수에서 고르는 부자재·공구 (2026-10-05)
      taskRules: Object.assign({}, Share.DEFAULT_TASK_RULES),  // 자동 할 일 기준 일수 (2026-10-14)
      holds: {},                                               // 대기 인원 — 날짜에 먼저 잡아 둔 사람 (2026-10-14)
      income: {},                                              // 하루 수익 — 사장님이 직접 적는 남은 돈 (2026-10-14)
      taskPresets: DEFAULT_TASK_PRESETS.slice(),               // 할 일 빠른 버튼 (2026-10-14)
      evals: {},                                               // 팀원 하루 평가 { 이름: { 날짜: {s, n} } } (2026-10-23, 화면은 뺐고 값만 둔다)
      tracked: [],                                             // 작업내역을 보는 팀원 이름 — 명단에 'N일차' (2026-10-24)
      checks: Share.normalizeChecks(),                         // 업체 확인 질문 (2026-11-01) — 노트북이 1주 전 업체 방에 번호 매겨 묻는다
      trip: Share.normalizeTripSettings(),                     // 🚗 내 동선 챙길 것 (12/8)
      videoIntro: null,                                        // 🎬 영상 소개 글 (12/31) — null 이면 video.js 처음 글
      paySent: {}                                              // 💸 페이 보낸 표시 { 날짜: { 이름: 1 } } (12/10)
    };
  }
  function stringList(arr, fallback) {
    if (!Array.isArray(arr)) return fallback.slice();
    var out = [];
    arr.forEach(function (v) { var t = String(v == null ? '' : v).trim(); if (t && out.indexOf(t) === -1) out.push(t); });
    return out;
  }
  function defaultState() {
    return { version: 1, clients: [], sites: [], photos: [], tasks: [], settings: defaultSettings(), syncQueue: [], lastSyncAt: 0, lastSyncError: '', trash: [] };
  }
  function supplyRows(names) {
    return (names || []).map(function (n) { return { name: String(n || '').trim(), ready: false }; })
      .filter(function (r) { return r.name; });
  }
  function currentSupplyDefaults() {
    return (state && state.settings && state.settings.supplyDefaults) || defaultSettings().supplyDefaults;
  }
  function blankSite(clientId, color, supplyDefaults) {
    var now = Date.now();
    var s = { id: genId('s'), clientId: clientId, color: color, createdAt: now, updatedAt: now };
    Share.FIELDS.forEach(function (f) {
      if (f.type === 'select') s[f.key] = { v: '미확인', memo: '' };
      else if (f.type === 'films' || f.type === 'contacts') s[f.key] = [];
      else s[f.key] = '';
    });
    // 일정: 1일차 = 시작날짜(비어있음), 부자재는 설정의 기본 항목 복사
    s.days = [{ date: '', staff: [] }];
    s.supplies = supplyRows(supplyDefaults || currentSupplyDefaults());
    s.filmStage = 0; // 필름 미확정
    // 작업 시작시간은 거의 늘 같다 — 새 현장에 기본 문구를 넣어 둔다.
    // 예전 현장(칸 자체가 없던 현장)도 normalizeSite 에서 이 값을 받는다. 지우면 빈 칸으로 남는다
    s.startTime = Share.DEFAULT_START_TIME;
    s.barrier = Share.DEFAULT_BARRIER;   // 입구차단기 — 대부분 경비호출 (예전 현장도 normalizeSite 에서 받는다)
    s.needStaff = 0; // 총 필요 인원 (0 = 아직 안 정함)
    s.services = [];  // AS·추가작업
    s.review = { answers: {}, tags: [] };  // 현장 후기 (질문별 답 + 태그)
    s.adminId = '';       // 연결된 현장업무(관리자 앱 현장) rec id — adminlink.js 가 적는다. 빈 값 = 연결 안 됨
    s.adminSynced = null; // 마지막으로 현장업무에 맞춘 값 { name, date, staff }
    s.quoteCode = '';     // 이 현장에 이어 붙인 견적서 코드 (2026-10-18) — 내역 보기·품목 자동 체크에 쓴다
    return s;
  }
  function cleanStaff(arr) {
    var out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (n) {
      var v = String(n == null ? '' : n).trim();
      if (v && out.indexOf(v) === -1) out.push(v);
    });
    return out;
  }
  // 서버/구버전에서 온 현장 객체에 누락된 항목을 기본값으로 채움
  // 일정 필드(2026-09-19 추가): films[].ready, days, supplies 가 없던 현장을 보정한다
  function normalizeSite(raw, supplyDefaults) {
    var s = Object.assign(blankSite(raw.clientId, raw.color || 0, supplyDefaults), raw);
    Share.FIELDS.forEach(function (f) {
      if (f.type === 'select' && (!s[f.key] || typeof s[f.key] !== 'object')) s[f.key] = { v: '미확인', memo: '' };
      if (f.type === 'films' && !Array.isArray(s[f.key])) s[f.key] = [];
    });
    s.owners = normalizeOwners(s.owners);
    s.films = s.films.map(function (r) {
      return Object.assign({ place: '', code: '', ready: false }, r || {}, { ready: !!(r && r.ready),
        orderedAt: (r && Share.isIsoDate(r.orderedAt)) ? r.orderedAt : '' });   // 줄마다 주문한 날 (2026-10-22)
    });
    if (!Array.isArray(s.days) || !s.days.length) s.days = [{ date: String(s.date || ''), staff: [] }];
    s.days = s.days.map(function (d) { return { date: String((d && d.date) || ''), staff: cleanStaff(d && d.staff) }; });
    // 1일차는 시작날짜 칸과 같아야 한다 (복원 등으로 어긋났으면 시작날짜 기준으로 밀기)
    if (s.days[0].date !== String(s.date || '')) s.days = Share.shiftDays(s.days, s.date || '');
    s.filmStage = Share.filmStageOf(s);
    s.needStaff = Share.needStaffOf({ needStaff: s.needStaff });   // 예전에 적어 둔 수 (날짜별 합계로 덮어쓰지 않는다)
    s.quoteCode = String(s.quoteCode == null ? '' : s.quoteCode).trim();   // 이어 붙인 견적서 코드
    if (!Array.isArray(s.supplies)) s.supplies = supplyRows(supplyDefaults || currentSupplyDefaults());
    else s.supplies = s.supplies.map(function (r) { return { name: String((r && r.name) || ''), ready: !!(r && r.ready) }; });
    s.silicone = Share.siliconeOf(s);
    // 추가작업을 일정·필름에 이미 넣었는지 { 작업목록ID: { staff, film } } (2026-10-26) — 두 번 넣지 않게
    s.extraDone = (s.extraDone && typeof s.extraDone === 'object' && !Array.isArray(s.extraDone)) ? s.extraDone : {};
    // 정산 내역 (2026-10-26): 발행 견적마다 조정 금액·사유·합계 넣기·입금 { 코드: {...} }, 견적 없이 더한 정산 [..]
    var isObj = function (o) { return o && typeof o === 'object' && !Array.isArray(o); };
    s.settleLog = isObj(s.settleLog) ? s.settleLog : {};
    if (isObj(s.settlePaid)) {   // 첫 판(입금 날짜만 적던 것)을 옮긴다
      Object.keys(s.settlePaid).forEach(function (k) { if (!s.settleLog[k]) s.settleLog[k] = { 입금일: s.settlePaid[k] }; });
      delete s.settlePaid;
    }
    // 정산 장부 (2026-10-28): 줄마다 종류(견적·추가·입금). 예전 한 줄(금액+입금액)은 청구 줄·입금 줄로 나눈다
    s.settleManual = Share.splitSettleManual(Array.isArray(s.settleManual) ? s.settleManual.filter(isObj) : []);
    s.hide = !!s.hide;   // 숨긴 현장 (2026-10-24) — 메인 목록에서만 뺀다. 일정·기록은 그대로
    s.services = normalizeServices(s.services);
    s.filmBox = Share.normalizeFilmBox(s.filmBox);   // AS 필름 박스 (2026-10-31)
    s.review = Share.normalizeReview(s.review);
    // 업체 확인 질문의 답 { 질문id: { v: 답, src: '방 날짜' } } (2026-11-01)
    s.checks = (s.checks && typeof s.checks === 'object' && !Array.isArray(s.checks)) ? s.checks : {};
    return s;
  }
  // 발주처 담당자 { name, role, phone } — 모양이 이상한 줄은 버린다 (빈 줄은 적는 중일 수 있어 둔다)
  function normalizeOwners(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (r) { return r && typeof r === 'object'; }).map(function (r) {
      var o = { name: String(r.name || '').trim(), role: String(r.role || '').trim(), phone: String(r.phone || '').trim() };
      // ❓ 질문 담당·카톡/문자·카톡방 (2026-11-05)
      if (r.ask) o.ask = true;
      if (r.via === 'kakao' || r.via === 'sms') o.via = r.via;
      if (String(r.kakaoRoom || '').trim()) o.kakaoRoom = String(r.kakaoRoom).trim();
      return o;
    });
  }
  // AS·추가작업 목록 — 예전 현장엔 없다(빈 목록). 모양이 이상한 줄은 버린다
  function normalizeServices(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (v) { return v && v.id; }).map(function (v) {
      return {
        id: String(v.id),
        kind: v.kind === '추가' ? '추가' : 'AS',
        request: String(v.request || ''),
        date: String(v.date || ''),
        staff: cleanStaff(v.staff),
        customer: String(v.customer || ''),   // 고객명 (2026-10-02)
        phone: String(v.phone || ''),         // 고객 연락처 (2026-10-02)
        bizContact: String(v.bizContact || ''), // 작업자에게 갈 업자 담당자 (이름, 없으면 번호)
        tools: cleanStaff(v.tools),           // 챙길 부자재·공구 (2026-10-05) — 빈값·중복 정리는 인원과 같은 규칙
        films: cleanStaff(v.films),           // 이 AS 에 쓸 필름 번호 (2026-10-27)
        // 챙긴 부자재·공구 (2026-10-14) — 할 일 창에서 체크한다. tools 에 없는 이름은 버린다
        toolsReady: cleanStaff(v.toolsReady).filter(function (n) { return cleanStaff(v.tools).indexOf(n) !== -1; }),
        done: !!v.done,
        createdAt: Number(v.createdAt) || 0
      };
    });
  }
  // 기사 정보 표(전화·차량·경력·페이·사는곳·메모) — 모양이 이상한 값(예전 데이터·손상)은 버리고 문자열만 남긴다
  function normalizePeople(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (name) {
      var p = raw[name] || {}, n = String(name).trim();
      if (!n) return;
      out[n] = {};
      ['phone', 'car', 'career', 'pay', 'home', 'memo', 'bank', 'account'].forEach(function (k) { out[n][k] = String(p[k] || '').trim(); });
      out[n].grade = Share.PERSON_GRADES.indexOf(String(p.grade || '').trim()) !== -1 ? String(p.grade).trim() : '';
    });
    return out;
  }
  function normalizeClient(raw) {
    var c = Object.assign({ contacts: [], filmPrice: '', laborPrice: '', quoteNote: '', siteNote: '', order: 0, updatedAt: 0 }, raw);
    c.notes = normalizeNotes(c.notes);
    c.tabColor = Share.tabColorOf(c);   // 탭 색 (-1 = 기본)
    // 손으로 이어 붙인 견적서 코드들 (2026-10-18) — 견적요청 내역에 '발행' 줄로 함께 나온다
    c.quoteCodes = Array.isArray(c.quoteCodes)
      ? c.quoteCodes.map(function (v) { return String(v == null ? '' : v).trim(); }).filter(function (v, i, arr) { return v && arr.indexOf(v) === i; })
      : [];
    // 견적요청 내역에서 ✕ 로 숨긴 줄 (2026-10-20) — 견적코드 또는 'box:<저장함 id>'. 견적서 링크는 그대로 열린다
    c.hiddenQuotes = Array.isArray(c.hiddenQuotes)
      ? c.hiddenQuotes.map(function (v) { return String(v == null ? '' : v).trim(); }).filter(function (v, i, arr) { return v && arr.indexOf(v) === i; })
      : [];
    return c;
  }
  // 거래처 메모 내역 (2026-10-14) — 날짜별로 쌓이는 기록, 최신이 맨 앞. 할 일을 끝낼 때 결과가 여기로 온다
  function normalizeNotes(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (n) { return n && n.id && String(n.text || '').trim(); }).map(function (n) {
      return { id: String(n.id), date: String(n.date || ''), text: String(n.text).trim(), kind: String(n.kind || ''),
        taskId: String(n.taskId || ''), createdAt: Number(n.createdAt) || 0 };
    });
  }
  // 할 일 (2026-10-14). link 는 거래처·현장·AS 중 하나 또는 null. label 은 만들 때의 이름 — 대상이 지워져도 보이게
  var TASK_LINK_TYPES = ['client', 'site', 'service'];
  function normalizeLink(l) {
    if (!l || TASK_LINK_TYPES.indexOf(l.type) === -1 || !l.id) return null;
    var out = { type: l.type, id: String(l.id), siteId: String(l.siteId || ''), label: String(l.label || '') };
    var p = l.person;
    if (p && (String(p.name || '').trim() || String(p.phone || '').trim())) {
      out.person = { name: String(p.name || '').trim(), phone: String(p.phone || '').trim() };
    }
    return out;
  }
  function normalizeTask(raw) {
    if (!raw || !raw.id) return null;
    return {
      id: String(raw.id),
      title: String(raw.title || '').trim(),
      date: Share.isIsoDate(raw.date) ? raw.date : '',
      time: String(raw.time || ''),
      link: normalizeLink(raw.link),
      done: !!raw.done,
      doneAt: Number(raw.doneAt) || 0,
      result: String(raw.result || ''),
      createdAt: Number(raw.createdAt) || 0,
      updatedAt: Number(raw.updatedAt) || 0,
      fromVendor: !!raw.fromVendor,   // 업체가 카톡으로 부탁한 일 (11/5) — 끝낼 때까지 업무일정표에
      order: Math.max(0, Math.floor(Number(raw.order) || 0)),  // 그날 안 순서 (0 = 안 정함, 2026-10-24)
      trip: Share.normalizeTrip(raw.trip)                      // 🚗 내 동선 (12/8) — 있으면 할 일 대신 동선에
    };
  }
  function normalizeTasks(raw) { return (Array.isArray(raw) ? raw : []).map(normalizeTask).filter(Boolean); }
  // 사진(명함·단가표 등): 거래처 고정값에 붙는 이미지.
  // 폰 상태에는 작은 thumb 만 두고, 원본은 IndexedDB + 백업 조각 행에 따로 보관한다.
  // (구버전에서 만든 사진은 dataUrl 을 그대로 들고 있고, 그대로 동작한다)
  function normalizePhoto(raw) {
    return Object.assign({ id: '', clientId: '', name: '', thumb: '', dataUrl: '', w: 0, h: 0, bytes: 0, parts: 0, createdAt: 0, updatedAt: 0 }, raw);
  }
  function genId(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // ---------- 저장/불러오기 ----------
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* 저장소 접근 불가 */ }
    var parsed = null;
    if (raw) { try { parsed = JSON.parse(raw); } catch (e) { parsed = null; } }
    state = defaultState();
    if (parsed) {
      // 설정을 먼저 합쳐야 현장 보정(부자재 기본 항목)이 설정값을 쓸 수 있다
      state.settings = Object.assign(defaultSettings(), parsed.settings || {});
      state.settings.questions = Object.assign({}, Share.DEFAULT_QUESTIONS, (parsed.settings || {}).questions || {});
      state.settings.people = normalizePeople(state.settings.people);
      if (!state.settings.stockLow || typeof state.settings.stockLow !== 'object') state.settings.stockLow = {};
      if (!Array.isArray(state.settings.filmVendors)) state.settings.filmVendors = [];
      state.settings.smsSiteName = !!state.settings.smsSiteName;
      state.settings.reviewQuestions = stringList(state.settings.reviewQuestions, Share.DEFAULT_REVIEW_QUESTIONS);
      state.settings.reviewTags = stringList(state.settings.reviewTags, Share.DEFAULT_REVIEW_TAGS);
      state.settings.serviceTools = stringList(state.settings.serviceTools, DEFAULT_SERVICE_TOOLS);
      state.settings.taskPresets = stringList(state.settings.taskPresets, DEFAULT_TASK_PRESETS);
      state.settings.taskRules = Share.normalizeTaskRules(state.settings.taskRules);
      state.settings.holds = Share.normalizeHolds(state.settings.holds, Share.todayIso());
      state.settings.income = Share.normalizeIncome(state.settings.income);
      state.settings.evals = Share.normalizeEvals(state.settings.evals);
      state.settings.tracked = stringList(state.settings.tracked, []);
      state.settings.checks = Share.normalizeChecks(state.settings.checks);   // 예전 저장엔 없다 → 기본 질문
      state.settings.trip = Share.normalizeTripSettings(state.settings.trip, Share.todayIso());
      state.settings.paySent = Share.normalizePaySent(state.settings.paySent, Share.todayIso());
      state.clients = (parsed.clients || []).map(normalizeClient);
      state.tasks = normalizeTasks(parsed.tasks);
      state.sites = (parsed.sites || []).map(function (r) { return normalizeSite(r, state.settings.supplyDefaults); });
      state.photos = (parsed.photos || []).map(normalizePhoto);
      state.syncQueue = parsed.syncQueue || [];
      seq = state.syncQueue.reduce(function (m, o) { return Math.max(m, o.seq || 0); }, seq);
      state.lastSyncAt = parsed.lastSyncAt || 0;
      state.lastSyncError = parsed.lastSyncError || '';
      state.trash = cleanTrash(parsed.trash);
    }
    return state;
  }
  // 저장 성공 여부를 돌려준다 — 사진처럼 용량이 큰 항목은 실패하면 되돌려야 하기 때문
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch (e) { return false; /* 용량 초과 등 — 메모리 상태는 유지 */ }
  }
  function emit() { listeners.forEach(function (fn) { try { fn(state); } catch (e) { /* 리스너 오류 무시 */ } }); }

  // 변경 커밋: 저장 → 큐 → 디바운스 전송 → 리스너
  function commit(op) {
    if (op) enqueue(op);
    var saved = persist();
    scheduleFlush();
    emit();
    return saved;
  }

  // 설정 중 서버로 보낼 것만 (백업키·마지막 탭은 폰에만)
  function settingsForSync() {
    return { questions: state.settings.questions, team: state.settings.team, supplyDefaults: state.settings.supplyDefaults,
      stockLow: state.settings.stockLow, filmVendors: state.settings.filmVendors,
      people: state.settings.people, reviewQuestions: state.settings.reviewQuestions, reviewTags: state.settings.reviewTags,
      serviceTools: state.settings.serviceTools, taskRules: state.settings.taskRules, holds: state.settings.holds,
      taskPresets: state.settings.taskPresets, income: state.settings.income, evals: state.settings.evals, tracked: state.settings.tracked,
      checks: state.settings.checks, trip: state.settings.trip, paySent: state.settings.paySent, videoIntro: state.settings.videoIntro };
  }

  // ---------- 거래처 ----------
  function clients() {
    return state.clients.slice().sort(function (a, b) { return a.order - b.order; });
  }
  function getClient(id) { return state.clients.find(function (c) { return c.id === id; }) || null; }
  function addClient(name) {
    var maxOrder = state.clients.reduce(function (m, c) { return Math.max(m, c.order); }, -1);
    var c = normalizeClient({ id: genId('c'), name: String(name || '').trim() || '새 거래처', order: maxOrder + 1, updatedAt: Date.now() });
    state.clients.push(c);
    commit({ op: 'upsert', type: 'client', id: c.id, data: c });
    return c;
  }
  function updateClient(id, patch) {
    var c = getClient(id);
    if (!c) return null;
    Object.assign(c, patch, { updatedAt: Date.now() });
    commit({ op: 'upsert', type: 'client', id: c.id, data: c });
    return c;
  }
  function renameClient(id, name) { return updateClient(id, { name: String(name || '').trim() || '새 거래처' }); }
  function reorderClients(idsInOrder) {
    idsInOrder.forEach(function (id, i) {
      var c = getClient(id);
      if (c && c.order !== i) { c.order = i; c.updatedAt = Date.now(); enqueue({ op: 'upsert', type: 'client', id: c.id, data: c }); }
    });
    commit(null);
  }
  function deleteClient(id) {
    state.sites.filter(function (s) { return s.clientId === id; }).forEach(function (s) {
      toTrash(s);
      enqueue({ op: 'delete', type: 'site', id: s.id });
    });
    state.photos.filter(function (p) { return p.clientId === id; }).forEach(function (p) {
      for (var i = 0; i < (p.parts || 0); i++) enqueue({ op: 'delete', type: 'photo', id: p.id + '#' + i });
      enqueue({ op: 'delete', type: 'photo', id: p.id });
      delFull(p.id);
    });
    state.sites = state.sites.filter(function (s) { return s.clientId !== id; });
    state.photos = state.photos.filter(function (p) { return p.clientId !== id; });
    state.clients = state.clients.filter(function (c) { return c.id !== id; });
    commit({ op: 'delete', type: 'client', id: id });
  }

  // ---------- 할 일 (2026-10-14) ----------
  function tasks() { return state.tasks.slice().sort(function (a, b) { return a.createdAt - b.createdAt; }); }
  function getTask(id) { return state.tasks.find(function (t) { return t.id === id; }) || null; }
  function saveTask(t) { commit({ op: 'upsert', type: 'task', id: t.id, data: t }); return t; }
  function addTask(patch) {
    var now = Date.now();
    var t = normalizeTask(Object.assign({}, patch || {}, { id: genId('t'), done: false, doneAt: 0, result: '', createdAt: now, updatedAt: now }));
    if (!t.title) return null;
    state.tasks.push(t);
    return saveTask(t);
  }
  function updateTask(id, patch) {
    var t = getTask(id); if (!t) return null;
    var n = normalizeTask(Object.assign({}, t, patch, { id: t.id, updatedAt: Date.now() }));
    if (!n.title) n.title = t.title;   // 제목을 지우면 예전 제목 유지
    Object.assign(t, n);
    return saveTask(t);
  }
  // 그날 할 일 순서 한꺼번에 (순서 빠르게 정하기) — ids 순서대로 1, 2, 3 …
  function setTaskOrder(ids) {
    (ids || []).forEach(function (id, i) {
      var t = getTask(id); if (!t || t.order === i + 1) return;
      t.order = i + 1; t.updatedAt = Date.now();
      saveTask(t);
    });
  }
  function deleteTask(id) {
    state.tasks = state.tasks.filter(function (t) { return t.id !== id; });
    commit({ op: 'delete', type: 'task', id: id });
  }
  // 끝내기: 거래처에 연결된 할 일이고 결과를 적었으면 그 거래처 메모 내역 맨 위에 남긴다
  function completeTask(id, result) {
    var t = getTask(id); if (!t) return null;
    var text = String(result == null ? '' : result).trim();
    if (t.link && t.link.type === 'client' && text && getClient(t.link.id)) {
      addClientNote(t.link.id, { text: text, kind: t.title.indexOf('통화') !== -1 ? '통화' : '', taskId: t.id });
    }
    return updateTask(id, { done: true, doneAt: Date.now(), result: text });
  }
  // 완료 취소 — 메모 내역에 이미 남긴 줄은 지우지 않는다 (지우려면 메모 내역에서 직접)
  function uncompleteTask(id) { return updateTask(id, { done: false, doneAt: 0 }); }

  // ---------- 대기 인원 (2026-10-14) ----------
  // 그날 잡아 둔 사람 목록을 통째로 바꾼다. 빈 목록이면 그 날짜를 지운다
  function setHold(iso, names) {
    if (!Share.isIsoDate(iso)) return null;
    var h = Object.assign({}, state.settings.holds || {});
    h[iso] = names;
    setSettings({ holds: Share.normalizeHolds(h, Share.todayIso()) });
    return (state.settings.holds[iso] || []).slice();
  }
  function toggleHold(iso, name) {
    var cur = ((state.settings.holds || {})[iso] || []).slice();
    var k = String(name || '').replace(/\s+/g, '');
    var i = cur.findIndex(function (n) { return n.replace(/\s+/g, '') === k; });
    if (i === -1) cur.push(String(name).trim()); else cur.splice(i, 1);
    return setHold(iso, cur);
  }

  // ---------- 하루 수익 (2026-10-14) ----------
  function saveIncomeDay(iso, list) {
    var inc = Object.assign({}, state.settings.income || {});
    inc[iso] = list;
    setSettings({ income: Share.normalizeIncome(inc) });
    return (state.settings.income[iso] || []).slice();
  }
  function addIncome(iso, amt, memo) {
    if (!Share.isIsoDate(iso) || !Math.round(Number(amt) || 0)) return null;
    var list = ((state.settings.income || {})[iso] || []).slice();
    list.push({ id: 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), amt: Math.round(amt), memo: String(memo || '').trim() });
    return saveIncomeDay(iso, list);
  }
  function updateIncome(iso, id, amt, memo) {
    var list = ((state.settings.income || {})[iso] || []).map(function (e) {
      return e.id === id ? { id: e.id, amt: Math.round(Number(amt) || 0), memo: String(memo || '').trim() } : e;
    });
    return saveIncomeDay(iso, list);
  }
  function deleteIncome(iso, id) {
    return saveIncomeDay(iso, ((state.settings.income || {})[iso] || []).filter(function (e) { return e.id !== id; }));
  }

  // ---------- 거래처 메모 내역 (2026-10-14) ----------
  function addClientNote(clientId, patch) {
    var c = getClient(clientId); if (!c) return null;
    var p = patch || {};
    var text = String(p.text || '').trim();
    if (!text) return null;
    var n = { id: genId('n'), date: Share.isIsoDate(p.date) ? p.date : Share.todayIso(), text: text,
      kind: String(p.kind || ''), taskId: String(p.taskId || ''), createdAt: Date.now() };
    updateClient(clientId, { notes: [n].concat(c.notes || []) });
    return n;
  }
  function updateClientNote(clientId, noteId, text) {
    var c = getClient(clientId); if (!c) return null;
    var v = String(text || '').trim();
    if (!v) return null;
    return updateClient(clientId, { notes: (c.notes || []).map(function (n) { return n.id === noteId ? Object.assign({}, n, { text: v }) : n; }) });
  }
  function deleteClientNote(clientId, noteId) {
    var c = getClient(clientId); if (!c) return null;
    return updateClient(clientId, { notes: (c.notes || []).filter(function (n) { return n.id !== noteId; }) });
  }

  // ---------- 현장 ----------
  function getSite(id) { return state.sites.find(function (s) { return s.id === id; }) || null; }
  function sitesOf(clientId) {
    return Share.sortSites(state.sites.filter(function (s) { return s.clientId === clientId; }));
  }
  /* 🎞 필름 번호 묻기는 업체 현장이면 처음부터 켠다 (2026-12-01 사장님: 거의 모든 현장에서 묻는 가장 중요한 질문).
     현장마다 한 번만 켠다(askFilmInit) — 사장님이 끈 뒤에 다시 켜지지 않게. 개인고객은 사장님이 필름을 정하니 안 켠다.
     질문폼 열쇠(askKey)도 같이 만든다 — 열쇠가 있어야 업체에 링크가 나간다 */
  function 필름묻기켜기(s) {
    var c = getClient(s.clientId);
    if (!c || Share.isPrivateClient(c) || s.askAllInit) return false;
    // 2026-12-01 사장님: 필름 번호뿐 아니라 항목 전부 기본 '❓ 업체에 묻기' (출입 칸 + 설정의 업체 확인 질문). 이미 적은 칸은 원래 안 묻는다
    var ask = Object.assign({}, s.askOn || {});
    if (!s.askFilmInit) ask.films = true;   // 전에 필름만 켜고 사장님이 끈 현장은 그대로 둔다
    Share.ASK_KEYS.forEach(function (k) { ask[k] = true; });
    Share.normalizeChecks(state.settings.checks).forEach(function (q) { if (!q.off && q.id) ask[q.id] = true; });
    s.askOn = ask;
    if (!/^[a-z0-9]{12,40}$/.test(String(s.askKey || ''))) {
      var b = new Uint8Array(12), k = '';
      (window.crypto || window.msCrypto).getRandomValues(b);
      for (var i = 0; i < b.length; i++) k += (b[i] % 36).toString(36);
      s.askKey = k + Date.now().toString(36).slice(-4);
    }
    s.askFilmInit = 1; s.askAllInit = 1;
    return true;
  }
  // 이미 있는 현장(시공 전·숨기지 않은 것)에도 한 번씩 켠다 — 앱이 켜질 때 부른다
  function filmAskDefaults() {
    var today = Share.todayIso(), n = 0;
    state.sites.forEach(function (s) {
      if (s.hide || (s.date && s.date < today)) return;
      if (!필름묻기켜기(s)) return;
      s.updatedAt = Date.now(); n++;
      commit({ op: 'upsert', type: 'site', id: s.id, data: s });
    });
    return n;
  }
  function addSite(clientId) {
    var s = blankSite(clientId, Share.nextColor(state.sites, clientId));
    필름묻기켜기(s);
    state.sites.push(s);
    commit({ op: 'upsert', type: 'site', id: s.id, data: s });
    return s;
  }
  function updateSite(id, patch) {
    var s = getSite(id);
    if (!s) return null;
    // 시작날짜만 바뀌면(달력이 아니라 복원 등) 1일차가 따라가고 2일차 이후도 같은 일수만큼 밀린다.
    // days 를 같이 넘기면(달력에서 고른 날짜들) 그대로 쓴다
    if (patch && !patch.days && Object.prototype.hasOwnProperty.call(patch, 'date') && String(patch.date || '') !== String(s.date || '')) {
      patch = Object.assign({}, patch, { days: Share.shiftDays(s.days, patch.date || '') });
      var shifted = true;
    }
    // 일차 날짜가 바뀌면 반나절(오전·오후)도 따라간다 (12/8) — 시작날짜를 밀면 일차 순서대로, 달력에서 고르면 남은 날만
    if (patch && patch.days && !patch.half && s.half && Object.keys(s.half).length) {
      var moved = {};
      if (shifted) moved = Share.shiftHalf(s, patch.days);
      else patch.days.forEach(function (d) { if (s.half[d.date]) moved[d.date] = s.half[d.date]; });
      patch = Object.assign({}, patch, { half: moved });
    }
    Object.assign(s, patch, { updatedAt: Date.now() });
    commit({ op: 'upsert', type: 'site', id: s.id, data: s });
    return s;
  }
  /* 🤝 현장 넘기기 (2026-12-27) — 날짜·인원·업체 질문을 비우고 원래 값은 handover 에 둔다 (Share.handoverOf 설명) */
  function handOverSite(id, to) {
    var s = getSite(id), name = String(to == null ? '' : to).trim();
    if (!s || !name || Share.handoverOf(s)) return null;
    return updateSite(id, {
      handover: { to: name, at: Share.todayIso(), date: String(s.date || ''), days: dayRows(s), half: Object.assign({}, s.half || {}), askStop: String(s.askStop || '') },
      date: '', days: [{ date: '', staff: [] }], half: {}, askStop: Share.todayIso(), askSched: null
    });
  }
  function undoHandOver(id) {
    var s = getSite(id), h = s && Share.handoverOf(s);
    if (!h) return null;
    var days = Array.isArray(h.days) && h.days.length ? h.days : [{ date: String(h.date || ''), staff: [] }];
    return updateSite(id, { handover: null, date: String(h.date || ''), days: days, half: h.half || {}, askStop: String(h.askStop || '') });
  }
  // ---------- 일정: 인원 / 일차 / 준비 체크 ----------
  function dayRows(s) { return (s.days || []).map(function (d) { return { date: d.date, staff: d.staff.slice() }; }); }
  function addStaff(siteId, dayIndex, name) {
    var s = getSite(siteId); if (!s || !s.days[dayIndex]) return null;
    var v = String(name == null ? '' : name).trim();
    if (!v || s.days[dayIndex].staff.indexOf(v) !== -1) return s;
    var days = dayRows(s); days[dayIndex].staff.push(v);
    return updateSite(siteId, { days: days });
  }
  function removeStaff(siteId, dayIndex, name) {
    var s = getSite(siteId); if (!s || !s.days[dayIndex]) return null;
    var days = dayRows(s);
    days[dayIndex].staff = days[dayIndex].staff.filter(function (n) { return n !== name; });
    return updateSite(siteId, { days: days });
  }
  // 달력에서 고른 날짜들로 일차를 다시 짠다 (날짜순). 남아있는 날짜의 인원은 유지, 빠진 날의 인원은 버림.
  // 비면 1일차 한 줄(날짜 없음)만 남긴다. site.date 는 항상 첫날.
  function setDays(siteId, dates) {
    var s = getSite(siteId); if (!s) return null;
    var uniq = {};
    (dates || []).forEach(function (d) { if (Share.isIsoDate(d)) uniq[d] = true; });
    var sorted = Object.keys(uniq).sort();
    var staffByDate = {};
    s.days.forEach(function (d) { if (d.date) staffByDate[d.date] = d.staff.slice(); });
    var days = sorted.map(function (d) { return { date: d, staff: staffByDate[d] || [] }; });
    if (!days.length) days = [{ date: '', staff: (s.days[0] && !s.days[0].date) ? s.days[0].staff.slice() : [] }];
    return updateSite(siteId, { date: days[0].date, days: days });
  }
  // 마지막 일차 다음 날을 붙인다. 마지막 날짜가 비어있으면 빈 날짜로
  function addDay(siteId) {
    var s = getSite(siteId); if (!s) return null;
    var days = dayRows(s), last = days.length ? days[days.length - 1].date : '';
    days.push({ date: Share.addDays(last, 1), staff: [] });
    return updateSite(siteId, { days: days });
  }
  // 1일차(i=0)는 시작날짜 칸이 주인이라 여기서 못 지우고 못 바꾼다
  function removeDay(siteId, i) {
    var s = getSite(siteId); if (!s || i < 1 || !s.days[i]) return null;
    var days = dayRows(s); days.splice(i, 1);
    return updateSite(siteId, { days: days });
  }
  function setDayDate(siteId, i, iso) {
    var s = getSite(siteId); if (!s || i < 1 || !s.days[i]) return null;
    var days = dayRows(s); days[i].date = String(iso || '');
    return updateSite(siteId, { days: days });
  }
  // 총 필요 인원 (0 = 안 정함). 날짜별 배치 인원은 이 수와 견줘서 표시된다
  function setNeedStaff(siteId, n) {
    var s = getSite(siteId); if (!s) return null;
    return updateSite(siteId, { needStaff: Share.needStaffOf({ needStaff: n }) });
  }
  // ---------- AS·추가작업 (현장 안에 쌓는다 — 현장을 통째로 백업하므로 따로 보낼 것이 없다) ----------
  function addService(siteId, patch) {
    var s = getSite(siteId); if (!s) return null;
    var v = normalizeServices([Object.assign({ id: genId('v'), createdAt: Date.now() }, patch || {})])[0];
    updateSite(siteId, { services: (s.services || []).concat([v]) });
    return v;
  }
  function updateService(siteId, id, patch) {
    var s = getSite(siteId); if (!s) return null;
    var list = (s.services || []).map(function (v) {
      return v.id === id ? normalizeServices([Object.assign({}, v, patch, { id: v.id })])[0] : v;
    });
    updateSite(siteId, { services: list });
    return list.find(function (v) { return v.id === id; }) || null;
  }
  function removeService(siteId, id) {
    var s = getSite(siteId); if (!s) return null;
    return updateSite(siteId, { services: (s.services || []).filter(function (v) { return v.id !== id; }) });
  }

  function setFilmStage(siteId, k) {
    var s = getSite(siteId); if (!s) return null;
    return updateSite(siteId, { filmStage: Share.filmStageOf({ filmStage: k }) });
  }
  // 할 일 창의 '주문함' — 주문 전이면 '필름 주문'(2)으로 올린다. 이미 수령했으면 그대로
  // 안 시킨 번호 줄을 모두 오늘 주문으로 찍고 단계를 '필름 주문' 으로 (이미 찍힌 날짜는 그대로)
  function markFilmOrdered(siteId) {
    var s = getSite(siteId); if (!s) return null;
    var today = Share.todayIso();
    var films = (s.films || []).map(function (r) {
      var n = Object.assign({}, r);
      if (!Share.isIsoDate(n.orderedAt)) n.orderedAt = String(n.code || '').trim() ? today : '';
      return n;
    });
    return updateSite(siteId, { films: films, filmStage: Math.max(Share.filmStageOf(s), 2) });
  }
  // 필름 줄 하나 주문 표시 켜고 끄기 (2026-10-22). 번호 있는 줄이 모두 주문되면 단계도 '필름 주문'
  function setFilmOrdered(siteId, i, on) {
    var s = getSite(siteId); if (!s || !s.films[i]) return null;
    var films = s.films.map(function (r) { return Object.assign({}, r); });
    films[i].orderedAt = on ? Share.todayIso() : '';
    var coded = films.filter(function (r) { return String(r.code || '').trim(); });
    var all = coded.length && coded.every(function (r) { return Share.isIsoDate(r.orderedAt); });
    var patch = { films: films };
    if (all) patch.filmStage = Math.max(Share.filmStageOf(s), 2);
    return updateSite(siteId, patch);
  }
  // AS 챙길 것 체크 (2026-10-14)
  function setServiceToolReady(siteId, svcId, name, ready) {
    var s = getSite(siteId); if (!s) return null;
    var v = (s.services || []).find(function (x) { return x.id === svcId; }); if (!v) return null;
    var list = (v.toolsReady || []).filter(function (n) { return n !== name; });
    if (ready) list.push(name);
    return updateService(siteId, svcId, { toolsReady: list });
  }
  function toggleFilm(siteId, i) {
    var s = getSite(siteId); if (!s || !s.films[i]) return null;
    var films = s.films.map(function (r) { return Object.assign({}, r); });
    films[i].ready = !films[i].ready;
    return updateSite(siteId, { films: films });
  }
  function toggleSupply(siteId, i) {
    var s = getSite(siteId); if (!s || !s.supplies[i]) return null;
    var sup = s.supplies.map(function (r) { return Object.assign({}, r); });
    sup[i].ready = !sup[i].ready;
    return updateSite(siteId, { supplies: sup });
  }
  function addSupply(siteId, name) {
    var s = getSite(siteId); if (!s) return null;
    var v = String(name == null ? '' : name).trim();
    if (!v || s.supplies.some(function (r) { return r.name === v; })) return s;
    return updateSite(siteId, { supplies: s.supplies.concat([{ name: v, ready: false }]) });
  }
  /* 실리콘 (2026-10-24) — who: '' | 'me' | 'other', colors: ['백색', …].
     내가 쏠 때만 고른 색마다 부자재 '실리콘 <색>' 줄을 만들고, 빠진 색의 줄은 지운다 (체크 상태는 지킨다) */
  function setSilicone(siteId, who, colors) {
    var s = getSite(siteId); if (!s) return null;
    var before = Share.siliconeOf(s);
    var next = Share.siliconeOf({ silicone: { who: who, colors: colors } });
    var want = next.who === 'me' ? next.colors.map(Share.siliconeName) : [];
    var old = before.colors.map(Share.siliconeName);
    var sup = s.supplies.filter(function (r) { return old.indexOf(r.name) === -1 || want.indexOf(r.name) !== -1; })
      .map(function (r) { return Object.assign({}, r); });
    want.forEach(function (n) { if (!sup.some(function (r) { return r.name === n; })) sup.push({ name: n, ready: false }); });
    return updateSite(siteId, { silicone: next, supplies: sup });
  }
  function removeSupply(siteId, i) {
    var s = getSite(siteId); if (!s || !s.supplies[i]) return null;
    var sup = s.supplies.slice(); sup.splice(i, 1);
    return updateSite(siteId, { supplies: sup });
  }

  // ---------- 현장 후기 (2026-09-27) ----------
  function setReviewAnswer(siteId, question, text) {
    var s = getSite(siteId); if (!s) return null;
    var r = Share.normalizeReview(s.review);
    r.answers[question] = String(text == null ? '' : text);
    return updateSite(siteId, { review: r });
  }
  // 켜고 끈다. 이미 5개인데 새로 켜려 하면 false (안 들어감)
  function toggleReviewTag(siteId, tag) {
    var s = getSite(siteId); if (!s) return false;
    var r = Share.normalizeReview(s.review), t = String(tag || '').trim();
    if (!t) return false;
    var i = r.tags.indexOf(t);
    if (i !== -1) r.tags.splice(i, 1);
    else if (r.tags.length >= Share.REVIEW_TAG_MAX) return false;
    else r.tags.push(t);
    updateSite(siteId, { review: r });
    return true;
  }
  /* 후기 질문 제목 고치기. 답은 질문 문구로 찾기 때문에, 제목만 바꾸면 적어 둔 답이
     '(지난 질문)' 으로 갈라진다 — 모든 현장의 답을 새 제목으로 같이 옮긴다.
     빈 제목 · 다른 질문과 겹치는 제목 · 없는 질문은 false. 새 제목에 이미 답이 있던 현장은
     (지웠다 다시 만든 질문 등) 두 답을 줄바꿈으로 합친다 — 어느 쪽도 버리지 않는다 */
  function renameReviewQuestion(oldQ, newQ) {
    var list = (state.settings.reviewQuestions || []).slice();
    var i = list.indexOf(oldQ), to = String(newQ == null ? '' : newQ).trim();
    if (i === -1 || !to) return false;
    if (to === oldQ) return true;
    if (list.indexOf(to) !== -1) return false;
    list[i] = to;
    setSettings({ reviewQuestions: list });
    state.sites.forEach(function (s) {
      var r = Share.normalizeReview(s.review);
      if (!Object.prototype.hasOwnProperty.call(r.answers, oldQ)) return;
      var moved = r.answers[oldQ], had = r.answers[to] || '';
      delete r.answers[oldQ];
      r.answers[to] = had.trim() && moved.trim() ? had + '\n' + moved : (had.trim() ? had : moved);
      updateSite(s.id, { review: r });
    });
    return true;
  }
  // 후기 질문 순서: dir -1 위로, +1 아래로. 끝에서는 그대로
  function moveReviewQuestion(i, dir) {
    var list = (state.settings.reviewQuestions || []).slice(), j = i + dir;
    if (i < 0 || i >= list.length || j < 0 || j >= list.length) return false;
    var t = list[i]; list[i] = list[j]; list[j] = t;
    setSettings({ reviewQuestions: list });
    return true;
  }

  /* 🗑 지운 현장 (2026-10-28 사장님 — AS 를 지우려다 현장을 통째로 지웠다).
     지운 현장은 이 폰에 60일(최대 30곳) 보관해 두고 되살릴 수 있게 한다. 서버 백업은 지움 표시만 하고 내용은 남아 있어서
     되살리면 같은 id 로 다시 올리면(upsert) 지움 표시도 풀린다 */
  var TRASH_DAYS = 60, TRASH_MAX = 30;
  function cleanTrash(raw) {
    var cut = Date.now() - TRASH_DAYS * 86400000;
    return (Array.isArray(raw) ? raw : []).filter(function (t) { return t && t.site && t.site.id && (t.at || 0) > cut; }).slice(0, TRASH_MAX);
  }
  function toTrash(site) {
    if (!site) return;
    state.trash = cleanTrash([{ site: JSON.parse(JSON.stringify(site)), at: Date.now() }].concat((state.trash || []).filter(function (t) { return t.site.id !== site.id; })));
  }
  // opt.noTrash: 빈 현장 저절로 정리 — 지운 현장 목록을 빈 현장으로 채우지 않는다
  function deleteSite(id, opt) {
    if (!(opt && opt.noTrash)) toTrash(getSite(id));
    state.sites = state.sites.filter(function (s) { return s.id !== id; });
    commit({ op: 'delete', type: 'site', id: id });
  }
  /* 빈 현장 (2026-11-03): ＋ 현장 을 눌렀다가 아무것도 안 적고 나오면 이름 없는 현장이 남는다.
     아무 칸도 안 채웠고 일정·필름·AS·견적·현장업무·할 일 어디에도 안 쓰인 현장만 '빈 현장' 이다.
     기본값으로 들어가는 칸(작업 시작시간·입구차단기·부자재 목록·색)은 채운 걸로 치지 않는다 */
  function isBlankSite(s) {
    if (!s) return false;
    var t = function (v) { return String(v == null ? '' : v).trim(); };
    var filled = Share.FIELDS.some(function (f) {
      var v = s[f.key];
      if (f.type === 'select') return !!(v && ((t(v.v) && t(v.v) !== '미확인') || t(v.memo)));
      if (f.type === 'films') return Array.isArray(v) && v.some(function (r) { return r && (t(r.place) || t(r.code)); });
      if (f.type === 'contacts') return Array.isArray(v) && v.some(function (r) { return r && (t(r.name) || t(r.phone) || t(r.role)); });
      if (f.key === 'startTime' && t(v) === Share.DEFAULT_START_TIME) return false;
      if (f.key === 'barrier' && t(v) === Share.DEFAULT_BARRIER) return false;
      return !!t(v);
    });
    if (filled) return false;
    if ((s.days || []).some(function (d) { return d && (t(d.date) || (d.staff || []).length); })) return false;
    if ((s.services || []).length || t(s.quoteCode) || t(s.adminId)) return false;
    if ((s.supplies || []).some(function (r) { return r && r.ready; })) return false;
    if (Number(s.needStaff) > 0 || Number(s.laborBudget) > 0 || Share.dayNeedSum(s) > 0) return false;
    var r = s.review || {};
    if ((r.tags || []).length || Object.keys(r.answers || {}).some(function (k) { return t(r.answers[k]); })) return false;
    var si = s.silicone || {};
    if (si.who || (si.colors || []).length) return false;
    if ((s.settleManual || []).length || Object.keys(s.settleLog || {}).length || Object.keys(s.extraDone || {}).length) return false;
    if (Object.keys(s.checks || {}).some(function (k) { return !!s.checks[k]; })) return false;
    if (s.video) return false;   // 🎬 영상을 시작한 현장
    var used = (state.tasks || []).some(function (k) { return k && k.link && (k.link.id === s.id || k.link.siteId === s.id); });
    return !used;
  }
  function blankSitesOf(clientId) {
    return state.sites.filter(function (s) { return s.clientId === clientId && isBlankSite(s); });
  }

  function trashList() { return (state.trash || []).slice(); }
  // 되살리기: 거래처가 없어졌으면 '되살린 현장' 거래처로. 숨김도 풀어서 바로 목록에 보이게
  function restoreSite(id, fromServer) {
    var t = fromServer ? { site: fromServer } : (state.trash || []).find(function (x) { return x.site.id === id; });
    if (!t) return null;
    if (getSite(t.site.id)) { state.trash = (state.trash || []).filter(function (x) { return x.site.id !== t.site.id; }); persist(); return getSite(t.site.id); }
    var raw = Object.assign({}, t.site, { hide: false, updatedAt: Date.now() });
    if (!getClient(raw.clientId)) {
      var c = state.clients.find(function (x) { return x.name === '되살린 현장'; });
      if (!c) { c = addClient('되살린 현장'); }
      raw.clientId = c.id;
    }
    var site = normalizeSite(raw, state.settings.supplyDefaults);
    state.sites.push(site);
    state.trash = (state.trash || []).filter(function (x) { return x.site.id !== site.id; });
    commit({ op: 'upsert', type: 'site', id: site.id, data: site });
    return site;
  }
  /* 백업에는 있는데 이 폰에 없는 현장 찾기 — 폰의 다른 기록은 건드리지 않고 빠진 것만 더한다 (통째 복원과 다름).
     아직 서버로 안 간 '지움'이 있는 현장은 빼고 찾는다 (지운 걸 다시 살리면 안 된다) */
  function missingFromServer() {
    if (!state.settings.backupKey) return Promise.reject(new Error('백업키가 없습니다'));
    var pendingDel = {};
    (state.syncQueue || []).forEach(function (o) { if (o.op === 'delete' && o.type === 'site') pendingDel[o.id] = true; });
    return fetchWithTimeout(RESTORE_URL + '?key=' + encodeURIComponent(state.settings.backupKey), { method: 'GET' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(function (data) {
        var have = {};
        state.sites.forEach(function (x) { have[x.id] = true; });
        return (data.sites || []).filter(function (x) { return x && x.id && !have[x.id] && !pendingDel[x.id]; });
      });
  }

  // ---------- 사진 원본 저장소 (IndexedDB, 없으면 localStorage) ----------
  // 원본은 수백 KB 라 상태 JSON 에 넣으면 입력할 때마다 통째로 직렬화돼 느려지고 용량도 금방 찬다.
  var DB_NAME = 'sitenote', DB_STORE = 'photos', dbPromise = null;
  function idb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB 없음')); return; }
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(DB_STORE); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB 열기 실패')); };
    });
    return dbPromise;
  }
  function idbRun(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, mode), req = fn(tx.objectStore(DB_STORE));
        tx.oncomplete = function () { resolve(req ? req.result : undefined); };
        tx.onabort = tx.onerror = function () { reject(tx.error || new Error('사진 저장 실패')); };
      });
    });
  }
  function photoKey(id) { return KEY + '.photo.' + id; }
  function putFull(id, dataUrl) {
    return idbRun('readwrite', function (st) { return st.put(dataUrl, id); })
      .catch(function () { localStorage.setItem(photoKey(id), dataUrl); }); // IndexedDB 못 쓰는 브라우저
  }
  function getFull(id) {
    return idbRun('readonly', function (st) { return st.get(id); })
      .catch(function () { return null; })
      .then(function (v) {
        if (v) return v;
        try { return localStorage.getItem(photoKey(id)) || ''; } catch (e) { return ''; }
      });
  }
  function delFull(id) {
    return idbRun('readwrite', function (st) { return st.delete(id); })
      .catch(function () { /* 없으면 그만 */ })
      .then(function () { try { localStorage.removeItem(photoKey(id)); } catch (e) { /* 무시 */ } });
  }
  // 원본은 Airtable 한 칸 한도(10만자)에 맞춰 조각 행으로 나눠 보낸다.
  // 큐에는 본문 대신 '몇 번째 조각인지'만 넣고, 전송 직전에 원본에서 잘라 채운다 —
  // 그래야 백업 전까지 폰 저장소에 수백 KB 짜리 사본이 쌓이지 않는다.
  function chunkOps(photoId, parts) {
    var ops = [];
    for (var i = 0; i < parts; i++) ops.push({ op: 'upsert', type: 'photo', id: photoId + '#' + i, photoRef: photoId, part: i });
    return ops;
  }
  // 큐 항목 → 실제 전송할 op (조각 참조는 여기서 본문을 채움)
  function resolveOps(batch) {
    var cache = {};
    return Promise.all(batch.map(function (o) {
      if (!o.photoRef) return o;
      cache[o.photoRef] = cache[o.photoRef] || getFull(o.photoRef).then(function (url) {
        return Share.splitChunks(url, Share.PHOTO_CHUNK);
      });
      return cache[o.photoRef].then(function (chunks) {
        return { op: o.op, type: o.type, id: o.id, ts: o.ts, seq: o.seq,
                 data: { id: o.id, photoId: o.photoRef, i: o.part, chunk: chunks[o.part] || '' } };
      });
    }));
  }

  // ---------- 사진 (거래처 고정값) ----------
  function getPhoto(id) { return state.photos.find(function (p) { return p.id === id; }) || null; }
  function photosOf(clientId) {
    return state.photos.filter(function (p) { return p.clientId === clientId; })
      .sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
  }
  // photo = { name, thumb, dataUrl(원본), w, h, bytes }
  // 원본은 IndexedDB 에, 메타(+thumb)는 상태에 저장. 저장공간이 가득 차면 되돌리고 null.
  function addPhoto(clientId, photo) {
    var now = Date.now();
    var full = String((photo && photo.dataUrl) || '');
    var p = normalizePhoto(Object.assign({ id: genId('p'), clientId: clientId, createdAt: now }, photo, {
      dataUrl: '', parts: Math.ceil(full.length / Share.PHOTO_CHUNK), updatedAt: now
    }));
    return putFull(p.id, full).then(function () {
      state.photos.push(p);
      if (!commit({ op: 'upsert', type: 'photo', id: p.id, data: p })) throw new Error('quota');
      chunkOps(p.id, p.parts).forEach(enqueue);
      commit(null);
      return p;
    }).catch(function () {
      state.photos = state.photos.filter(function (x) { return x.id !== p.id; });
      state.syncQueue = state.syncQueue.filter(function (o) { return !(o.type === 'photo' && String(o.id).indexOf(p.id) === 0); });
      persist(); emit();
      return delFull(p.id).then(function () { return null; });
    });
  }
  // 사진 원본 (없으면 thumb 이라도)
  function photoData(id) {
    var p = getPhoto(id);
    if (!p) return Promise.resolve('');
    if (p.dataUrl) return Promise.resolve(p.dataUrl); // 구버전 사진
    return getFull(id).then(function (v) { return v || p.thumb || ''; });
  }
  function updatePhoto(id, patch) {
    var p = getPhoto(id);
    if (!p) return null;
    Object.assign(p, patch, { updatedAt: Date.now() });
    commit({ op: 'upsert', type: 'photo', id: p.id, data: p });
    return p;
  }
  function deletePhoto(id) {
    var p = getPhoto(id);
    var parts = (p && p.parts) || 0;
    state.photos = state.photos.filter(function (x) { return x.id !== id; });
    for (var i = 0; i < parts; i++) enqueue({ op: 'delete', type: 'photo', id: id + '#' + i });
    commit({ op: 'delete', type: 'photo', id: id });
    return delFull(id);
  }

  // ---------- 설정 ----------
  // 서버로 보내는 설정 칸 (settingsForSync 와 같다). 나머지 — 백업키·마지막 화면·마지막 탭·
  // 달력 보기 방식 — 는 이 폰(이 브라우저)에만 둔다
  var SYNCED_SETTINGS = ['questions', 'team', 'supplyDefaults', 'stockLow', 'filmVendors', 'people', 'reviewQuestions', 'reviewTags', 'serviceTools', 'taskRules', 'holds', 'taskPresets', 'income', 'evals', 'tracked', 'checks', 'recruitPick', 'trip', 'paySent', 'videoIntro'];
  function setSettings(patch) {
    Object.assign(state.settings, patch);
    if (patch && patch.questions) state.settings.questions = Object.assign({}, Share.DEFAULT_QUESTIONS, patch.questions);
    if (patch && patch.taskRules) state.settings.taskRules = Share.normalizeTaskRules(patch.taskRules);
    if (patch && patch.checks) state.settings.checks = Share.normalizeChecks(patch.checks);
    if (patch && patch.trip) state.settings.trip = Share.normalizeTripSettings(patch.trip, Share.todayIso());
    // 보내는 칸이 바뀐 때만 올린다 (2026-09-24).
    // 예전엔 화면만 옮겨도(lastView·lastTab) 설정 전체를 올렸다. 그래서 다른 브라우저에서 앱을
    // 열기만 해도 그쪽의 빈 팀원 명단·부자재 기본값이 백업을 덮어썼다 — 위젯이 네이버 브라우저로
    // 열었을 때 실제로 팀원 5명이 0명이 됐다. 새 폰에서 백업키를 넣을 때도 복원보다 먼저
    // 빈 설정이 올라갈 수 있었다. 그 밖의 변경은 저장만 하고, 기다리던 것이 있으면 보낸다
    var synced = !!patch && SYNCED_SETTINGS.some(function (k) { return k in patch; });
    commit(synced ? { op: 'upsert', type: 'settings', id: 'settings', data: settingsForSync() } : null);
  }

  // 팀원 이름 바꾸기 — 명단·기사 정보(이름이 열쇠)·모든 현장의 날짜별 인원·AS 담당을 한꺼번에 새 이름으로 옮긴다.
  // 명단에 없는 이름·이미 명단에 있는 이름·같은 이름·빈 이름은 아무것도 안 바꾸고 이유를 돌려준다.
  // 새 이름이 어떤 날 이미 들어 있으면(일당 기사) 중복 없이 합친다. 바뀐 현장만 백업 큐에 올린다.
  function renameStaff(oldName, newName) {
    var from = String(oldName == null ? '' : oldName).trim(), to = String(newName == null ? '' : newName).trim();
    if (!from || !to) return { ok: false, reason: '이름을 적어주세요' };
    if (from === to) return { ok: false, reason: '같은 이름입니다' };
    var team = (state.settings.team || []).slice();
    var at = team.indexOf(from);
    if (at === -1) return { ok: false, reason: '명단에 없는 이름입니다' };
    if (team.indexOf(to) !== -1) return { ok: false, reason: '이미 명단에 있는 이름입니다' };
    var swap = function (arr) {
      var out = [];
      (arr || []).forEach(function (n) { var v = n === from ? to : n; if (out.indexOf(v) === -1) out.push(v); });
      return out;
    };
    var changed = 0;
    state.sites.forEach(function (s) {
      var hit = false;
      s.days.forEach(function (d) { if (d.staff.indexOf(from) !== -1) { d.staff = swap(d.staff); hit = true; } });
      (s.services || []).forEach(function (v) { if ((v.staff || []).indexOf(from) !== -1) { v.staff = swap(v.staff); hit = true; } });
      if (hit) { s.updatedAt = Date.now(); enqueue({ op: 'upsert', type: 'site', id: s.id, data: s }); changed++; }
    });
    team[at] = to;
    var people = Object.assign({}, state.settings.people);
    if (people[from]) { people[to] = people[from]; delete people[from]; }
    var evals = Object.assign({}, state.settings.evals);   // 하루 평가도 새 이름으로 옮긴다
    if (evals[from]) { evals[to] = evals[from]; delete evals[from]; }
    var tracked = (state.settings.tracked || []).map(function (n) { return n === from ? to : n; });   // 작업내역 보는 사람도
    setSettings({ team: team, people: people, evals: evals, tracked: tracked });   // 저장 + 설정 백업 예약 (위에서 올린 현장 변경도 함께 나간다)
    return { ok: true, sites: changed };
  }

  // ---------- 동기화 ----------
  function pendingCount() { return state.syncQueue.length; }

  function scheduleFlush() {
    if (!state.syncQueue.length || !state.settings.backupKey) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { timer = null; flush(); }, DEBOUNCE_MS);
  }

  function fetchWithTimeout(url, opt) {
    if (typeof AbortController === 'undefined') return fetch(url, opt);
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, FETCH_TIMEOUT_MS);
    return fetch(url, Object.assign({ signal: ctrl.signal }, opt)).finally(function () { clearTimeout(t); });
  }

  // 큐를 서버로 전송. 성공하면 전송한 항목만 큐에서 제거 (전송 중 새로 들어온 변경은 남김)
  function flush() {
    if (flushing) return Promise.resolve(false);
    if (!state.syncQueue.length) return Promise.resolve(true);
    if (!state.settings.backupKey) return Promise.resolve(false);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve(false);

    flushing = true;
    var batch = state.syncQueue.slice();
    return resolveOps(batch)
      .then(function (ops) {
        return fetchWithTimeout(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: state.settings.backupKey, ops: ops }) });
      })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json().catch(function () { return {}; });
      })
      .then(function () {
        // 전송한 것과 동일한(seq 같은) 항목만 제거 — 전송 중 갱신된 항목은 seq 가 달라 남는다
        var sentSeq = {};
        batch.forEach(function (o) { sentSeq[o.seq] = true; });
        state.syncQueue = state.syncQueue.filter(function (o) { return !sentSeq[o.seq]; });
        state.lastSyncAt = Date.now();
        state.lastSyncError = '';
        flushing = false;
        persist(); emit();
        if (state.syncQueue.length) scheduleFlush();
        return true;
      })
      .catch(function (err) {
        state.lastSyncError = String(err && err.message || err);
        flushing = false;
        persist(); emit();
        return false;
      });
  }

  // 서버에서 전체를 받아 폰 데이터를 교체. force 가 아니면 폰에 데이터가 있을 때 거부(null)
  function restore(force) {
    if (!state.settings.backupKey) return Promise.reject(new Error('백업키가 없습니다'));
    if (!force && (state.clients.length || state.sites.length)) return Promise.resolve(null);
    var url = RESTORE_URL + '?key=' + encodeURIComponent(state.settings.backupKey);
    return fetchWithTimeout(url, { method: 'GET' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var keep = { backupKey: state.settings.backupKey, lastTab: state.settings.lastTab,
          lastView: state.settings.lastView, calShow: state.settings.calShow, smsSiteName: state.settings.smsSiteName };
        var ds = data.settings || {};
        state.settings = Object.assign(defaultSettings(), { team: ds.team, supplyDefaults: ds.supplyDefaults, stockLow: ds.stockLow, filmVendors: ds.filmVendors }, keep);
        if (!Array.isArray(state.settings.filmVendors)) state.settings.filmVendors = [];
        state.settings.people = normalizePeople(ds.people);   // 예전 백업엔 없다 → 빈 표
        if (!Array.isArray(state.settings.team)) state.settings.team = [];
        if (!Array.isArray(state.settings.supplyDefaults)) state.settings.supplyDefaults = defaultSettings().supplyDefaults;
        state.settings.questions = Object.assign({}, Share.DEFAULT_QUESTIONS, ds.questions || {});
        // 후기 질문·태그 (2026-09-27) — 예전 백업엔 없다 → 기본값
        state.settings.reviewQuestions = stringList(ds.reviewQuestions, Share.DEFAULT_REVIEW_QUESTIONS);
        state.settings.reviewTags = stringList(ds.reviewTags, Share.DEFAULT_REVIEW_TAGS);
        state.settings.serviceTools = stringList(ds.serviceTools, DEFAULT_SERVICE_TOOLS);   // 예전 백업엔 없다 → 기본값
        state.settings.taskPresets = stringList(ds.taskPresets, DEFAULT_TASK_PRESETS);
        state.settings.taskRules = Share.normalizeTaskRules(ds.taskRules);
        state.settings.holds = Share.normalizeHolds(ds.holds, Share.todayIso());
        state.settings.income = Share.normalizeIncome(ds.income);   // 예전 백업엔 없다 → 빈 표
        state.settings.evals = Share.normalizeEvals(ds.evals);      // 팀원 하루 평가 (2026-10-23) — 예전 백업엔 없다
        state.settings.tracked = stringList(ds.tracked, []);         // 작업내역 보는 팀원 (2026-10-24)
        state.settings.checks = Share.normalizeChecks(ds.checks);     // 업체 확인 질문 (2026-11-01) — 예전 백업엔 없다
        state.settings.trip = Share.normalizeTripSettings(ds.trip, Share.todayIso());   // 🚗 내 동선 (12/8)
        state.settings.paySent = Share.normalizePaySent(ds.paySent, Share.todayIso());   // 💸 페이 보낸 표시 (12/10)
        state.settings.videoIntro = typeof ds.videoIntro === 'string' ? ds.videoIntro : null;   // 🎬 영상 소개 글 (12/31)
        state.clients = (data.clients || []).map(normalizeClient);
        // 할 일 (2026-10-14) — 옛 서버(할일 표 없음)는 tasks 를 안 준다. 그때는 폰의 할 일을 지우지 않는다
        if (Array.isArray(data.tasks)) state.tasks = normalizeTasks(data.tasks);
        state.sites = (data.sites || []).map(function (r) { return normalizeSite(r, state.settings.supplyDefaults); });
        var metas = [], chunksById = {};
        (data.photos || []).forEach(function (r) {
          if (!r || !r.id) return;
          if (r.photoId) (chunksById[r.photoId] = chunksById[r.photoId] || []).push(r);
          else metas.push(normalizePhoto(r));
        });
        state.photos = metas;
        var fulls = metas.map(function (m) {
          var joined = Share.joinChunks(chunksById[m.id]);
          return joined ? putFull(m.id, joined).catch(function () { /* 저장 실패해도 나머지는 복원 */ }) : null;
        }).filter(Boolean);
        state.syncQueue = [];
        state.lastSyncAt = Date.now();
        state.lastSyncError = '';
        persist(); emit();
        return Promise.all(fulls).then(function () {
          return { clients: state.clients.length, sites: state.sites.length, photos: state.photos.length };
        });
      });
  }

  function onChange(fn) {
    listeners.push(fn);
    return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
  }

  // 온라인 복귀 시 재시도
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('online', function () { if (state) flush(); });
  }

  var Store = {
    get state() { return state; },
    load: load,
    clients: clients, getClient: getClient, addClient: addClient, updateClient: updateClient,
    renameClient: renameClient, reorderClients: reorderClients, deleteClient: deleteClient,
    trashList: trashList, restoreSite: restoreSite, missingFromServer: missingFromServer,
    getSite: getSite, sitesOf: sitesOf, addSite: addSite, filmAskDefaults: filmAskDefaults, updateSite: updateSite, handOverSite: handOverSite, undoHandOver: undoHandOver, deleteSite: deleteSite, isBlankSite: isBlankSite, blankSitesOf: blankSitesOf,
    setReviewAnswer: setReviewAnswer, toggleReviewTag: toggleReviewTag,
    renameReviewQuestion: renameReviewQuestion, moveReviewQuestion: moveReviewQuestion,
    addStaff: addStaff, removeStaff: removeStaff, setDays: setDays, addDay: addDay, removeDay: removeDay, setDayDate: setDayDate,
    addService: addService, updateService: updateService, removeService: removeService, setServiceToolReady: setServiceToolReady,
    tasks: tasks, getTask: getTask, addTask: addTask, setTaskOrder: setTaskOrder, updateTask: updateTask, deleteTask: deleteTask,
    completeTask: completeTask, uncompleteTask: uncompleteTask, markFilmOrdered: markFilmOrdered, setFilmOrdered: setFilmOrdered,
    setHold: setHold, toggleHold: toggleHold, addIncome: addIncome, updateIncome: updateIncome, deleteIncome: deleteIncome,
    addClientNote: addClientNote, updateClientNote: updateClientNote, deleteClientNote: deleteClientNote,
    setNeedStaff: setNeedStaff, setFilmStage: setFilmStage, toggleFilm: toggleFilm, toggleSupply: toggleSupply, addSupply: addSupply, setSilicone: setSilicone, removeSupply: removeSupply,
    getPhoto: getPhoto, photosOf: photosOf, addPhoto: addPhoto, updatePhoto: updatePhoto, deletePhoto: deletePhoto,
    photoData: photoData,
    setSettings: setSettings, renameStaff: renameStaff,
    pendingCount: pendingCount, flush: flush, restore: restore,
    onChange: onChange,
    SYNC_URL: SYNC_URL, RESTORE_URL: RESTORE_URL
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Store;
  else root.Store = Store;
})(typeof window !== 'undefined' ? window : this);
