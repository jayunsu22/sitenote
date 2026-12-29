// share.js — 순수 함수 모음 (화면·저장소에 의존하지 않음)
// 현장 항목 정의, 빈값 판정, 업자 질문/팀원 공유 문구 생성, 정렬, 색상 순환, 동기화 큐 병합
// 브라우저에서는 전역 Share, node에서는 module.exports 로 노출
(function (root) {
  'use strict';

  // 항목 정의 — 화면 순서 = 배열 순서 = 문구 출력 순서
  // type: text | date | select | films | link | multiline
  // question: 값이 비어있을 때 업자에게 보낼 기본 질문 문구
  //           (name/calRegion/quoteUrl/photoUrl/memo 는 우리가 채우는 칸이라 질문 대상 아님)
  var FIELDS = [
    // 동/호수·평형 칸은 뺐다(2026-09-17). '군포 우륵아파트 704동 606호' 처럼
    // 현장명에 같이 적는 게 빠르다. 예전에 저장한 값은 titleLine 이 그대로 붙여준다.
    // 현장주소 칸도 뺐다(2026-09-17). 네비에 직접 넣는 게 빠르다.
    { key: 'name',    label: '현장명',        type: 'text' },
    // 발주처 담당자 (2026-10-14) — 이 현장을 맡긴 쪽 사람들(현장소장·집주인·경리 …). 여러 명.
    // 우리가 채우는 칸이라 질문 대상이 아니다. 팀원 공유는 체크했을 때만 나간다(고객 번호가 기사님께 퍼지지 않게)
    { key: 'owners',  label: '발주처 담당자', type: 'contacts', shareLabel: '🏢 발주처 담당자' },
    // 달력지역 - 일정 화면 '지역 보기' 칸에 뜰 이름. 비워두면 현장명에서 알아서 뽑는다.
    // 뽑은 게 마음에 안 들 때('인천'만 잡힌다든지) 여기에 직접 적으면 그게 뜬다.
    // 공유 문구에는 안 나간다 - 우리가 일정 잡으려고 쓰는 칸이라 업자·팀원과 상관없다
    { key: 'calRegion', label: '달력지역',     type: 'text' },
    // 시공날짜: 달력에서 여러 날을 고를 수 있다(1일차, 2일차…). 값은 첫날(days[0].date)이고 전체는 site.days 에 있다
    { key: 'date',    label: '시공날짜',      type: 'date',   question: '시공 날짜 언제인가요?' },
    { key: 'pwLobby', label: '공동현관 비번', type: 'text',   question: '공동현관 비번 알려주세요' },
    { key: 'pwUnit',  label: '세대 비번',     type: 'text',   question: '세대 현관 비번 알려주세요' },
    // 입구차단기 (2026-09-28) — 단지 입구 차량 차단기. 경비호출이 대부분이고, 비번을 누르는 단지도 있다.
    // 새 현장·예전 현장 모두 '경비호출' 로 채워져 있다(DEFAULT_BARRIER). 비번이면 고쳐 적는다
    { key: 'barrier', label: '입구차단기',    type: 'text',   question: '입구 차단기는 어떻게 통과하나요? (경비호출 / 비번)',
      placeholder: '예: 경비호출 / 비번 1234#' },
    { key: 'gate',    label: '출입구',        type: 'text',   question: '방문객 차량 출입구가 따로 있나요?' },
    { key: 'carReg',  label: '차량등록',      type: 'select', question: '출입 시 차량등록이 필요한가요?',
      options: ['미확인', '필요', '불필요'], shareLabel: '차량등록' },
    { key: 'parking', label: '주차',          type: 'text',   question: '주차는 어디에 하면 되나요?' },
    { key: 'cargoEv', label: '화물 엘리베이터', type: 'select', question: '짐 옮길 때 화물 엘리베이터 사용해야 하나요?',
      options: ['미확인', '사용', '일반사용'], shareLabel: '화물EV' },
    // 작업 시작시간 — 우리가 알려 주는 칸이라 질문 대상이 아니다. 새 현장은 아래 기본 문구로 채워진다
    { key: 'startTime', label: '작업 시작시간', type: 'text', placeholder: '예: 오전 8시 시작합니다' },
    { key: 'toilet',  label: '화장실',        type: 'text',   question: '화장실 사용할 곳 위치 알려주세요' },
    // 특이사항 전달 - 팀원에게 꼭 알려줄 주의점("앞집이 예민함, 조심조심 들어올 것").
    // 우리가 채우는 칸이라 question 없음. 공유 문구에는 ⚠ 붙여서 나감.
    { key: 'note',    label: '특이사항 전달', type: 'multiline', shareLabel: '⚠ 특이사항',
      placeholder: '팀원에게 전달할 주의점 (예: 앞집이 예민함, 조심조심 들어올 것)' },
    { key: 'films',   label: '필름/시공위치', type: 'films',  question: '시공 위치별 필름 번호 알려주세요' },
    // 현장사진 링크 - 블로그자동화(현장 품질관리)에서 뽑은 사진 갤러리 주소를 붙여넣는 칸.
    // 업자에게 물어볼 항목이 아니라 우리가 채우는 칸이라 question 이 없다.
    // 견적서 링크 - 현장견적 앱에서 '링크 복사'한 주소를 붙여넣는 칸 (2026-09-23).
    // 서버에서 자동으로 끌어오지 않고 손으로 붙여넣는다: 붙여넣기 한 번이면 끝이고
    // 통신·백업키가 없어도 되고, 예전에 발행해 둔 견적도 그냥 붙이면 된다.
    { key: 'quoteUrl', label: '견적서',       type: 'link', placeholder: '견적서 링크 붙여넣기' },
    { key: 'photoUrl', label: '현장사진',     type: 'link', placeholder: '사진 링크 붙여넣기' },
    { key: 'memo',    label: '메모',          type: 'multiline' }
  ];

  // 현장을 새로 만들면 이 문구가 '작업 시작시간' 칸에 들어가 있다 (거의 늘 같아서 매번 적기 번거롭다)
  var DEFAULT_START_TIME = '오전 8시 시작합니다';
  // 새 현장의 '입구차단기' 칸 기본값
  var DEFAULT_BARRIER = '경비호출';

  var FIELD_MAP = {};
  FIELDS.forEach(function (f) { FIELD_MAP[f.key] = f; });

  var DEFAULT_QUESTIONS = {};
  FIELDS.forEach(function (f) { if (f.question) DEFAULT_QUESTIONS[f.key] = f.question; });

  var COLOR_COUNT = 8;
  // 거래처 탭 색 (2026-10-18) — 업체마다 탭에 색을 줘서 한눈에 갈린다. -1 = 기본(색 없음)
  var TAB_COLORS = 8;
  function tabColorOf(client) {
    var n = parseInt(client && client.tabColor, 10);
    return (n >= 0 && n < TAB_COLORS) ? n : -1;
  }

  // 사진(명함·단가표 등) — 저장 전 자동 축소 기준
  // 단가표 숫자가 읽히려면 해상도가 중요하므로 품질보다 픽셀을 먼저 지킨다.
  var PHOTO_MAX_BYTES = 600 * 1024;  // 원본 보관 한도
  var PHOTO_MAX_DIM = 2000;          // 긴 변 기준 픽셀
  var PHOTO_MIN_DIM = 1000;          // 용량이 안 맞아도 여기보다 작게는 안 줄인다
  // 목록 격자에 쓰는 작은 그림 — 폰 저장소(localStorage)와 Airtable 한 칸에 그대로 들어간다
  var PHOTO_THUMB_DIM = 400;
  var PHOTO_THUMB_BYTES = 40 * 1024;
  // Airtable 롱텍스트 한 칸은 10만자 한도 → 원본 base64 는 이 크기로 잘라 여러 행에 나눠 백업
  var PHOTO_CHUNK = 90000;

  // 긴 문자열을 size 글자씩 자름
  function splitChunks(str, size) {
    var out = [];
    str = String(str || '');
    for (var i = 0; i < str.length; i += size) out.push(str.slice(i, i + size));
    return out;
  }
  // 조각 행([{i, chunk}])을 순서대로 붙여 원래 문자열로. 빠진 번호가 있으면 '' (불완전한 백업은 버림)
  function joinChunks(rows) {
    var list = (rows || []).slice().sort(function (a, b) { return (a.i || 0) - (b.i || 0); });
    for (var i = 0; i < list.length; i++) if ((list[i].i || 0) !== i) return '';
    return list.map(function (r) { return r.chunk || ''; }).join('');
  }

  // 'data:image/jpeg;base64,...' 의 실제 바이트 수
  function dataUrlBytes(url) {
    var i = String(url || '').indexOf(',');
    if (i < 0) return 0;
    var b64 = url.slice(i + 1);
    var pad = b64.slice(-2) === '==' ? 2 : b64.slice(-1) === '=' ? 1 : 0;
    return Math.max(0, Math.floor(b64.length * 3 / 4) - pad);
  }

  // 이미지 data URL 인지 확인 (복원 데이터에 엉뚱한 값이 와도 <img> 에 넣지 않도록)
  function isImageDataUrl(url) {
    return /^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(String(url || ''));
  }

  // 파일 크기 표기 (12KB / 1.2MB)
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + 'B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + 'KB';
    return (n / 1024 / 1024).toFixed(1) + 'MB';
  }

  function str(v) { return (v == null ? '' : String(v)).trim(); }
  // 필름 시공위치는 칸 안에서 엔터로 줄을 나눠 적는다 (2026-11-10). 한 줄로 나갈 때는 ' · ' 로 잇는다
  function placeLine(v) { return str(v).split(/\s*\n+\s*/).filter(Boolean).join(' · '); }

  // 붙여넣은 링크를 눌러서 열 수 있는 주소로. 주소창에서 복사하면 http(s) 가 빠지는 경우가
  // 많은데, 그대로 카톡에 보내면 링크로 안 잡히는 일이 있어 없으면 https:// 를 붙인다.
  function linkUrl(v) {
    var u = str(v);
    if (!u) return '';
    return /^https?:\/\//i.test(u) ? u : 'https://' + u.replace(/^\/+/, '');
  }

  // 비어있음 판정: 텍스트는 공백 제거 후 빈 문자열, 선택형은 '미확인', films는 코드가 있는 줄이 하나도 없음
  function isEmpty(site, key) {
    if (key === WORKER_KEY) return !workerLink(site);
    var f = FIELD_MAP[key];
    if (!f || !site) return true;
    var v = site[key];
    if (f.type === 'select') return !v || str(v.v) === '' || v.v === '미확인';
    if (f.type === 'films') return !Array.isArray(v) || !v.some(function (r) { return r && str(r.code) !== ''; });
    if (f.type === 'contacts') return !ownerRows(v).length;
    return str(v) === '';
  }

  /* 기사접속 링크 (2026-10-22) — 현장업무(관리자 앱)에 연결된 현장이면 기사님이 여는 작업 화면 주소.
     관리자 앱의 [기사접속 링크복사] 와 같은 주소다 (songil /w/<현장업무 id>?n=<현장명 base64url>).
     팀원 공유 문구에 비번과 같이 실어 보낸다 — 따로 복사해 두 번 붙여넣던 걸 한 번에.
     FIELDS 칸이 아니라 현장명 줄의 체크로 고른다. 연결 안 된 현장은 '' */
  var WORKER_KEY = 'workerLink';
  var WORKER_APP_URL = 'https://songil.netlify.app/w/';
  function base64Url(text) {
    var bin = unescape(encodeURIComponent(String(text || '')));
    var b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64');
    return b64.split('+').join('-').split('/').join('_').split('=').join('');
  }
  /* 👥 현장사진 팀원 공유 (12/9 사장님: 체크하면 팀원에게 자동으로) — site.sceneShare = 공유 코드(켜짐) / '' (꺼짐).
     사진은 현장사진 앱(songil /p)이 공유사진 표에 올리고, 팀원은 songil /t/<코드> 로 본다 (시공사진 보기 화면과 같은 것) */
  var SCENE_VIEW_URL = 'https://songil.netlify.app/t/';
  function sceneLink(site) {
    var c = str(site && site.sceneShare);
    if (!/^[A-Za-z0-9]{6,16}$/.test(c)) return '';
    var t = titleLine(site);
    return SCENE_VIEW_URL + c + '?n=' + base64Url(((t && t !== '(이름없음)' ? t : '') + ' 현장사진').trim().slice(0, 70));
  }
  function workerLink(site) {
    var id = str(site && site.adminId);
    if (!id) return '';
    var t = titleLine(site);
    return WORKER_APP_URL + encodeURIComponent(id) + (t && t !== '(이름없음)' ? '?n=' + base64Url(t) : '');
  }

  // 제목 줄: 현장명 동호수 평형 (빈 것 생략)
  // 동/호수·평형 칸이 없어진 뒤로는 현장명에 같이 적으므로, 현장명에 이미 들어있는 값은 다시 붙이지 않는다
  // (예전 데이터: unit='2동 501호' + 새로 적은 name='… 2동 501호' → 두 번 나오던 문제)
  function titleLine(site) {
    var name = str(site.name);
    var squash = function (s) { return s.replace(/\s+/g, ''); };
    var parts = [name];
    [str(site.unit), str(site.size)].forEach(function (v) {
      if (v && squash(name).indexOf(squash(v)) === -1) parts.push(v);
    });
    parts = parts.filter(Boolean);
    return parts.length ? parts.join(' ') : '(이름없음)';
  }

  /* 내비에 붙여넣을 주소 (2026-10-08). 현장명을 쓴다 — 주소 칸은 없애고 현장명에
     '군포 우륵아파트 704동 606호 30평' 처럼 적는다. 내비 검색은 아파트 이름과 동까지면 충분하고,
     '606호' '30평' 이 붙으면 검색이 안 되거나 엉뚱한 데가 나온다. 그래서 호수·평형은 뺀다.
     예전에 적어둔 주소 칸이 있으면 그걸 먼저 쓴다. 동이 따로 칸(unit)에 있으면 붙여준다. */
  function navAddress(site) {
    if (!site) return '';
    var base = str(site.address) || str(site.name);
    var 빼기 = function (t) {
      return t.replace(/(^|\s)\d+\s*호(?=[\s,)]|$)/g, '$1').replace(/\s*\d+(\.\d+)?\s*평(형)?/g, '')
        .replace(/\s*\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
    };
    var out = 빼기(base);
    var 동 = /(\d+)\s*동/.exec(str(site.unit));
    if (동 && !/\d+\s*동/.test(out)) out += ' ' + 동[1] + '동';
    return out.trim();
  }

  // 필름 번호만 한 줄에 하나씩. 대리점에 주문할 때 붙여넣는 용도라 시공위치는 뺀다.
  // 같은 번호가 여러 줄이면 한 번만(주문은 품목 목록이지 시공 목록이 아니다).
  // ☑ 된 줄이 하나라도 있으면 그 줄들만 복사한다 (골라서 주문). 하나도 없으면 전부.
  function filmOrderText(site) {
    var seen = {};
    var rows = ((site && site.films) || []).filter(function (r) { return r && str(r.code) !== ''; });
    var picked = rows.filter(function (r) { return r.ready; });
    if (picked.length) rows = picked;
    // 같은 필름인지는 대소문자·띄어쓰기를 무시하고 본다 ('예림 hp602' = '예림  HP602').
    // 적힌 모양은 처음 나온 줄 그대로 쓴다. 필요량(qty, 2026-11-01)은 번호 뒤에 — 같은 번호 줄들의 필요량을 ' + ' 로
    var order = [], qtys = {};
    rows.forEach(function (r) {
      var c = str(r.code), k = c.replace(/\s+/g, ' ').toLowerCase();
      if (!seen[k]) { seen[k] = c; order.push(k); qtys[k] = []; }
      var q = str(r.qty);
      if (q && qtys[k].indexOf(q) === -1) qtys[k].push(q);
    });
    return order.map(function (k) { return seen[k] + (qtys[k].length ? ' ' + qtys[k].join(' + ') : ''); }).join('\n');
  }
  // 필름 필요량 (2026-11-01 사장님) — 줄마다 드롭다운. 주문 문자에 번호 뒤로 들어간다
  var FILM_QTYS = ['5m 이상', '10m 이상', '15m 이상', '30m 이상', '1롤', '2롤', '3롤', '4롤', '5롤'];
  // 필름 '줄 추가' 에 들어갈 새 줄 (2026-09-29): 시공위치는 빈칸, 필름명은 바로 위 줄 것.
  // 시공위치만 다르고 필름은 같은 경우가 많다. 위 줄 필름이 비었으면 그 위에서 마지막으로 적은 것
  function newFilmRow(films) {
    var list = Array.isArray(films) ? films : [];
    var code = '';
    for (var i = list.length - 1; i >= 0 && !code; i--) code = str(list[i] && list[i].code);
    return { place: '', code: code, ready: false };
  }

  // 'YYYY-MM-DD' → 'M/D'
  function shortDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(iso));
    if (!m) return str(iso);
    return parseInt(m[2], 10) + '/' + parseInt(m[3], 10);
  }

  /* 필름 주문 문자 본문 (2026-10-19) — 받는 사람이 어느 현장인지 바로 알게 제목 한 줄을 붙인다.
     필름명은 filmOrderText 와 같은 규칙(☑ 체크한 줄이 있으면 그것만, 같은 번호는 한 번) */
  function filmOrderMessage(site) {
    var 필름 = filmOrderText(site);
    if (!필름) return '';
    var 이름 = titleLine(site);
    return (이름 && 이름 !== '(이름없음)' ? '[' + 이름 + ']\n' : '') + 필름;
  }
  /* 주문처에 보내는 문자 (2026-11-01 사장님) — 💬·📨·텔레그램 버튼 모두 이 모양.
     첫 줄 인사 → (퀵서비스용 현장주소를 켰을 때만 [현장명]) → 필름 번호·필요량 */
  var ORDER_HELLO = '필름주문이요.. 내일 오전에 갈께요.';
  /* 필름 줄 아래 주문 기록 (2026-11-01 사장님: 각 필름 밑에 따로) — site.filmOrders = [{at, to, items:'ps170 1롤 · px450 30m 이상'}]
     이 번호(code)의 조각만 골라 '11/1 멋진필름·주문담당 ps170 1롤 주문' 으로. 같은 번호가 여러 줄이면 부르는 쪽이 첫 줄에만 단다 */
  function filmOrderLines(site, code) {
    var k = filmKey(code);
    if (!k) return [];
    var out = [];
    ((site && site.filmOrders) || []).forEach(function (o) {
      if (!o) return;
      str(o.items).split(' · ').forEach(function (piece) {
        // 'ps170 1롤 + 10m 이상' → 뒤의 필요량을 떼고 번호만 비교
        var 번호 = str(piece).replace(/(\s*\+?\s*(\d+m 이상|\d+롤))+$/, '');
        if (filmKey(번호) !== k) return;
        out.push([o.at ? shortDate(o.at) : '', o.to, str(piece), '주문'].filter(Boolean).join(' '));
      });
    });
    return out;
  }
  /* 🎞 추가 주문 (2026-11-11 사장님: 주문을 보낸 뒤 필름을 더 적고 [저장] 하면 그 필름만 주문 문자).
     아직 주문 안 한 줄 = 번호·필요량이 다 있고, orderedAt 이 없고, 지난 주문 기록(filmOrders)의 '번호 필요량' 조각과도 안 맞는 줄.
     조각 하나는 줄 하나만 지운다 (ps170 2롤 을 한 번 주문했는데 ps170 2롤 줄이 둘이면 하나는 새 것). 돌려주는 값 = 줄 번호들 */
  function filmPendingRows(site) {
    if (handoverOf(site)) return [];   // 넘긴 현장은 우리가 주문하지 않는다
    var pieces = [];
    ((site && site.filmOrders) || []).forEach(function (o) {
      str(o && o.items).split(' · ').forEach(function (p) { p = str(p).replace(/\s+/g, ' ').toLowerCase(); if (p) pieces.push(p); });
    });
    var out = [];
    ((site && site.films) || []).forEach(function (r, i) {
      if (!r || !str(r.code) || !str(r.qty) || isIsoDate(str(r.orderedAt))) return;
      var key = (str(r.code) + ' ' + str(r.qty)).replace(/\s+/g, ' ').toLowerCase();
      var at = pieces.indexOf(key);
      if (at >= 0) { pieces.splice(at, 1); return; }
      out.push(i);
    });
    return out;
  }
  // 이 현장에 마지막으로 주문한 곳 { to: '에이엔디·주문담당', phone } — 설정 › 필름 주문처에서 번호를 찾는다 (없으면 null)
  function filmLastVendor(site, settings) {
    var orders = ((site && site.filmOrders) || []).filter(function (o) { return o && str(o.to); });
    if (!orders.length) return null;
    var to = str(orders[orders.length - 1].to), hit = null;
    filmVendors(settings).forEach(function (v) {
      v.people.forEach(function (p) { if (!hit && p.phone && (v.name + '·' + (p.name || '담당자')) === to) hit = { to: to, phone: p.phone }; });
    });
    return hit || { to: to, phone: '' };
  }
  function filmOrderSms(site, withSite) {
    var 필름 = filmOrderText(site);
    if (!필름) return '';
    return ORDER_HELLO + '\n' + (withSite ? filmOrderMessage(site) : 필름);
  }

  /* 전화·문자 주소 (2026-10-19) — 번호가 붙는 자리는 어디든 📞 와 💬 를 같이 단다.
     번호에서 숫자와 +(국가번호) 만 남긴다. 번호가 없으면 빈 문자열 — 부르는 쪽에서 버튼을 흐리게 한다.
     문자 본문의 구분자는 폰마다 다르다: 아이폰 sms:번호&body=… / 안드로이드 sms:번호?body=… */
  function phoneDigits(phone) { return str(phone).replace(/[^0-9+]/g, ''); }
  function telHref(phone) {
    var num = phoneDigits(phone);
    return num ? 'tel:' + num : '';
  }
  function smsHref(phone, body, ios) {
    var num = phoneDigits(phone);
    if (!num) return '';
    var 본문 = str(body);
    return 'sms:' + num + (본문 ? (ios ? '&' : '?') + 'body=' + encodeURIComponent(본문) : '');
  }
  function isIosUA(ua) { return /iP(hone|ad|od)/.test(str(ua)); }

  // FIELDS 순서대로, 선택된 키만 남김
  function orderedKeys(keys) {
    var set = {};
    (keys || []).forEach(function (k) { set[k] = true; });
    return FIELDS.map(function (f) { return f.key; }).filter(function (k) { return set[k]; });
  }

  // 업자에게 질문: 선택된 키 중 비어있는 항목의 질문 문구만. 질문할 게 없으면 ''
  function buildQuestion(site, keys, questions) {
    var q = questions || DEFAULT_QUESTIONS;
    var lines = orderedKeys(keys)
      // 질문 문구가 정의된 항목만 (name/note/photoUrl/memo 처럼 우리가 채우는 칸은 제외)
      .filter(function (k) { return DEFAULT_QUESTIONS[k] && isEmpty(site, k); })
      .map(function (k) { return '- ' + (str(q[k]) || DEFAULT_QUESTIONS[k]); });
    if (!lines.length) return '';
    return ['[' + titleLine(site) + ']'].concat(lines).join(ITEM_GAP);
  }
  /* 복사 문구의 항목 사이 (2026-09-28): 빈 줄 하나. 카톡에서 줄이 붙어 있으면 항목이 한 덩어리로
     보여 눈에 안 들어온다 — 팀원 공유·업자 질문 두 문구에 쓴다 */
  var ITEM_GAP = '\n\n';

  function selectLine(f, v) {
    var memo = str(v.memo);
    return f.shareLabel + ' ' + v.v + (memo ? ' (' + memo + ')' : '');
  }

  // 팀원에게 공유: 선택된 키 중 채워진 항목만. 제목 줄은 항상 포함(날짜는 date 선택 시 제목 줄 뒤에)
  // 현장 정보 줄 (주소·비번·출입·주차·필름 …) — has 에 켜진 칸만, FIELDS 순서로.
  // 팀원 공유 문구와 AS 지시 문구가 같이 쓴다
  // 발주처 담당자 중 이름이나 번호가 있는 줄만
  function ownerRows(v) {
    return (Array.isArray(v) ? v : []).filter(function (r) { return r && (str(r.name) || str(r.phone)); });
  }
  function ownerLine(r) {
    return (str(r.name) + (str(r.role) ? '(' + str(r.role) + ')' : '') + ' ' + str(r.phone)).trim();
  }
  function infoLines(site, has) {
    var lines = [];
    if (has.owners) lines.push(FIELD_MAP.owners.shareLabel + ':\n' + ownerRows(site.owners).map(ownerLine).join('\n'));
    if (has.address) lines.push('📍 ' + str(site.address));
    if (has.pwLobby) lines.push('공동현관비번: ' + str(site.pwLobby));
    if (has.pwUnit) lines.push('세대비번: ' + str(site.pwUnit));
    if (has.barrier) lines.push('입구차단기: ' + str(site.barrier));
    if (has.gate) lines.push('출입: ' + str(site.gate));
    if (has.carReg) lines.push(selectLine(FIELD_MAP.carReg, site.carReg));
    if (has.parking) lines.push('주차: ' + str(site.parking));
    if (has.cargoEv) lines.push(selectLine(FIELD_MAP.cargoEv, site.cargoEv));
    if (has.startTime) lines.push('🕗 ' + str(site.startTime));
    if (has.toilet) lines.push('화장실: ' + str(site.toilet));
    if (has.note) lines.push(FIELD_MAP.note.shareLabel + ': ' + str(site.note));
    if (has.films) {
      var fl = site.films
        .filter(function (r) { return r && str(r.code) !== ''; })
        .map(function (r) { return [placeLine(r.place), str(r.code)].filter(Boolean).join(' '); });
      // 위치마다 한 줄 (2026-09-29). 쉼표로 이어 붙이면 카톡에서 한 덩어리로 보여 어느 문에 뭘 붙일지 안 보인다
      lines.push('필름:\n' + fl.join('\n'));
    }
    if (has.quoteUrl) lines.push('📄 견적서: ' + linkUrl(site.quoteUrl));
    if (has.photoUrl) lines.push('📷 현장사진: ' + linkUrl(site.photoUrl));
    if (has.memo) lines.push(str(site.memo));
    return lines;
  }

  function buildShare(site, keys) {
    var ks = orderedKeys(keys).filter(function (k) { return !isEmpty(site, k); });
    var has = {};
    ks.forEach(function (k) { has[k] = true; });

    var head = '[' + titleLine(site) + ']' + (has.date ? ' ' + datesLine(site) : '');
    var lines = [head];
    // 날짜별 인원·부족 경고는 '시공날짜' 칸을 체크했을 때만. 체크한 것만 나가야
    // 고르고 복사한 게 맞는다 (예전엔 늘 나가서 '전체가 복사된다' 고 느껴졌다)
    if (has.date) {
      var staff = staffLine(site);
      if (staff) lines.push(staff);
      var short = staffShortLine(site);   // 필요 인원을 못 채운 날이 있으면 바로 아래에 경고 줄
      if (short) lines.push(short);
    }

    lines = lines.concat(infoLines(site, has));
    var sil = siliconeShareLine(site);
    if (sil) lines.push(sil);
    // 기사접속 링크는 맨 끝에, 위로 빈 줄 두 개 띄워 따로 보이게 (2026-10-22 사장님)
    var sc = sceneLink(site);   // 체크해 둔 현장이면 팀원 공유·12시 안내 둘 다에 (사장님 12/9)
    if (sc) lines.push('📷 현장사진(구역별): ' + sc);
    var wl = (keys || []).indexOf(WORKER_KEY) >= 0 ? workerLink(site) : '';
    return lines.join(ITEM_GAP) + (wl ? '\n\n\n🔗 기사접속: ' + wl : '');
  }

  /* 🤝 현장 넘기기 (2026-12-27 사장님) — 바쁠 때 현장을 통째로(돈도 그쪽이 받음) 다른 시공자에게 준다.
     site.handover = { to 받는 사람, at 넘긴 날, date·days·half·askStop 넘기기 전 값 }. 시공날짜를 비워 달력·할 일·작업자 안내 문자에서
     저절로 빠지고(모두 날짜를 본다), 나머지 칸은 그대로 남아 나중에 AS 가 와도 찾아볼 수 있다. 취소하면 넘기기 전 값으로 돌아간다 */
  function handoverOf(site) {
    var h = site && site.handover;
    return h && typeof h === 'object' && str(h.to) ? h : null;
  }
  // 넘기기 전 날짜를 다시 넣은 현장 모습 (넘기기 전이면 그대로) — 보낼 글·카드 날짜에 쓴다
  function handoverSite(site) {
    var h = handoverOf(site);
    return h ? Object.assign({}, site, { date: str(h.date), days: Array.isArray(h.days) ? h.days : [] }) : site;
  }
  function handoverDates(site) { return handoverOf(site) ? datesLine(handoverSite(site)) : ''; }
  // 받는 사람에게 보낼 글 — 업체 담당자까지 전부. 우리 팀원 이름은 뺀다. opt = { settings, quoteLink }
  function handoverText(site0, client, opt) {
    var o = opt || {}, site = handoverSite(site0), has = {};
    FIELDS.forEach(function (f) { if (f.key !== 'memo' && !isEmpty(site, f.key)) has[f.key] = true; });
    var lines = ['[' + titleLine(site) + ']'];
    var when = datesLine(site);
    if (when) lines.push('📅 시공일: ' + when);
    if (!has.address && navAddress(site)) lines.push('📍 주소: ' + navAddress(site));
    var biz = client && !isPrivateClient(client) ? (contactsText(client) || (str(client.name) ? '업체 ' + str(client.name) : '')) : '';
    if (biz) lines.push(biz);
    if (str(site.memo)) lines.push('📝 메모\n' + str(site.memo));
    if (has.films) {   // 필름은 필요량까지
      lines.push('🎞 필름\n' + site.films.filter(function (r) { return r && str(r.code); }).map(function (r) {
        return '- ' + [placeLine(r.place), str(r.code)].filter(Boolean).join(' ') + (str(r.qty) ? ' (' + str(r.qty) + ')' : '');
      }).join('\n'));
      delete has.films;
    }
    lines = lines.concat(infoLines(site, has));
    if (!has.quoteUrl && str(o.quoteLink)) lines.push('📄 견적서: ' + str(o.quoteLink));
    var colors = siliconeOf(site).colors;
    if (colors.length) lines.push('🧴 실리콘 색: ' + colors.join(' · '));
    var answers = normalizeChecks((o.settings || {}).checks).filter(function (c) { return str(c.text) && checkAnswer(site, c.id); })
      .map(function (c) { return '- ' + checkText(c, site) + ' → ' + checkAnswer(site, c.id); });
    if (answers.length) lines.push('✅ 업체 답\n' + answers.join('\n'));
    var none = ['pwLobby', 'pwUnit', 'parking', 'toilet'].filter(function (k) { return isEmpty(site, k); }).map(function (k) { return ASK_LABEL[k]; });
    if (none.length) lines.push('❓ 아직 모르는 것: ' + none.join(' · ') + ' (업체에 확인해 주세요)');
    var sc = sceneLink(site), wl = workerLink(site);
    if (sc) lines.push('📷 현장사진(구역별): ' + sc);
    if (wl) lines.push('🔗 시공 품목 보기: ' + wl);
    return lines.join(ITEM_GAP);
  }

  // ---------- 일정 (날짜별 인원·준비 상태) ----------
  // 날짜는 전부 'YYYY-MM-DD' 문자열, 폰 로컬 시간 기준. Date 객체는 계산할 때만 잠깐 쓴다.
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function isIsoDate(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(v));
    if (!m) return false;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return isoOf(d) === m[0]; // 2026-02-30 같은 건 3월로 넘어가서 걸러짐
  }
  function todayIso(now) { return isoOf(now || new Date()); }
  function addDays(iso, n) {
    if (!isIsoDate(iso)) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    return isoOf(new Date(+m[1], +m[2] - 1, +m[3] + n));
  }
  function dayDiff(a, b) { // b - a (일)
    var pa = a.split('-'), pb = b.split('-');
    return Math.round((new Date(+pb[0], +pb[1] - 1, +pb[2]) - new Date(+pa[0], +pa[1] - 1, +pa[2])) / 86400000);
  }
  function normName(v) { return str(v).replace(/\s+/g, ''); }
  function staffOf(day) { return ((day && day.staff) || []).map(str).filter(Boolean); }

  // 시작날짜를 옮기면 2일차 이후도 같은 일수만큼 민다. 원본은 건드리지 않고 새 배열.
  // days 가 비었으면 1일차 한 줄을 만든다. 시작을 지우면(newStart='') 1일차만 비우고 나머지는 둔다.
  function shiftDays(days, newStart) {
    var src = Array.isArray(days) ? days : [];
    if (!src.length) return [{ date: str(newStart), staff: [] }];
    var oldStart = str(src[0].date), ns = str(newStart);
    var delta = (isIsoDate(oldStart) && isIsoDate(ns)) ? dayDiff(oldStart, ns) : null;
    return src.map(function (d, i) {
      var date = str(d.date);
      if (i === 0) date = ns;
      else if (delta !== null && isIsoDate(date)) date = addDays(date, delta);
      return { date: date, staff: staffOf(d).slice() };
    });
  }

  // days 가 없는 구버전 현장은 시작날짜 하나짜리로 본다
  function daysOf(site) {
    if (site && Array.isArray(site.days) && site.days.length) return site.days;
    return [{ date: str(site && site.date), staff: [] }];
  }

  // 일정 화면용: from 부터 count 일은 현장이 없어도 줄을 만들고, 그 뒤는 later 로 따로 (있는 날만)
  // from 이전은 past 로 (있는 날만, 최근 날짜가 먼저). 날짜가 아닌 줄은 버린다. 같은 날 안에서는 현장 생성순.
  function groupByDate(sites, from, count) {
    var byDate = {};
    (sites || []).slice().sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); }).forEach(function (s) {
      var ds = daysOf(s);
      ds.forEach(function (d, i) {
        var date = str(d.date);
        if (!isIsoDate(date)) return;
        (byDate[date] = byDate[date] || []).push({ site: s, dayIndex: i, dayCount: ds.length });
      });
    });
    var days = [], later = [], laterCount = 0, past = [], pastCount = 0, end = addDays(from, count - 1);
    for (var i = 0; i < count; i++) {
      var iso = addDays(from, i);
      days.push({ date: iso, entries: byDate[iso] || [] });
    }
    Object.keys(byDate).sort().forEach(function (date) {
      if (date < from) { past.unshift({ date: date, entries: byDate[date] }); pastCount += byDate[date].length; return; }
      if (date <= end) return;
      later.push({ date: date, entries: byDate[date] });
      laterCount += byDate[date].length;
    });
    return { days: days, later: later, laterCount: laterCount, past: past, pastCount: pastCount };
  }

  // 날짜별 현장 수 {'2026-09-28': 1} — 달력 칸의 건수 배지에 쓴다.
  // 사장님이 '비어 있는 날'을 찾아 현장을 배정하는 게 이 화면의 주된 쓰임이라,
  // 숫자가 없는 날이 곧 '넣을 수 있는 날' 이 된다.
  function dateCounts(sites) {
    var out = {};
    (sites || []).forEach(function (s) {
      daysOf(s).forEach(function (d) {
        var date = str(d.date);
        if (isIsoDate(date)) out[date] = (out[date] || 0) + 1;
      });
      // AS·추가작업도 그날 잡힌 일이다 — 빈 날을 찾을 때 빠지면 안 된다
      servicesOf(s).forEach(function (v) {
        if (isIsoDate(str(v.date))) out[v.date] = (out[v.date] || 0) + 1;
      });
    });
    return out;
  }

  /* ---------- 시공지역 (2026-09-23) ----------
     AS 를 나갈 때 '그날 어느 동네에 가 있나' 를 달력에서 보려고 뽑는다.
     같은 동네 일이 있는 날에 AS 를 붙이면 한 번 나가서 두 건을 본다.
     따로 적는 칸은 안 만든다 — 한 칸 더 늘리면 안 적게 되고, 현장명에
     이미 '인천 당하동 …' 처럼 적고 계신다. 주소가 있으면 주소를 먼저 본다.
       '인천 당하동 1084-2 그랜드비스타 2동 501호' → 당하동
       '군포 우륵아파트 704동 606호 30평'          → 군포
       '룩스디자인'                                → '' (지역을 안 적은 현장) */
  var 동읍면 = /^[가-힣]{1,5}(동|읍|면|리)$/;   // 가장 좁은 단위 - AS 묶기에 제일 쓸모 있다
  var 시군구 = /^[가-힣]{1,5}(시|군|구)$/;
  // 현장명·주소에서 알아서 뽑은 지역 (달력지역 칸이 비었을 때 쓰는 값)
  function autoRegion(site) {
    var src = str(site && site.address) || str(site && site.name);
    var ts = src.split(/\s+/).filter(Boolean);
    // 한글만 받으므로 '104동' '2동' 같은 건물 동은 저절로 빠진다.
    // '인천 부평구 삼산동 …' 이면 구보다 동이 낫다 - 좁을수록 같이 묶을 만하다
    for (var i = 0; i < ts.length; i++) if (동읍면.test(ts[i])) return ts[i];
    for (var j = 0; j < ts.length; j++) if (시군구.test(ts[j])) return ts[j];
    // 꼬리가 없으면 첫 낱말이 지역이다 ('청라 호반 베르디움', '군포 우륵아파트').
    // 낱말이 하나뿐이면 상호일 뿐이라 지역이 없다고 본다 ('룩스디자인')
    if (ts.length >= 2 && /^[가-힣]{2,4}$/.test(ts[0])) return ts[0];
    return '';
  }
  // 달력에 뜰 지역 — 직접 적은 게 있으면 그것, 없으면 현장명에서 뽑은 것
  function regionOf(site) {
    return str(site && site.calRegion).trim() || autoRegion(site);
  }
  // 달력에 뜨는 글 — 지역 뒤에 거래처 고정값의 '달력 뒤 이름' 을 붙인다: '김포' → '김포(찬솔)' (12/30 사장님).
  // 달력지역 칸에 괄호를 직접 적은 현장은 적은 그대로. 밴드 모집 글(regionOf)에는 업체 이름이 안 나간다
  function calLabel(site, client) {
    // 지역을 못 뽑는 현장(상호만 적은 '룩스디자인' 등)은 현장명 앞부분으로 — 숫자만 뜨면 어느 현장인지 모른다 (12/9 사장님)
    var r = regionOf(site) || str(site && site.name).trim().split(/\s+/)[0].slice(0, 6);
    var tag = str(client && client.calTag).replace(/[()（）]/g, '').trim();
    if (!r || !tag || r === tag || /[(（]/.test(r)) return r;
    return r + '(' + tag + ')';
  }
  // 날짜별 시공지역 { 'YYYY-MM-DD': ['당하동','부평구(찬솔)'] } — 같은 글은 한 번만
  function dateRegions(sites, clients) {
    var out = {}, seen = {}, byId = {};
    (clients || []).forEach(function (c) { if (c) byId[c.id] = c; });
    (sites || []).forEach(function (s) {
      var r = calLabel(s, byId[s && s.clientId]);
      if (!r) return;
      // 현장 날짜 + AS 날짜. AS 도 그 현장 동네로 가는 일이다
      daysOf(s).map(function (d) { return str(d.date); })
        .concat(servicesOf(s).map(function (v) { return str(v.date); }))
        .forEach(function (date) {
          if (!isIsoDate(date) || seen[date + '|' + r]) return;
          seen[date + '|' + r] = 1;
          (out[date] = out[date] || []).push(r);
        });
    });
    return out;
  }

  /* ---------- 날짜별 인원 (2026-09-26) ----------
     달력 '인원 보기' 칸에 쓴다. 그날 사람을 붙여 놨는지, 몇 명 모자란지가 한눈에 보여야
     미리 부를 수 있다 — 전날 밤에 알면 늦다.
       names 그날 나가는 사람 이름 (넣은 순서, 같은 사람은 한 번)
       have  그날 나가는 사람 수 (같은 사람이 두 현장이면 한 명으로 센다 — 몸은 하나다)
       slots 배치 칸 수 (겹쳐 부른 걸 알아보려고 — slots > have 면 같은 사람을 두 번 넣었다)
     필요 인원은 현장 전체를 두고 정하는 수라 '그날 몇 명 필요' 로 쪼갤 수 없다. 여기서는 안 따진다
     AS·추가작업에 붙인 사람도 그날 나가는 사람이라 have 에 넣는다 (필요 인원은 안 따진다) */
  function dateStaff(sites) {
    var out = {};
    var add = function (date, names) {
      if (!isIsoDate(date)) return;
      var r = out[date] || (out[date] = { names: [], have: 0, slots: 0, _seen: {} });
      names.forEach(function (n) {
        r.slots += 1;
        var k = n.replace(/\s+/g, '');
        if (!r._seen[k]) { r._seen[k] = 1; r.have += 1; r.names.push(n); }
      });
    };
    (sites || []).forEach(function (s) {
      daysOf(s).forEach(function (d) { add(str(d.date), staffOf(d)); });
      servicesOf(s).forEach(function (v) { add(str(v.date), staffOf(v)); });
    });
    Object.keys(out).forEach(function (date) { delete out[date]._seen; });
    return out;
  }

  /* ---------- 인원 고르기 (2026-10-24 사장님) ----------
     팀원이 20명이 넘어 찾기 힘들다 → ⭐ 자주(최근 한 달 많이 들어간 순) + 나머지 가나다(첫 자음별) + 이름·초성 검색 */
  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  // 글자마다 초성 하나 (한글 아닌 글자는 그대로) — 이름과 길이가 같아 칠할 자리를 그대로 쓴다
  function choseong(name) {
    return Array.prototype.map.call(str(name), function (ch) {
      var c = ch.charCodeAt(0) - 0xAC00;
      return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch;
    }).join('');
  }
  var DOUBLE = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' };
  // 가나다 묶음 머리 (된소리는 예사소리로, 한글이 아니면 '기타')
  function nameInitial(name) {
    var c = choseong(str(name).trim()).charAt(0);
    if (DOUBLE[c]) c = DOUBLE[c];
    return CHO.indexOf(c) !== -1 ? c : '기타';
  }
  // 검색어가 이름 어디에 맞나 → [시작, 길이] 또는 null. 자음만 치면 초성으로, 아니면 글자 그대로 (대소문자 무시)
  function nameMatch(name, q) {
    var n = str(name), k = str(q).replace(/\s+/g, '');
    if (!k) return [0, 0];
    if (/^[ㄱ-ㅎ]+$/.test(k)) {
      var i = choseong(n).indexOf(k);
      return i === -1 ? null : [i, k.length];
    }
    var j = n.toLowerCase().indexOf(k.toLowerCase());
    return j === -1 ? null : [j, k.length];
  }
  // 사람별로 오늘 앞뒤 days 일 안 일정에 들어간 날 수 (현장 일차 + AS) → { 이름: 횟수 }
  function staffFrequency(sites, today, days) {
    var n = days || 30, from = addDays(today, -n), to = addDays(today, n), out = {};
    var add = function (date, names) {
      if (!isIsoDate(date) || date < from || date > to) return;
      names.forEach(function (x) { out[x] = (out[x] || 0) + 1; });
    };
    (sites || []).forEach(function (s) {
      daysOf(s).forEach(function (d) { add(str(d.date), staffOf(d)); });
      servicesOf(s).forEach(function (v) { add(str(v.date), staffOf(v)); });
    });
    return out;
  }
  // 그날 다른 현장(이 현장 빼고)이나 AS 에 이미 들어간 사람들
  function busyElsewhere(sites, date, siteId) {
    var out = [];
    if (!isIsoDate(date)) return out;
    (sites || []).forEach(function (s) {
      if (!s) return;
      var push = function (names) { names.forEach(function (x) { if (out.indexOf(x) === -1) out.push(x); }); };
      if (s.id !== siteId) daysOf(s).forEach(function (d) { if (str(d.date) === date) push(staffOf(d)); });
      servicesOf(s).forEach(function (v) { if (str(v.date) === date) push(staffOf(v)); });
    });
    return out;
  }
  var KO = function (a, b) { return a.localeCompare(b, 'ko'); };
  /* 고르기 화면 나누기 → { fav: [{name, n}], groups: [{ini, names}] }. fav 는 횟수 많은 순 max 명,
     나머지는 가나다로 첫 자음별 묶음 (fav 에 나온 사람은 빠진다) */
  function staffPickGroups(names, freq, max) {
    var uniq = [];
    (names || []).forEach(function (x) { var v = str(x); if (v && uniq.indexOf(v) === -1) uniq.push(v); });
    var fav = uniq.filter(function (x) { return (freq || {})[x] > 0; })
      .sort(function (a, b) { return (freq[b] - freq[a]) || KO(a, b); })
      .slice(0, max == null ? 6 : max)
      .map(function (x) { return { name: x, n: freq[x] }; });
    var inFav = fav.map(function (f) { return f.name; });
    var groups = [], byIni = {};
    uniq.filter(function (x) { return inFav.indexOf(x) === -1; }).sort(KO).forEach(function (x) {
      var ini = nameInitial(x);
      if (!byIni[ini]) { byIni[ini] = { ini: ini, names: [] }; groups.push(byIni[ini]); }
      byIni[ini].names.push(x);
    });
    groups.sort(function (a, b) { return a.ini === '기타' ? 1 : b.ini === '기타' ? -1 : KO(a.ini, b.ini); });
    return { fav: fav, groups: groups };
  }

  /* ---------- AS·추가작업 (2026-09-24) ----------
     끝난 현장에 AS 요청이나 추가작업이 오면 새 현장을 만들지 않고 그 현장 안에 쌓는다.
     비번·주차·필름번호·업자 담당자가 이미 그 현장에 있어서 새로 적을 게 없다.
     현장의 '일차' 로 붙이지 않는 건 원래 작업 표시와 섞이기 때문이다 — 필요 인원 10명인
     현장에 AS 로 1명 가면 1/10 빨간 경고가 뜨고, 필름 단계·'총 4일' 도 틀어진다.
       { id, kind: 'AS'|'추가', request, date: ''|'YYYY-MM-DD', staff: [이름], customer: 고객명, phone: 고객 연락처, bizContact: 고른 업자 담당자, done, createdAt } */
  function servicesOf(site) {
    return ((site && site.services) || []).filter(function (v) { return v && v.id; });
  }
  function serviceLabel(v) { return v && v.kind === '추가' ? '추가작업' : 'AS'; }
  // 날짜별 AS 건수 { 'YYYY-MM-DD': n } — 달력 칸에 🔧 를 붙인다
  function dateServices(sites) {
    var out = {};
    (sites || []).forEach(function (s) {
      servicesOf(s).forEach(function (v) {
        if (isIsoDate(str(v.date))) out[v.date] = (out[v.date] || 0) + 1;
      });
    });
    return out;
  }
  // 일정 목록에 끼울 AS: 날짜가 오늘 이후이고 아직 안 끝난 것 [{site, service}] — 날짜순, 같은 날은 접수순
  function upcomingServices(sites, from) {
    var out = [];
    (sites || []).forEach(function (s) {
      servicesOf(s).forEach(function (v) {
        if (!v.done && isIsoDate(str(v.date)) && v.date >= from) out.push({ site: s, service: v });
      });
    });
    return out.sort(function (a, b) {
      if (a.service.date !== b.service.date) return a.service.date < b.service.date ? -1 : 1;
      return (a.service.createdAt || 0) - (b.service.createdAt || 0);
    });
  }
  // AS 대기: 안 끝났는데 날짜가 없거나 이미 지난 것 — 잊으면 안 되는 것들.
  // 지난 것(overdue)이 먼저, 그다음 날짜 없는 것을 접수순으로
  function waitingServices(sites, from) {
    var out = [];
    (sites || []).forEach(function (s) {
      servicesOf(s).forEach(function (v) {
        if (v.done) return;
        var d = str(v.date);
        if (!isIsoDate(d)) out.push({ site: s, service: v, overdue: false });
        else if (d < from) out.push({ site: s, service: v, overdue: true });
      });
    });
    return out.sort(function (a, b) {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      if (a.overdue && a.service.date !== b.service.date) return a.service.date < b.service.date ? -1 : 1;
      return (a.service.createdAt || 0) - (b.service.createdAt || 0);
    });
  }
  function openServiceCount(site) {
    return servicesOf(site).filter(function (v) { return !v.done; }).length;
  }

  var AS_INFO = ['address', 'pwLobby', 'pwUnit', 'barrier', 'gate', 'carReg', 'parking', 'cargoEv', 'toilet', 'note', 'films'];
  function svcHead(site, v, tail) {
    return '[' + titleLine(site) + '] 🔧 ' + serviceLabel(v) +
      (isIsoDate(str(v.date)) ? ' ' + dayLabel(v.date) : '') + (tail || '');
  }
  function contactsText(client) {
    var cs = ((client && client.contacts) || [])
      .map(function (c) { return [str(c && c.name), str(c && c.phone)].filter(Boolean).join(' '); })
      .filter(Boolean);
    if (!cs.length) return '';
    // 업체명 한 줄, 담당자는 다음 줄 (2026-10-28 사장님)
    return '업체' + (str(client && client.name) ? ' ' + str(client.name) : '') + '\n담당자 ' + cs.join(', ');
  }
  // 업자 담당자 하나를 가리키는 값 - 이름, 이름이 없으면 번호 (AS 의 bizContact 에 저장)
  function contactKey(c) { return str(c && c.name) || str(c && c.phone); }
  function clientContactsOf(client) {
    return ((client && client.contacts) || []).filter(function (c) { return contactKey(c); });
  }
  // AS 지시에 넣을 업자 담당자 (2026-10-02). 업자 담당자가 여럿이면 엉뚱한 사람 번호가 가지 않게
  // 접수 화면에서 한 명을 고른다. 1명뿐이면 그 사람, 없으면 '' (넣을 것 없음),
  // 여럿인데 안 골랐으면(또는 고른 사람이 거래처에서 지워졌으면) null - 복사를 막는다
  function serviceBizContact(client, v) {
    var cs = clientContactsOf(client);
    if (cs.length <= 1) return cs[0] || '';
    var key = str(v && v.bizContact);
    return cs.find(function (c) { return contactKey(c) === key; }) || null;
  }
  // 작업자에게: AS 지시 — 요청 내용 + 그 현장 출입 정보(비번·주차·필름 …) + 업자 담당자(고른 한 명)
  function buildServiceOrder(site, v, client) {
    var has = {};
    AS_INFO.forEach(function (k) { if (!isEmpty(site, k)) has[k] = true; });
    var lines = [svcHead(site, v)];
    if (str(v.request)) lines.push('요청: ' + str(v.request));
    // 작업자가 고객과 직접 시간을 맞추고 도착 전화를 하므로 요청 바로 아래에 둔다
    var 고객 = [str(v.customer), str(v.phone)].filter(Boolean).join(' ');
    if (고객) lines.push('📞 고객 ' + 고객);
    var who = staffOf(v);
    if (who.length) lines.push('👤 ' + who.join('·'));
    // 챙길 부자재·공구 (2026-10-05) — AS 는 재료가 현장마다 달라 접수할 때 골라 둔다
    var tools = (v.tools || []).map(str).filter(Boolean);
    if (tools.length) lines.push('🧰 챙길 것: ' + tools.join(', '));
    // 이 AS 에 쓸 필름을 골랐으면 그것만 (현장 필름 전체 대신) — 2026-10-27
    var vf = (v.films || []).map(str).filter(Boolean);
    if (vf.length) { delete has.films; lines.push('🎞 필름: ' + vf.join(', ')); }
    lines = lines.concat(infoLines(site, has));
    var bc = serviceBizContact(client, v);
    var cc = bc ? contactsText({ name: client && client.name, contacts: [bc] }) : '';
    if (cc) lines.push(cc);
    return lines.join('\n');
  }
  // 업자에게: AS 방문 안내 — 가는 사람 연락처·차량 + 요청 내용. 담당이 없으면 ''
  function buildServiceVisit(site, v, people, missing) {
    var who = staffOf(v);
    if (!who.length) return '';
    var lines = [svcHead(site, v, ' 방문')];
    who.forEach(function (n) {
      var p = personOf(people, n);
      if (!p.phone && missing) missing.push(n);
      lines.push([p.name, p.phone, p.car ? '(차량 ' + p.car + ')' : ''].filter(Boolean).join(' '));
    });
    if (str(v.request)) lines.push('요청: ' + str(v.request));
    return lines.join('\n');
  }
  // 관리실·차량등록: AS 날 오는 차량 — 현장 차량등록 문구와 같은 모양
  function buildServiceCars(site, v, people, missing) {
    var visit = Object.assign({}, site, { days: [{ date: str(v.date), staff: staffOf(v) }] });
    return buildCarList(visit, people, str(v.date) || todayIso(), missing);
  }

  // 현장 하나 = 목록의 한 줄. 날이 떨어져 있어도(1·2일차 9/28·9/29, 3일차 10/7)
  // 한 현장이면 한 덩어리로 다룬다 — 쪼개 놓으면 같은 현장이 딴 현장으로 읽힌다.
  // { site, dates:[날짜순], dayIndexes, start, end, dayCount, next, 이어짐 }
  //   next  : 오늘 이후로 남은 첫 날 (없으면 '' — 다 지난 현장)
  //   이어짐: 날들이 하루도 안 건너뛰고 붙어 있는가
  function siteSchedule(site, from) {
    var all = daysOf(site);
    var rows = all.map(function (d, i) { return { date: str(d.date), index: i }; })
      .filter(function (x) { return isIsoDate(x.date); })
      .sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return a.index - b.index;
      });
    if (!rows.length) return null;
    var dates = rows.map(function (x) { return x.date; });
    var next = '';
    for (var i = 0; i < dates.length; i++) {
      if (dates[i] >= from) { next = dates[i]; break; }
    }
    var 이어짐 = dates.every(function (d, i) { return i === 0 || addDays(dates[i - 1], 1) === d; });
    return {
      site: site,
      dates: dates,
      dayIndexes: rows.map(function (x) { return x.index; }),
      start: dates[0], end: dates[dates.length - 1],
      dayCount: all.length, next: next, 이어짐: 이어짐
    };
  }

  // 일정 화면용. 남은 날이 창(from 부터 count 일) 안에 있으면 runs,
  // 다 지났으면 past(최근 먼저), 남은 첫 날이 창 뒤면 later.
  // 순서는 '남은 첫 날' 기준 — 목록을 위에서부터 할 일 순서로 읽는다.
  // past/laterCount 는 날 수로 센다 ('지난 일정 4건' 이 4일치라는 뜻)
  function scheduleSites(sites, from, count) {
    var end = addDays(from, count - 1);
    var runs = [], later = [], past = [], laterCount = 0, pastCount = 0;
    (sites || []).slice()
      .sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); })
      .forEach(function (s) {
        var r = siteSchedule(s, from);
        if (!r) return;
        if (!r.next) { past.push(r); pastCount += r.dates.length; return; }
        if (r.next > end) { later.push(r); laterCount += r.dates.length; return; }
        runs.push(r);
      });
    var byNext = function (a, b) { return a.next < b.next ? -1 : (a.next > b.next ? 1 : (halfRank(a.site, a.next) - halfRank(b.site, b.next))); };
    runs.sort(byNext); later.sort(byNext);
    past.sort(function (a, b) { return a.end < b.end ? 1 : (a.end > b.end ? -1 : 0); });
    return { runs: runs, later: later, laterCount: laterCount, past: past, pastCount: pastCount };
  }

  // 같은 날 서로 다른 현장에 같은 이름(공백 무시)이 있으면 {date: {이름: 현장수}} — 2 이상만
  function findOverlaps(sites) {
    var seen = {}; // date -> name -> {siteId: 반나절}
    (sites || []).forEach(function (s) {
      daysOf(s).forEach(function (d) {
        var date = str(d.date);
        if (!isIsoDate(date)) return;
        staffOf(d).forEach(function (n) {
          var k = normName(n);
          var m = (seen[date] = seen[date] || {});
          (m[k] = m[k] || {})[s.id] = halfOf(s, date) || '종일';
        });
      });
    });
    var out = {};
    Object.keys(seen).forEach(function (date) {
      Object.keys(seen[date]).forEach(function (k) {
        var hs = Object.keys(seen[date][k]).map(function (id) { return seen[date][k][id]; });
        var n = hs.length;
        if (n === 2 && hs.indexOf('오전') !== -1 && hs.indexOf('오후') !== -1) return;   // 오전·오후 나눠서 두 곳 — 겹침 아님 (12/8)
        if (n >= 2) (out[date] = out[date] || {})[k] = n;
      });
    });
    return out;
  }

  /* ---------- 총 필요 인원 (2026-09-20, 뜻 바로잡음 2026-09-26) ----------
     '이 현장을 끝내려면 사람이 모두 몇 명 들어가야 하나' — **며칠에 걸쳐 들어가는 사람을 다 더한 수**다.
     10명짜리 현장이면 1일차 1명 + 2일차 5명 + 3일차 4명 = 10명이면 다 채운 것이다.
     (날마다 10명씩이 아니다 — 예전에는 날마다 견줘서 다 채운 현장을 '부족' 이라고 했다.)
     같은 사람이 이틀 나오면 두 번 센다. 0 = 아직 안 정함 (예전 현장은 전부 0) */
  var MAX_NEED_STAFF = 99;
  // 날마다 정한 필요 인원을 더한 수 (11/6: 현장 전체 필요 인원은 이제 따로 안 적고 날짜 카드에서 온다)
  function dayNeedSum(site) {
    var plan = (site && site.dayPlan) || {};
    return daysOf(site).reduce(function (a, d) {
      var x = parseInt((plan[str(d.date)] || {}).need, 10);
      return a + (x > 0 ? x : 0);
    }, 0);
  }
  function needStaffOf(site) {
    var sum = dayNeedSum(site);
    if (sum) return Math.min(sum, MAX_NEED_STAFF);
    var n = parseInt(site && site.needStaff, 10);   // 예전 현장에 적어 둔 수
    if (!(n > 0)) return 0;
    return Math.min(n, MAX_NEED_STAFF);
  }
  // 그날 들어간 사람 수
  function dayStaffCount(site, dayIndex) { return staffOf(daysOf(site)[dayIndex]).length; }
  // 현장 전체에 들어간 사람 수 (날마다 더한다 — 같은 사람이 이틀 나오면 2)
  function staffTotal(site) {
    return daysOf(site).reduce(function (n, d) { return n + staffOf(d).length; }, 0);
  }
  // 현장 배치 현황 — have 다 더한 수, need 총 필요 인원(0이면 안 정함), short 모자란 수, over 넘친 수
  function staffStatus(site) {
    var have = staffTotal(site), need = needStaffOf(site);
    return {
      have: have, need: need,
      short: need ? Math.max(0, need - have) : 0,
      over: need ? Math.max(0, have - need) : 0,
      ok: need ? have >= need : have > 0
    };
  }
  // 현장 전체 표기 — 필요 인원을 정했으면 '10/10', 아니면 '4명' (아무도 없으면 '미배정')
  function staffTotalLabel(site) {
    var st = staffStatus(site);
    if (st.need) return st.have + '/' + st.need;
    return st.have ? st.have + '명' : '미배정';
  }
  // 그날 표기 — 언제나 '5명' (날마다 필요 인원을 따로 정하지 않는다)
  function staffCountLabel(site, dayIndex) {
    var n = dayStaffCount(site, dayIndex);
    return n ? n + '명' : '미배정';
  }

  // 필름 준비 단계 (2026-09-20): 현장마다 하나. 수령(3)이 아니면 일정 화면에서 빨갛게 깜빡인다
  var FILM_STAGES = ['필름 미확정', '필름 확정', '필름 주문', '필름 수령'];
  function filmStageOf(site) {
    var k = parseInt(site && site.filmStage, 10);
    return (k >= 0 && k < FILM_STAGES.length) ? k : 0;
  }
  // 시공일이 3일 안(오늘·지난 날 포함)이면 '급함' — 이때만 미완료 단계가 깜빡인다. 그 전엔 빨간색만
  var URGENT_DAYS = 3;
  function isUrgent(dateIso, today) {
    if (!isIsoDate(dateIso)) return false;
    return dayDiff(today || todayIso(), dateIso) <= URGENT_DAYS;
  }
  /* 필름 주문 늦음 (2026-10-24 사장님) — 시공 첫날 2일 전까지 '필름 주문' 단계가 안 됐으면 빨간불.
     첫날이 지났는데 아직이어도 계속 켠다 (그게 더 급하다) */
  var FILM_ORDER_DAYS = 2;
  function filmOrderLate(site, today) {
    var d = site && site.date;
    return isIsoDate(d) && filmStageOf(site) < 2 && dayDiff(today || todayIso(), d) <= FILM_ORDER_DAYS;
  }
  /* 실리콘 (2026-10-24 사장님) — 현장 하나에 한 번: 없음 / 내가 쏨 / 다른 사람.
     다른 사람이 쏘면 내 일이 아니라 그걸로 끝. 내가 쏠 때만 고른 색(여러 개)이 부자재에
     '실리콘 백색' 줄로 들어가고, 실리콘은 당일 보충이 안 돼 필름처럼 시공 2일 전부터 빨간불 */
  var SILICONE_COLORS = ['백색', '투명', '회색', '아이보리', '블랙'];
  var SILICONE_DAYS = 2;
  function siliconeOf(site) {
    var v = (site && site.silicone) || {};
    var who = v.who === 'me' || v.who === 'other' ? v.who : '';
    var colors = [];
    (Array.isArray(v.colors) ? v.colors : []).forEach(function (c) {
      var x = str(c);
      if (x && colors.indexOf(x) === -1) colors.push(x);
    });
    return { who: who, colors: colors };
  }
  function siliconeName(color) { return '실리콘 ' + str(color); }
  // 내가 쏘는데 아직 부자재 체크가 안 된 색들
  function siliconeLeft(site) {
    var sc = siliconeOf(site);
    if (sc.who !== 'me') return [];
    var sup = (site && site.supplies) || [];
    return sc.colors.filter(function (c) {
      return !sup.some(function (r) { return r && r.ready && str(r.name) === siliconeName(c); });
    });
  }
  function isSiliconeSupply(site, name) {
    var sc = siliconeOf(site);
    return sc.who === 'me' && sc.colors.some(function (c) { return siliconeName(c) === str(name); });
  }
  // 첫날 2일 전부터(지나도 계속) 못 챙긴 색이 있으면 빨간불
  function siliconeLate(site, today) {
    var d = site && site.date;
    return isIsoDate(d) && siliconeLeft(site).length > 0 && dayDiff(today || todayIso(), d) <= SILICONE_DAYS;
  }
  function siliconeShareLine(site) {
    var sc = siliconeOf(site);
    return sc.who === 'me' && sc.colors.length ? '🧴 실리콘: 사장님이 쏨 (' + sc.colors.join(' · ') + ')' : '';
  }
  // 준비 카운트: 필름은 번호가 빈 줄 제외
  function readyCount(site) {
    var films = ((site && site.films) || []).filter(function (r) { return r && str(r.code) !== ''; });
    var sup = (site && site.supplies) || [];
    var n = function (arr) { return arr.filter(function (r) { return r && r.ready; }).length; };
    return { films: [n(films), films.length], supplies: [n(sup), sup.length] };
  }
  // 필름·부자재 전부 체크(없으면 통과) + 인원이 한 명이라도 있어야 준비 완료
  // 필름 단계가 '수령'이어야 준비 완료로 본다 (필름이 제 날짜에 없으면 공치는 일이라 가장 중요)
  // 필요 인원을 정해둔 현장은 날마다 그 수를 채워야 준비 완료 (한 명이라도 모자라면 빨간 점)
  function isReady(site) {
    if (filmStageOf(site) !== FILM_STAGES.length - 1) return false;
    var c = readyCount(site);
    if (c.films[0] !== c.films[1] || c.supplies[0] !== c.supplies[1]) return false;
    var st = staffStatus(site);
    return st.ok;
  }

  // 시공날짜 요약: 하루면 '9/18', 여러 날이면 '9/18, 9/19, 9/21'
  function datesLine(site) {
    var ds = daysOf(site).map(function (d) { return str(d.date); }).filter(isIsoDate);
    if (!ds.length) return shortDate(site && site.date);
    return ds.map(shortDate).join(', ');
  }
  /* 메인 카드의 시공 줄 — '9/18 (3일) 👤 2명' (2026-09-23)
     첫날짜만 봐서는 며칠짜리 일인지, 몇 명 붙는 일인지 알 수가 없다.
     일수는 날짜가 들어간 날만 센다(중복 날짜는 한 번). 아직 날짜를 안 넣은
     2일차 줄까지 세면 '3일' 이라고 거짓말을 하게 된다.
     인원은 정해둔 필요 인원을 쓰고, 안 정했으면 실제 배정한 사람 수를 센다
     (여러 날에 같은 사람이 나오면 한 명으로). 둘 다 없으면 인원은 뺀다. */
  function workSummary(site) {
    var ds = daysOf(site).map(function (d) { return str(d.date); }).filter(isIsoDate);
    var 날짜 = {}, 날수 = 0, 첫날 = '';
    ds.forEach(function (d) {
      if (날짜[d]) return;
      날짜[d] = 1; 날수++;
      if (!첫날 || d < 첫날) 첫날 = d;
    });
    if (!첫날) 첫날 = isIsoDate(site && site.date) ? str(site.date) : '';
    if (!첫날) return '';
    var out = shortDate(첫날);
    if (날수) out += ' (' + 날수 + '일)';
    var st = staffStatus(site);
    if (st.need) out += ' 👤 ' + st.have + '/' + st.need + '명';
    else if (st.have) out += ' 👤 ' + st.have + '명';
    return out;
  }

  // 달력 격자: 그 달의 주 단위 배열. 칸은 'YYYY-MM-DD' 또는 null(빈 칸). 일요일 시작
  function monthGrid(year, month) { // month: 1~12
    var first = new Date(year, month - 1, 1);
    var last = new Date(year, month, 0).getDate();
    var weeks = [], row = [];
    for (var i = 0; i < first.getDay(); i++) row.push(null);
    for (var d = 1; d <= last; d++) {
      row.push(year + '-' + pad2(month) + '-' + pad2(d));
      if (row.length === 7) { weeks.push(row); row = []; }
    }
    if (row.length) { while (row.length < 7) row.push(null); weeks.push(row); }
    return weeks;
  }
  /* 빈 칸 없이 앞뒤 달 날짜로 채운 격자 (2026-09-23).
     9/30 이 수요일이면 그 줄의 목·금·토가 비어서, 10/1·2·3 에 일이 있어도
     달을 넘겨야 보인다. 달이 바뀌는 자리가 제일 헷갈리는 자리다.
     칸이 이번 달인지는 iso 앞 7글자('2026-09')로 가린다. */
  function monthGridFull(year, month) { // month: 1~12
    var first = new Date(year, month - 1, 1);
    var last = new Date(year, month, 0).getDate();
    var 칸수 = Math.ceil((first.getDay() + last) / 7) * 7;
    var weeks = [], row = [];
    for (var i = 0; i < 칸수; i++) {
      var d = new Date(year, month - 1, 1 - first.getDay() + i);
      row.push(isoOf(d));
      if (row.length === 7) { weeks.push(row); row = []; }
    }
    return weeks;
  }
  /* ---------- 작업자 명부 · 연락처 주고받기 (2026-09-24) ----------
     팀원 명단(settings.team)은 예전처럼 이름만 두고, 연락처·차량번호는 이름으로 찾는
     표(settings.people = { 이름: { phone, car } })에 따로 둔다. 인원 칸에는 명단에 없는
     사람('일당 최기사')도 들어가므로 이름으로 찾는 게 맞고, 명단 모양을 안 바꿔야
     예전 화면·예전 백업이 그대로 돈다.
     아래 문구들은 카톡에 붙여넣을 것 — 업자·작업자·관리실이 서로 연락처를 주고받을 때 쓴다. */
  var 요일 = ['일', '월', '화', '수', '목', '금', '토'];
  function dayLabel(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(iso));
    if (!m) return '';
    return (+m[2]) + '/' + (+m[3]) + '(' + 요일[new Date(+m[1], +m[2] - 1, +m[3]).getDay()] + ')';
  }
  /* 공휴일 — 날짜 옆에 빨간색으로 띄운다 (일요일도 빨강).
     설·추석·부처님오신날은 음력이라 해마다 날이 바뀌고, 대체공휴일·선거일·임시공휴일은
     나라에서 정해 발표하므로 셈으로 못 낸다. 해마다 여기에 다음 해 것을 적어 넣는다. */
  var HOLIDAYS = {
    '2025-01-01': '신정', '2025-01-27': '임시공휴일', '2025-01-28': '설날', '2025-01-29': '설날', '2025-01-30': '설날',
    '2025-03-01': '삼일절', '2025-03-03': '대체공휴일', '2025-05-05': '어린이날·부처님오신날', '2025-05-06': '대체공휴일',
    '2025-06-03': '대통령선거', '2025-06-06': '현충일', '2025-08-15': '광복절', '2025-10-03': '개천절',
    '2025-10-05': '추석', '2025-10-06': '추석', '2025-10-07': '추석', '2025-10-08': '대체공휴일', '2025-10-09': '한글날',
    '2025-12-25': '성탄절',
    '2026-01-01': '신정', '2026-02-16': '설날', '2026-02-17': '설날', '2026-02-18': '설날',
    '2026-03-01': '삼일절', '2026-03-02': '대체공휴일', '2026-05-05': '어린이날', '2026-05-24': '부처님오신날',
    '2026-05-25': '대체공휴일', '2026-06-03': '지방선거', '2026-06-06': '현충일', '2026-08-15': '광복절',
    '2026-08-17': '대체공휴일', '2026-09-24': '추석', '2026-09-25': '추석', '2026-09-26': '추석',
    '2026-10-03': '개천절', '2026-10-05': '대체공휴일', '2026-10-09': '한글날', '2026-12-25': '성탄절',
    '2027-01-01': '신정', '2027-02-06': '설날', '2027-02-07': '설날', '2027-02-08': '설날', '2027-02-09': '대체공휴일',
    '2027-03-01': '삼일절', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일',
    '2027-08-15': '광복절', '2027-08-16': '대체공휴일', '2027-09-14': '추석', '2027-09-15': '추석', '2027-09-16': '추석',
    '2027-10-03': '개천절', '2027-10-04': '대체공휴일', '2027-10-09': '한글날', '2027-10-11': '대체공휴일',
    '2027-12-25': '성탄절', '2027-12-27': '대체공휴일',
    '2028-01-01': '신정', '2028-01-25': '설날', '2028-01-26': '설날', '2028-01-27': '설날', '2028-03-01': '삼일절',
    '2028-04-12': '국회의원선거', '2028-05-02': '부처님오신날', '2028-05-05': '어린이날', '2028-06-06': '현충일',
    '2028-08-15': '광복절', '2028-10-02': '추석', '2028-10-03': '추석·개천절', '2028-10-04': '추석',
    '2028-10-05': '대체공휴일', '2028-10-09': '한글날', '2028-12-25': '성탄절'
  };
  function holidayName(iso) { return HOLIDAYS[str(iso)] || ''; }
  // 빨간 날 — 일요일이거나 공휴일
  function isRedDay(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(iso));
    if (!m) return false;
    return !!HOLIDAYS[str(iso)] || new Date(+m[1], +m[2] - 1, +m[3]).getDay() === 0;
  }
  // 기사 정보 칸: 전화·차량은 카톡 문구에 쓰이고, 경력·페이·사는곳·메모는 사장님이 보는 용도라 문구에는 절대 안 나간다
  // photo 는 사진 자체가 아니라 사진 한 장의 id (사진은 다른 사진들과 같은 곳에 저장된다, 2026-10-16)
  var PERSON_KEYS = ['phone', 'car', 'career', 'pay', 'home', 'memo', 'grade', 'photo', 'bank', 'account'];   // 은행·계좌 = 💸 페이 보내기 (12/10)
  // 페이(일당) — 8~30 만원, 숫자만 쓴다. '일 28만 식대포함' 처럼 적어둔 예전 값은 숫자만 남긴다 (2026-10-16)
  var PAY_MIN = 8, PAY_MAX = 30;
  function payOf(v) {
    var m = /\d+/.exec(str(v));
    if (!m) return '';
    var n = parseInt(m[0], 10);
    return (n >= PAY_MIN && n <= PAY_MAX) ? String(n) : '';
  }
  var PERSON_GRADES = ['A', 'B', 'C', 'F'];   // 기사 등급 — 사장님이 보는 용도, 카톡 문구에는 안 나간다
  function gradeOk(v) { return PERSON_GRADES.indexOf(str(v)) !== -1 ? str(v) : ''; }
  function personOf(people, name) {
    var p = (people && people[str(name)]) || {};
    var out = { name: str(name) };
    PERSON_KEYS.forEach(function (k) { out[k] = k === 'grade' ? gradeOk(p[k]) : k === 'pay' ? payOf(p[k]) : str(p[k]); });
    return out;
  }
  // 한 사람의 칸을 일부만 바꾼 새 표를 돌려준다(원본은 안 바뀐다). 6칸이 모두 비면 그 이름을 지운다
  function mergePerson(people, name, patch) {
    var out = Object.assign({}, people || {});
    var n = str(name);
    if (!n) return out;
    var cur = personOf(people, n), next = {}, any = false;
    PERSON_KEYS.forEach(function (k) {
      var given = Object.prototype.hasOwnProperty.call(patch || {}, k);
      var v = !given ? cur[k] : k === 'grade' ? (str(patch[k]) === '' ? '' : (gradeOk(patch[k]) || cur[k])) : k === 'pay' ? payOf(patch[k]) : str(patch[k]);
      next[k] = v;
      if (next[k]) any = true;
    });
    if (any) out[n] = next; else delete out[n];
    return out;
  }
  /* 팀원 한꺼번에 넣기 (11/2 사장님 — 문자 기록에서 뽑은 명단을 붙여 넣는다).
     한 줄에 한 사람: '이종암 기공 010-1234-5678 15' — 이름(첫 한글 낱말), 번호, 8~30 숫자는 일당, 나머지는 메모 */
  function parseTeamPaste(text) {
    var out = [];
    String(text == null ? '' : text).split(/\r?\n/).forEach(function (line) {
      var l = line.trim();
      var pm = /(?:\+82[\s-]?|0)1\d[\s.-]?\d{3,4}[\s.-]?\d{4}/.exec(l);
      if (!pm) return;
      var phone = pm[0].replace(/\D/g, '').replace(/^82/, '0');
      var rest = (l.slice(0, pm.index) + ' ' + l.slice(pm.index + pm[0].length)).replace(/[|,\t]/g, ' ');
      var nm = /[가-힣]{2,5}/.exec(rest);
      if (!nm) return;
      rest = rest.replace(nm[0], ' ');
      var pay = '';
      rest = rest.replace(/(^|\s)(\d{1,2})(만)?(?=\s|$)/, function (m, a, n) { var p = payOf(n); if (p && !pay) { pay = p; return a; } return m; });
      out.push({ name: nm[0], phone: phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3'), pay: pay, memo: rest.replace(/\s+/g, ' ').trim() });
    });
    return out;
  }
  // 명단에 합치기 — 새 이름은 맨 뒤에. 이미 있는 이름은 빈 칸(번호·일당·메모)만 채운다.
  // 같은 이름인데 번호가 다르면 건드리지 않고 skipped 로 알린다 (동명이인)
  function mergeTeamPaste(team, people, rows) {
    var t = (team || []).slice(), ppl = Object.assign({}, people || {}), added = [], filled = [], skipped = [];
    (rows || []).forEach(function (r) {
      var have = t.filter(function (n) { return normName(n) === normName(r.name); })[0];
      if (!have) {
        t.push(r.name); added.push(r.name);
        ppl = mergePerson(ppl, r.name, { phone: r.phone, pay: r.pay, memo: r.memo });
        return;
      }
      var cur = personOf(ppl, have);
      if (cur.phone && phoneDigits(cur.phone) !== phoneDigits(r.phone)) { skipped.push(r.name); return; }
      var patch = {};
      if (!cur.phone) patch.phone = r.phone;
      if (!cur.pay && r.pay) patch.pay = r.pay;
      if (!cur.memo && r.memo) patch.memo = r.memo;
      if (Object.keys(patch).length) { ppl = mergePerson(ppl, have, patch); filled.push(have); }
    });
    return { team: t, people: ppl, added: added, filled: filled, skipped: skipped };
  }
  // 현장에 오는 사람과 오는 날 [{name, dates}] — 처음 나온 순.
  // 오늘 이후로 배치된 날이 있으면 그 날들만 (지난 날 인원까지 보내면 누가 오는지 헷갈린다),
  // 없으면 전부. 날짜를 아직 안 정한 날의 인원도 넣는다 (날짜 없이)
  function visitsByPerson(site, today) {
    var t = str(today) || todayIso();
    var days = daysOf(site).map(function (d) { return { date: str(d.date), staff: staffOf(d) }; })
      .filter(function (d) { return d.staff.length; });
    var upcoming = days.filter(function (d) { return isIsoDate(d.date) && d.date >= t; });
    var use = (upcoming.length ? upcoming : days).slice().sort(function (a, b) {
      if (!a.date !== !b.date) return a.date ? -1 : 1;          // 날짜 없는 날은 뒤로
      return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0);
    });
    var order = [], dates = {};
    use.forEach(function (d) {
      d.staff.forEach(function (n) {
        if (!dates[n]) { dates[n] = []; order.push(n); }
        if (isIsoDate(d.date) && dates[n].indexOf(d.date) === -1) dates[n].push(d.date);
      });
    });
    return order.map(function (n) { return { name: n, dates: dates[n] }; });
  }
  function datesText(dates) { return dates.length ? ' — ' + dates.map(dayLabel).join(', ') : ''; }

  // 업자에게: 우리 작업자 연락처 (차량번호가 있으면 같이 — 업자가 관리실에 등록해 주는 일이 많다)
  // 오는 사람이 없으면 ''. missing 에는 연락처가 없는 사람 이름을 담아 돌려준다
  function buildWorkerContacts(site, people, today, missing) {
    var v = visitsByPerson(site, today);
    if (!v.length) return '';
    var lines = v.map(function (x) {
      var p = personOf(people, x.name);
      if (!p.phone && missing) missing.push(x.name);
      return [p.name, p.phone, p.car ? '(차량 ' + p.car + ')' : ''].filter(Boolean).join(' ') + datesText(x.dates);
    });
    return '[' + titleLine(site) + '] 작업자 연락처\n' + lines.join('\n');
  }
  // 관리실·차량등록용: 차량번호와 오는 날만 (전화번호는 뺀다). 차량번호 있는 사람이 없으면 ''
  function buildCarList(site, people, today, missing) {
    var lines = [];
    visitsByPerson(site, today).forEach(function (x) {
      var p = personOf(people, x.name);
      if (p.car) lines.push(p.car + ' (' + p.name + ')' + datesText(x.dates));
      else if (missing) missing.push(x.name);
    });
    if (!lines.length) return '';
    return '[' + titleLine(site) + '] 방문 차량\n' + lines.join('\n');
  }
  // 작업자에게: 업자(거래처) 담당자 연락처. 담당자가 없으면 ''
  function buildClientContacts(site, client) {
    var cs = ((client && client.contacts) || [])
      .map(function (c) { return [str(c && c.name), str(c && c.phone)].filter(Boolean).join(' '); })
      .filter(Boolean);
    if (!cs.length) return '';
    var who = str(client && client.name);
    return '[' + titleLine(site) + ']\n업체' + (who ? ' ' + who : '') + '\n' + cs.join('\n');
  }

  // 팀원 공유용 인원 줄. 하루면 '👤 김기사·박기사', 여러 날이면 '👤 9/19 김기사·박기사 / 9/20 김기사'
  // 필요 인원을 정해뒀으면 앞에 '필요 3명 —' 이 붙는다. 인원이 빈 날은 건너뛰고, 전부 비면 ''
  // (필요 인원만 정하고 아무도 안 넣었으면 '👤 필요 3명 — 아직 미배정')
  function staffLine(site) {
    var need = needStaffOf(site);
    var head = '👤 ' + (need ? '필요 ' + need + '명 — ' : '');
    var ds = daysOf(site).filter(function (d) { return staffOf(d).length; });
    if (!ds.length) return need ? head + '아직 미배정' : '';
    if (daysOf(site).length === 1) return head + staffOf(ds[0]).join('·');
    return head + ds.map(function (d) { return shortDate(d.date) + ' ' + staffOf(d).join('·'); }).join(' / ');
  }
  // 팀원 공유용 부족 인원 줄 — '⚠ 인원 부족: 10명 중 6명 (4명 더 필요)'. 다 채웠으면 ''
  function staffShortLine(site) {
    var st = staffStatus(site);
    if (!st.short) return '';
    return '⚠ 인원 부족: ' + st.need + '명 중 ' + st.have + '명 (' + st.short + '명 더 필요)';
  }

  // 날짜 없는 현장 먼저(미정), 그 다음 날짜 오름차순, 동률은 최근 생성 우선. 원본 유지
  // 날짜 없는 현장(아직 안 잡힌 일)이 맨 위, 그 다음 날짜 내림차순 —
  // 최근에 한 현장이 맨 위로 온다 (2026-09-23). 지난 현장을 다시 볼 일이
  // 많은데 예전에는 오름차순이라 최근 것이 맨 아래에 처박혔다.
  function sortSites(sites) {
    return sites.slice().sort(function (a, b) {
      // 넘긴 현장은 날짜를 비웠어도 원래 시공일 자리에 (맨 위 '날짜 미정' 으로 올라오지 않게)
      var keyOf = function (s) { var h = handoverOf(s); return str(s.date) || (h ? str(h.date) || str(h.at) : ''); };
      var da = keyOf(a), db = keyOf(b);
      if (!da && db) return -1;
      if (da && !db) return 1;
      if (da !== db) return da > db ? -1 : 1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  // 새 현장 색: 해당 거래처의 현장 수 mod 8
  function nextColor(sites, clientId) {
    var n = sites.filter(function (s) { return s.clientId === clientId; }).length;
    return n % COLOR_COUNT;
  }

  // 동기화 큐 병합: 같은 type+id 는 마지막 op 로 교체 (delete 도 이전 upsert 를 지우고 뒤에 붙음). 원본 유지
  function mergeQueue(queue, op) {
    var out = (queue || []).filter(function (o) { return !(o.type === op.type && o.id === op.id); });
    out.push(op);
    return out;
  }

  // ---------- 현장 후기 (2026-09-27) ----------
  // 현장이 끝나면 정해둔 질문에 답하고 태그를 달아 두었다가, 태그·질문별로 모아 보며 다음 현장을 고친다.
  // site.review = { answers: { 질문문구: 답 }, tags: [태그] }. 답은 질문 문구로 찾는다 —
  // 설정에서 질문을 지우거나 바꿔도 적어 둔 답은 그대로 남는다.
  /* ---------- 팀원 작업내역 (2026-10-23) ----------
     설정 › 팀원 명단에서 한 사람이 언제 어느 현장에서 일했는지 첫 작업부터 모아 본다 — 새로 들어온 기사의
     성장을 확인하려고. 자료는 현장의 날짜별 인원(days[].staff)과 AS·추가작업 출동(services[].staff).
     N일차 = 오늘까지 일한 날의 수(같은 날 두 현장이어도 하루). 경과 = 첫 작업부터 오늘까지 달력 날 수.
     AS 발생 = 이 사람이 시공한 현장에 그날 뒤로 AS 가 잡힌 것 (본인 AS 출동이 아니라 품질 신호) */
  function personHistory(sites, name, today) {
    var me = normName(name);
    today = isIsoDate(today) ? today : todayIso();
    var ent = [];
    var others = function (staff) { return (staff || []).map(str).filter(function (n) { return n && normName(n) !== me; }); };
    var mine = function (staff) { return (staff || []).some(function (n) { return normName(n) === me; }); };
    (sites || []).forEach(function (s) {
      if (!s) return;
      var days = (s.days || []).filter(function (d) { return d && isIsoDate(d.date); });
      days.forEach(function (d, i) {
        if (!mine(d.staff)) return;
        ent.push({ date: d.date, site: s, kind: '시공', with: others(d.staff), dayNo: i + 1, dayCount: days.length });
      });
      (s.services || []).forEach(function (v) {
        if (!v || !isIsoDate(v.date) || !mine(v.staff)) return;
        ent.push({ date: v.date, site: s, kind: v.kind === '추가' ? '추가' : 'AS', with: others(v.staff), request: str(v.request) });
      });
    });
    ent.forEach(function (e) {
      e.asAfter = e.kind !== '시공' ? 0 : (e.site.services || []).filter(function (v) {
        return v && v.kind !== '추가' && isIsoDate(v.date) && v.date > e.date;
      }).length;
    });
    ent.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : str(a.site.name).localeCompare(str(b.site.name)); });
    var past = ent.filter(function (e) { return e.date <= today; });
    var upcoming = ent.filter(function (e) { return e.date > today; });
    var dates = [];
    past.forEach(function (e) { if (dates.indexOf(e.date) === -1) dates.push(e.date); });
    past.forEach(function (e) { e.workDayNo = dates.indexOf(e.date) + 1; });
    var first = dates[0] || '';
    // 최근 8주 (월요일 시작) 일한 날 수
    var dow = new Date(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10)).getDay();
    var thisMon = addDays(today, -((dow + 6) % 7));
    var weeks = [];
    for (var k = 7; k >= 0; k--) {
      var st = addDays(thisMon, -7 * k), en = addDays(st, 6);
      weeks.push({ start: st, count: dates.filter(function (d) { return d >= st && d <= en; }).length });
    }
    var pc = {};
    past.forEach(function (e) { e.with.forEach(function (n) { (pc[n] = pc[n] || {})[e.date] = true; }); });
    var partners = Object.keys(pc).map(function (n) { return { name: n, days: Object.keys(pc[n]).length }; })
      .sort(function (a, b) { return b.days - a.days || a.name.localeCompare(b.name); });
    var siteIds = {}, asIds = {};
    past.forEach(function (e) { if (e.kind === '시공') { siteIds[e.site.id] = true; if (e.asAfter) asIds[e.site.id] = true; } });
    return {
      first: first, last: dates[dates.length - 1] || '', workDays: dates.length, workedToday: dates.indexOf(today) !== -1,
      elapsed: first ? dayDiff(first, today) + 1 : 0,
      thisMonth: dates.filter(function (d) { return d.slice(0, 7) === today.slice(0, 7); }).length,
      weeks: weeks, partners: partners, sites: Object.keys(siteIds).length, asSites: Object.keys(asIds).length,
      past: past.slice().reverse(), upcoming: upcoming,
    };
  }

  /* 현장업무(관리자 앱) 작업 기록 (2026-10-23, 2026-10-24 탭 두 개로 줄임) — n8n worker-history 가 준 tasks 로
     품목별 경험(품목을 누르면 현장별로 펼침)과 현장별 경험을 낸다.
     tasks: [{ 현장ID, 현장명, 시공일자, 품목, 뒷정리, 밑작업, 시공, 밑작업완료, 시공완료, 전사진, 후사진 }]
     품목은 구역을 떼고 묶는다 ('방2샤시 2' → '샤시', '거실화장실문' → '화장실문'). 뒷정리(현장세팅·마무리)는 뺀다 */
  function itemKind(n) {
    var k = str(n).replace(/^\s*\d+층\s*/, '').replace(/^\s*(방\d+|안방|거실|주방|현관|드레스룸|다용도실|세탁실)\s*/, '')
      .replace(/\s*\d+\s*$/, '').trim();
    return k.length > 1 ? k : str(n).replace(/\s*\d+\s*$/, '').trim();   // '현관문' 이 '문' 이 되면 안 된다
  }
  /* ---------- 작업시간 (2026-10-24 사장님) ----------
     팀원이 성장하는지 보려고 밑작업 시간을 잰다. 기사가 따로 누르는 건 없다:
       시작 = 그날 그 현장에서 공지 확인 보고를 누른 시각 (starts[현장ID] = ['YYYY-MM-DD HH:MM', …], 한국시간)
       끝   = 품목마다 완료 보고를 누른 시각 (밑작업완료시각/시공완료시각, ISO)
     한 현장·하루 안에서 완료를 시각 순으로 늘어놓고 앞 완료(첫 품목은 시작)부터의 간격을 그 품목 시간으로 본다.
     12~1시 점심은 뺀다. 몇 분 안에 연달아 완료한 품목(다 해두고 한꺼번에 누름)은 그 구간을 개수대로 나눈다.
     샤시·문+틀만 보여주지만, 다른 품목의 완료도 구간을 나누는 데는 쓴다 (그 시간이 샤시에 섞이지 않게) */
  var KST = 9 * 3600000, BATCH_MS = 3 * 60000, MAX_MIN = 8 * 60;
  function kstDay(ms) { return new Date(ms + KST).toISOString().slice(0, 10); }
  function kstMs(day, hm) {   // 'YYYY-MM-DD', 'HH:MM' (한국시간) → ms
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day), h = /^(\d{1,2}):(\d{2})$/.exec(hm);
    return d && h ? Date.UTC(+d[1], +d[2] - 1, +d[3], +h[1], +h[2]) - KST : NaN;
  }
  function lunchOverlap(a, b) {   // a~b 구간이 그날 12~13시와 겹치는 ms
    var day = kstDay(a), s = kstMs(day, '12:00'), e = kstMs(day, '13:00');
    return Math.max(0, Math.min(b, e) - Math.max(a, s));
  }
  // → { '<tasks 순번>|밑작업': 분, '<순번>|시공': 분 } (못 잰 것은 넣지 않는다)
  function workDurations(tasks, starts) {
    var groups = {};
    (tasks || []).forEach(function (t, i) {
      if (!t || t.뒷정리) return;
      ['밑작업', '시공'].forEach(function (stage) {
        if (!t[stage]) return;
        var at = Date.parse(str(t[stage + '완료시각']));
        if (!isFinite(at)) return;
        var g = str(t.현장ID) + '|' + kstDay(at);
        (groups[g] = groups[g] || []).push({ key: i + '|' + stage, at: at, 현장ID: str(t.현장ID) });
      });
    });
    var out = {};
    Object.keys(groups).forEach(function (g) {
      var ev = groups[g].sort(function (a, b) { return a.at - b.at; });
      var day = kstDay(ev[0].at);
      var st = ((starts || {})[ev[0].현장ID] || []).map(function (l) { return str(l); })
        .filter(function (l) { return l.slice(0, 10) === day; })
        .map(function (l) { return kstMs(day, l.slice(11, 16)); })
        .filter(function (ms) { return isFinite(ms) && ms <= ev[0].at; }).sort(function (a, b) { return a - b; })[0];
      var prev = isFinite(st) ? st : null;
      for (var i = 0; i < ev.length;) {
        var j = i;
        while (j + 1 < ev.length && ev[j + 1].at - ev[j].at <= BATCH_MS) j++;
        var last = ev[j].at;
        if (prev !== null) {
          var min = (last - prev - lunchOverlap(prev, last)) / 60000 / (j - i + 1);
          if (min > 0 && min <= MAX_MIN) for (var k = i; k <= j; k++) out[ev[k].key] = Math.round(min);
        }
        prev = last;
        i = j + 1;
      }
    });
    return out;
  }
  // 시간을 볼 품목 묶음: 샤시는 종류·면별 1m당, 문+틀은 1개당 (사장님: 가장 많은 두 품목만)
  function timedKind(kind) { return kind === '샤시' ? 'm' : kind === '문+틀' ? 'ea' : ''; }
  function timeTrend(values) {   // 오래된 순 숫자 → { avg, first, last } (넷 이상이면 앞뒤 3번씩, 적으면 반씩)
    var v = (values || []).filter(function (x) { return x > 0; });
    if (!v.length) return null;
    var avg = function (a) { return Math.round(a.reduce(function (s, x) { return s + x; }, 0) / a.length); };
    var out = { avg: avg(v), n: v.length };
    if (v.length >= 4) {
      var k = Math.min(3, Math.floor(v.length / 2));
      out.first = avg(v.slice(0, k)); out.last = avg(v.slice(-k)); out.k = k;
    }
    return out;
  }
  /* 시간 묶음 → [{ label, unit: 'm'|'ea', rows(최근 순, 값 있는 것 먼저 아님), trend, spark(오래된 순 값) }] */
  function timeGroups(kind) {
    var unit = timedKind(kind.name);
    if (!unit) return [];
    var groups = {}, order = [];
    kind.rows.forEach(function (r) {
      if (!r.밑작업) return;
      var label = unit === 'ea' ? '1개당' : (r.샤시종류 ? r.샤시종류 + ' ' + (r.시공면 || '면 모름') : '종류 모름');
      if (!groups[label]) { groups[label] = { label: label, unit: unit, rows: [] }; order.push(label); }
      var per = null;
      if (r.밑분 > 0 && !r.측정제외) per = unit === 'ea' ? r.밑분 : (r.길이m > 0 ? Math.round(r.밑분 / r.길이m) : null);
      groups[label].rows.push(Object.assign({}, r, { per: per }));
    });
    return order.map(function (l) {
      var g = groups[l];
      var chrono = g.rows.filter(function (r) { return r.per > 0; }).slice().sort(function (a, b) { return a.밑완료at - b.밑완료at; });   // 실제 완료한 순
      g.spark = chrono.map(function (r) { return r.per; });
      g.trend = timeTrend(g.spark);
      return g;
    }).sort(function (a, b) { return (a.label === '종류 모름') - (b.label === '종류 모름') || b.rows.length - a.rows.length; });
  }
  /* sites = 이 앱의 현장 목록, name = 기사 이름. 이 앱 현장에 현장업무가 이어져 있으면(adminId) 날짜는
     그 기사가 실제로 일한 첫날(인원 칸), 아니면 현장업무의 시공일자. 현장업무 기록이 없는 이 앱 현장도 현장별에 남긴다.
     돌려줌: { kinds: [{ name, 밑, 밑완료, 시, 시완료, rows: [{ 현장ID, 현장명, date, 품목, 밑작업, 밑작업완료, 시공, 시공완료 }] }],
               sites: [{ key, siteId, 현장명, date, items: [...같은 줄], cleanup, noAdmin }] } — 둘 다 최근 순 */
  function workerExperience(tasks, sites, name, starts) {
    var me = normName(name);
    var dur = workDurations(tasks, starts);
    var byAdmin = {}, byName = {}, workDate = {}, matched = {};
    (sites || []).forEach(function (s) {
      if (!s) return;
      var d = ((s.days || []).find(function (x) { return x && isIsoDate(x.date) && (x.staff || []).some(function (n) { return normName(n) === me; }); }) || {}).date || '';
      workDate[s.id] = d;
      if (s.adminId) byAdmin[s.adminId] = s;
      else byName[normName(titleLine(s))] = s;   // 현장업무를 안 이었으면 이름이 같은 현장으로 짝짓는다
    });
    var kinds = {}, siteMap = {};
    var siteOf = function (t) {
      var key = t.현장ID || ('nm:' + t.현장명);
      if (!siteMap[key]) {
        var local = (t.현장ID && byAdmin[t.현장ID]) || byName[normName(t.현장명)];
        if (local) matched[local.id] = true;
        siteMap[key] = { key: key, siteId: local ? local.id : '', 현장명: local ? titleLine(local) : str(t.현장명),
          date: (local && workDate[local.id]) || (isIsoDate(t.시공일자) ? t.시공일자 : ''), items: [], cleanup: 0, noAdmin: false };
      }
      return siteMap[key];
    };
    (tasks || []).forEach(function (t, ti) {
      if (!t) return;
      var s = siteOf(t);
      if (t.뒷정리) { s.cleanup++; return; }
      var row = { 현장ID: t.현장ID || '', siteId: s.siteId, 현장명: s.현장명, date: s.date, 품목: str(t.품목),
        밑작업: !!t.밑작업, 밑작업완료: !!t.밑작업완료, 시공: !!t.시공, 시공완료: !!t.시공완료,
        // 작업시간 (2026-10-24): 분, 그리고 샤시면 종류·면·길이 (관리자앱에서 사장님이 고름)
        밑분: dur[ti + '|밑작업'] || null, 시분: dur[ti + '|시공'] || null, 밑완료at: Date.parse(str(t.밑작업완료시각)) || 0,
        샤시종류: str(t.샤시종류), 시공면: str(t.시공면), 길이m: Number(t.길이m) > 0 ? Number(t.길이m) : null,
        측정제외: !!t.측정제외, 샤시크기: str(t.샤시크기) };   // 관리자앱 '측정 필요없음' — 통계에서 뺀다
      s.items.push(row);
      var k = itemKind(t.품목);
      var e = kinds[k] || (kinds[k] = { name: k, 밑: 0, 밑완료: 0, 시: 0, 시완료: 0, rows: [] });
      if (row.밑작업) { e.밑++; if (row.밑작업완료) e.밑완료++; }
      if (row.시공) { e.시++; if (row.시공완료) e.시완료++; }
      e.rows.push(row);
    });
    // 현장업무 기록이 없는 이 앱 현장 (연결 안 했거나 그 현장에서 맡은 품목이 없다)
    (sites || []).forEach(function (s) {
      if (!s || !workDate[s.id]) return;
      if (matched[s.id]) return;
      siteMap['local:' + s.id] = { key: 'local:' + s.id, siteId: s.id, 현장명: titleLine(s), date: workDate[s.id], items: [], cleanup: 0, noAdmin: true };
    });
    var byDate = function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : str(a.현장명).localeCompare(str(b.현장명)) || str(a.품목).localeCompare(str(b.품목)); };
    var kindList = Object.keys(kinds).map(function (k) { kinds[k].rows.sort(byDate); kinds[k].times = timeGroups(kinds[k]); return kinds[k]; })
      .sort(function (a, b) { return (b.밑 + b.시) - (a.밑 + a.시) || a.name.localeCompare(b.name); });
    var siteList = Object.keys(siteMap).map(function (k) { return siteMap[k]; }).filter(function (s) { return s.items.length || s.noAdmin; }).sort(byDate);
    return { kinds: kindList, sites: siteList };
  }

  /* 하루 평가 저장값 (2026-10-23). 작업내역에서 평가 칸은 뺐지만(2026-10-24 사장님) 이미 매긴 값은 버리지 않고 둔다 */
  function normalizeEvals(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (name) {
      var n = str(name), days = raw[name];
      if (!n || !days || typeof days !== 'object') return;
      Object.keys(days).forEach(function (d) {
        var v = days[d] || {}, s = Math.round(Number(v.s) || 0), note = str(v.n);
        if (!isIsoDate(d)) return;
        if (s < 0 || s > 5) s = 0;
        if (!s && !note) return;
        (out[n] = out[n] || {})[d] = { s: s, n: note };
      });
    });
    return out;
  }

  /* 업체 확인 질문 (2026-11-01 사장님) — 빈칸이 아니어도 시공 1주 전에 업체에 꼭 묻는 것. 설정 › 문구 에서 더하고 고친다.
     노트북(카톡 읽기)이 비번·화장실·필름 빈칸과 함께 번호를 매겨 업체 방에 묻고, 답을 site.checks[id] 에 넣는다.
     ok = 확답만 받으면 되는 부탁 ('네' 가 오면 '확답 받음'). off = 잠시 안 묻기. text 의 {날짜} 는 그 현장 시공날짜(11/25)로 바뀐다 */
  var DEFAULT_CHECKS = [
    { id: 'door', text: '방문이 상하좌우 문틀에 닿는지 (닿으면 목수님 조정 부탁드려요)', ok: false },
    { id: 'overlap', text: '{날짜}에 겹치는 다른 공정', ok: false },
    { id: 'xmark', text: '현관문 부속교환할 부분에 마카펜으로 X 표시 부탁드려요', ok: true }
  ];
  /* 📋 업체 확인 질문폼 (2026-11-13 사장님: 답이 너무 다양해 앱에 잘 안 들어간다 → 업체는 보기에서 고르기만).
     질문마다 opts = 보기(사장님이 설정에서 만든다), free = '직접 쓰기'도 받기. 처음 쓰는 질문은 아래 기본 보기 */
  var DEFAULT_ASK_OPTS = {
    door: ['안 닿음', '닿음 → 목수님 조정', '아직 모름'],
    overlap: ['없음', '도배', '바닥', '전기'],
    xmark: ['표시해 둠', '교체할 부속 없음', '당일 알려드림'],
    toilet: ['안방 화장실', '거실 화장실', '사용 불가']
  };
  var PW_OPTS = ['비번 없음(열려 있음)', '당일 알려드림'];
  var ASK_MAX_OPTS = 8;
  function cleanOpts(list) {
    var seen = {};
    return (Array.isArray(list) ? list : []).map(function (o) { return str(o).slice(0, 40); })
      .filter(function (o) { if (!o || seen[o]) return false; seen[o] = true; return true; }).slice(0, ASK_MAX_OPTS);
  }
  function normalizeChecks(list) {
    if (!Array.isArray(list)) list = DEFAULT_CHECKS;
    var seen = {};
    return list.map(function (c) {
      c = c && typeof c === 'object' ? c : {};
      var id = str(c.id);
      return { id: id, text: str(c.text), ok: !!c.ok, off: !!c.off,
        opts: Array.isArray(c.opts) ? cleanOpts(c.opts) : (DEFAULT_ASK_OPTS[id] || []).slice(), free: c.free === undefined ? true : !!c.free };
    }).filter(function (c) { if (!c.id || !c.text || seen[c.id]) return false; seen[c.id] = true; return true; });
  }
  // 화장실 보기 — 설정 › 업체 확인 질문 맨 위 (settings.toiletOpts)
  function toiletOpts(settings) { return fieldOpts(settings, 'toilet'); }
  /* 칸마다 드롭다운 (2026-11-13 사장님: '업체 확인' 칸이 따로 있어 헷갈린다 → 현장 칸에 바로 드롭다운).
     맨 위 '안 묻기'(기본)·'❓ 업체에 묻기', 그 아래 사장님이 설정에서 정한 목록 (settings.fieldOpts[칸]).
     업체 질문폼에도 같은 목록이 나간다. 선택형 칸(차량등록·화물EV)은 칸의 보기 그대로 */
  var ASK_KEYS = ['pwLobby', 'pwUnit', 'barrier', 'gate', 'carReg', 'parking', 'cargoEv', 'toilet'];
  var DEFAULT_FIELD_OPTS = {
    pwLobby: ['없음(열려 있음)', '경비실 호출'],
    pwUnit: ['없음(열려 있음)'],
    barrier: ['경비호출', '비번'],
    gate: ['따로 없음', '있음'],
    parking: ['지하주차장', '지상 주차', '주차 어려움'],
    toilet: ['안방 화장실', '거실 화장실', '사용 불가']
  };
  function fieldOpts(settings, key) {
    var f = FIELD_MAP[key];
    if (f && f.type === 'select') return (f.options || []).filter(function (o) { return o !== '미확인'; });
    var all = (settings || {}).fieldOpts || {};
    if (Array.isArray(all[key])) return cleanOpts(all[key]);
    if (key === 'toilet' && Array.isArray((settings || {}).toiletOpts)) return cleanOpts(settings.toiletOpts);   // 11/13 첫 판의 화장실 보기
    return (DEFAULT_FIELD_OPTS[key] || []).slice();
  }
  // 칸 값 (선택형은 { v } 안) — 드롭다운에 보일 글
  function fieldValue(site, key) {
    var f = FIELD_MAP[key], v = site && site[key];
    if (f && f.type === 'select') return v && v.v && v.v !== '미확인' ? str(v.v) : '';
    return str(v);
  }
  /* 이 현장에 물을 것 (2026-11-13 사장님: 모든 질문은 기본 '이 현장은 안 물음', 사장님이 풀어 준 것만 묻는다).
     site.askOn[id] = true 인 것만 묻는다 — id 는 pwLobby·pwUnit·toilet·films 와 업체 확인 질문 id */
  function askOn(site, id) { return !!(site && site.askOn && site.askOn[id]); }
  function checkText(c, site) {
    return String(c.text || '').replace(/\{날짜\}/g, site && site.date ? shortDate(site.date) : '시공날짜');
  }
  function checkAnswer(site, id) {
    var a = site && site.checks && site.checks[id];
    return a && typeof a === 'object' ? str(a.v) : str(a);
  }
  // '이 현장은 안 물음' — 11/13 부터 기본이 안 물음, 사장님이 풀어 준 것(askOn)만 묻는다. 안 묻는 질문은 못 받은 답으로도 안 센다
  function checkSkipped(site, id) {
    return !askOn(site, id);
  }

  var DEFAULT_REVIEW_QUESTIONS = ['시공후기', '개선사항은 무엇인가?', '견적과 다른 부분은 어떤 것이었나?'];
  var DEFAULT_REVIEW_TAGS = ['도배시공후', '바닥시공후'];
  var REVIEW_TAG_MAX = 5;

  function normalizeReview(raw) {
    var r = raw && typeof raw === 'object' ? raw : {};
    var answers = {};
    if (r.answers && typeof r.answers === 'object' && !Array.isArray(r.answers)) {
      Object.keys(r.answers).forEach(function (q) { answers[q] = r.answers[q] == null ? '' : String(r.answers[q]); });
    }
    var tags = [];
    (Array.isArray(r.tags) ? r.tags : []).forEach(function (t) {
      var v = String(t == null ? '' : t).trim();
      if (v && tags.indexOf(v) === -1 && tags.length < REVIEW_TAG_MAX) tags.push(v);
    });
    return { answers: answers, tags: tags };
  }
  function filledAnswers(site) {
    var a = (site && site.review && site.review.answers) || {};
    return Object.keys(a).filter(function (q) { return String(a[q] || '').trim(); });
  }
  function reviewHasContent(site) {
    return filledAnswers(site).length > 0 || !!(site && site.review && (site.review.tags || []).length);
  }
  function lastWorkDate(site) {
    var ds = (site && site.days || []).map(function (d) { return d && d.date; }).filter(isIsoDate).sort();
    return ds.length ? ds[ds.length - 1] : '';
  }
  // 시공 날짜가 모두 지났는데(오늘 작업 중이면 아직) 후기가 비었으면 알려 준다
  function reviewNeeded(site, today) {
    var last = lastWorkDate(site);
    return !!last && last < today && !reviewHasContent(site);
  }
  // 후기 탭에 보일 질문: 설정 질문 + 설정엔 없어졌지만 이 현장에 답이 남은 질문
  function reviewQuestionsOf(site, questions) {
    var out = (questions || []).slice();
    filledAnswers(site).forEach(function (q) { if (out.indexOf(q) === -1) out.push(q); });
    return out;
  }
  // 모아보기: 후기 있는 현장만, 마지막 시공일 최신순(날짜 없는 현장은 뒤).
  // question 을 주면 그 질문의 답이 있는 현장만, 그 답만 보인다
  function collectReviews(sites, opt) {
    var tag = opt && opt.tag, question = opt && opt.question;
    var out = [];
    (sites || []).forEach(function (s) {
      if (!reviewHasContent(s)) return;
      var tags = (s.review && s.review.tags) || [];
      if (tag && tags.indexOf(tag) === -1) return;
      var a = s.review.answers || {};
      var items = filledAnswers(s).filter(function (q) { return !question || q === question; })
        .map(function (q) { return { q: q, a: a[q] }; });
      if (question && !items.length) return;
      out.push({ site: s, lastDate: lastWorkDate(s), tags: tags.slice(), items: items });
    });
    return out.sort(function (x, y) {
      if (!x.lastDate !== !y.lastDate) return x.lastDate ? -1 : 1;
      return y.lastDate.localeCompare(x.lastDate);
    });
  }

  /* ---------- 할 일 (2026-10-14) ----------
     직접 넣는 할 일은 store 에 저장하고, 자동 할 일은 저장하지 않고 화면을 그릴 때마다 현장 상태로 계산한다.
     자동 할 일은 '오늘' 에만 뜬다 — 조건이 풀리면(필름 주문, 인원 채움, 부자재 체크) 저절로 사라진다.
     기준 일수는 설정(taskRules)에서 바꾼다. 시공 첫날이 지난 현장은 만들지 않는다 */
  var DEFAULT_TASK_RULES = { filmDays: 3, staffDays: 3, supplyDays: 1 };
  var MAX_TASK_DAYS = 14;
  function normalizeTaskRules(raw) {
    var r = raw && typeof raw === 'object' ? raw : {};
    var out = {};
    Object.keys(DEFAULT_TASK_RULES).forEach(function (k) {
      var v = Number(r[k]);
      out[k] = (isFinite(v) && v >= 0 && v <= MAX_TASK_DAYS && str(r[k]) !== '') ? Math.floor(v) : DEFAULT_TASK_RULES[k];
    });
    return out;
  }
  // 오늘부터 iso 까지 n 일 이하 남았나 (오늘 포함, 지난 날 제외)
  function within(today, iso, n) {
    if (!isIsoDate(iso)) return false;
    var d = dayDiff(today, iso);
    return d >= 0 && d <= n;
  }
  /* ---------- 필름 거래처(주문처) 2026-10-19 ----------
     필름을 주문하는 곳. 한솔·레놀릿처럼 주문처마다 담당자가 여러 명이고, 현장에서 필름명을 복사해
     그 담당자에게 바로 전화한다. settings.filmVendors = [{ id, name, people: [{ name, phone }] }] */
  function normalizeVendor(raw, i) {
    var v = raw && typeof raw === 'object' ? raw : {};
    var people = (Array.isArray(v.people) ? v.people : []).map(function (p) {
      return { name: str(p && p.name), phone: str(p && p.phone) };
    }).filter(function (p) { return p.name || p.phone; });
    return { id: str(v.id) || ('v' + (i + 1) + '_' + str(v.name).replace(/\s+/g, '')), name: str(v.name), people: people, addr: str(v.addr), memo: str(v.memo) };   // addr: 길안내 주소 (12/9), memo: 창고 비번 등 (12/16)
  }
  /* 📤 거래처 주소 보내기 (12/16 사장님: 다른 사람이 필름 받으러 갈 때) — 문자·카톡에 보낼 글.
     withMemo: 메모(창고 비번 등)도 넣을지 */
  function vendorAddrText(v, withMemo) {
    v = normalizeVendor(v, 0);
    var 줄 = ['[필름 받으러 가는 곳]', v.name];
    if (v.addr) {
      줄.push(v.addr);
      줄.push('🧭 길안내 https://map.kakao.com/link/search/' + v.addr.trim().replace(/\s+/g, '%20'));   // 한글은 그대로 (주소가 짧게 보이게), 띄어쓰기만 %20
    }
    var 담당 = v.people.filter(function (p) { return p.phone; })[0];
    if (담당) 줄.push('📞 ' + (담당.name ? 담당.name + ' ' : '') + 담당.phone);
    if (withMemo && v.memo) 줄.push('📝 ' + v.memo);
    return 줄.join('\n');
  }
  function filmVendors(settings) {
    return (((settings || {}).filmVendors) || []).map(normalizeVendor).filter(function (v) { return v.name; });
  }
  // 이 현장 필름명에 이름이 들어 있는 주문처 (한솔 콘크리트화이트 → 한솔). 없으면 null
  function vendorForSite(site, vendors) {
    var 글 = ((site && site.films) || []).map(function (r) { return str(r && r.code); }).join(' ').replace(/\s+/g, '').toLowerCase();
    if (!글) return null;
    var hit = (vendors || []).filter(function (v) {
      var n = v.name.replace(/\s+/g, '').toLowerCase();
      return n && 글.indexOf(n) !== -1;
    });
    return hit.length ? hit[0] : null;
  }
  /* 필름 주문 텔레그램 (2026-11-01 사장님) — 필름 줄마다 필요량을 다 고르면 n8n film-order 로 보낼 본문.
     텔레그램에 담당자 버튼이 뜨고, 누르면 사장님 폰(SMS Gateway)이 그 담당자에게 문자를 보낸다.
     아직 다 안 골랐거나, 이미 '필름 주문' 단계 이상이거나, 같은 내용을 이미 보냈으면(site.filmOrderAsk) null */
  var ORDER_BUTTONS = 10;   // 주문처 담당자 전부 (n8n 카톡_알림 버튼 10개까지, 사장님 11/1)
  function filmOrderAsk(site, settings) {
    if (handoverOf(site)) return null;
    var rows = ((site && site.films) || []).filter(function (r) { return r && str(r.code); });
    if (!rows.length || rows.some(function (r) { return !str(r.qty); }) || filmStageOf(site) >= 2) return null;
    var text = filmOrderSms(site, !!(settings && settings.smsSiteName));
    if (!text || str(site.filmOrderAsk) === text) return null;
    var vendors = filmVendors(settings), hit = vendorForSite(site, vendors);
    if (hit) vendors = [hit].concat(vendors.filter(function (v) { return v !== hit; }));   // 필름명에 이름이 든 주문처 먼저
    var people = [];
    vendors.forEach(function (v) {
      v.people.forEach(function (p) {
        if (phoneDigits(p.phone)) people.push({ label: v.name + (p.name ? '·' + p.name : ''), phone: phoneDigits(p.phone) });
      });
    });
    // items = 필름 탭 주문 기록에 남길 줄 ('ps170 1롤 · px450 30m 이상')
    return { siteId: site.id, name: titleLine(site), text: text, items: filmOrderText(site).split('\n').join(' · '),
      people: people.slice(0, ORDER_BUTTONS) };
  }

  /* ---------- AS 필름 박스 (2026-10-31 사장님) ----------
     시공 마지막 날 남은 필름 중 가장 긴 것만 박스에 넣고, 롤 테이프에 'ps010 300x2450'(번호 폭x길이, mm)을 적어
     사진을 찍는다. 앱은 그 현장에 site.filmBox = [{ id, code, w, l, at, usedAt, log:[{ at, from, to }] }] 로 남긴다.
     꺼내 쓰면 [다 씀](usedAt) 또는 [남은 길이](l 을 줄이고 log 에 남김). 같은 번호를 다시 올리면 새 치수로 바뀐다 */
  var FILM_LABEL_RE = /^(.*?)[\s,:]*(\d{2,5})\s*[xX×*]\s*(\d{2,5})\s*(?:mm)?\s*$/;
  // 'ps010 300x2450' → { code: 'PS010', w: 300, l: 2450 }. 치수가 없으면 번호만 (w, l = 0). 번호가 없으면 null
  function parseFilmLabel(text) {
    var t = str(text).replace(/\s+/g, ' ');
    if (!t) return null;
    var m = FILM_LABEL_RE.exec(t);
    var code = str(m ? m[1] : t).replace(/[\s,:]+$/, '').toUpperCase();
    if (!code) return null;
    return { code: code, w: m ? Number(m[2]) : 0, l: m ? Number(m[3]) : 0 };
  }
  // 여러 줄(또는 쉼표·슬래시로 나눈) 글 → 라벨 목록
  function parseFilmLabels(text) {
    return String(text == null ? '' : text).split(/[\n/;]+/).map(parseFilmLabel).filter(Boolean);
  }
  function filmSizeText(it) {
    var w = Number(it && it.w) || 0, l = Number(it && it.l) || 0;
    return w && l ? w + 'x' + l : (l ? '길이 ' + l : (w ? '폭 ' + w : ''));
  }
  function normalizeFilmBox(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (r) { return r && typeof r === 'object' && str(r.code); }).map(function (r, i) {
      return {
        id: str(r.id) || ('fb' + i + '_' + filmKey(r.code)),
        code: str(r.code),
        w: Math.max(0, Math.round(Number(r.w) || 0)),
        l: Math.max(0, Math.round(Number(r.l) || 0)),
        at: isIsoDate(r.at) ? r.at : '',
        usedAt: isIsoDate(r.usedAt) ? r.usedAt : '',
        log: (Array.isArray(r.log) ? r.log : []).filter(function (g) { return g && isIsoDate(g.at); })
          .map(function (g) { return { at: g.at, from: Number(g.from) || 0, to: Number(g.to) || 0 }; })
      };
    });
  }
  function filmBoxActive(box) { return normalizeFilmBox(box).filter(function (it) { return !it.usedAt; }); }
  /* 사진(또는 직접 적은) 라벨을 박스에 넣는다. 같은 번호가 박스에 있으면 그 줄을 새 치수로 바꾼다
     (다 쓴 줄이어도 다시 살린다). newId(i) 로 새 줄 id → { box, added, updated } */
  function filmBoxPut(box, labels, today, newId) {
    var out = normalizeFilmBox(box), added = 0, updated = 0;
    (labels || []).forEach(function (lb, i) {
      var k = filmKey(lb && lb.code);
      if (!k) return;
      var w = Math.max(0, Math.round(Number(lb.w) || 0)), l = Math.max(0, Math.round(Number(lb.l) || 0));
      var hit = out.filter(function (it) { return filmKey(it.code) === k; })[0];
      if (hit) {
        if (hit.l !== l && !hit.usedAt) hit.log.push({ at: today, from: hit.l, to: l });
        hit.code = str(lb.code); hit.w = w || hit.w; hit.l = l; hit.at = today; hit.usedAt = '';
        updated++;
      } else {
        out.push({ id: newId ? newId(i) : ('fb' + Date.now() + '_' + i), code: str(lb.code), w: w, l: l, at: today, usedAt: '', log: [] });
        added++;
      }
    });
    return { box: out, added: added, updated: updated };
  }
  function filmBoxUse(box, id, today) {
    return normalizeFilmBox(box).map(function (it) { return it.id === id ? Object.assign(it, { usedAt: today }) : it; });
  }
  // 남은 길이로 고친다. 0 이하면 다 쓴 것
  function filmBoxSetLength(box, id, l, today) {
    var n = Math.round(Number(l) || 0);
    return normalizeFilmBox(box).map(function (it) {
      if (it.id !== id) return it;
      if (n <= 0) return Object.assign(it, { usedAt: today });
      if (n !== it.l) it.log.push({ at: today, from: it.l, to: n });
      it.l = n;
      return it;
    });
  }
  function filmBoxUndoUse(box, id) {
    return normalizeFilmBox(box).map(function (it) { return it.id === id ? Object.assign(it, { usedAt: '' }) : it; });
  }
  // 줄 아래 작은 글: '10/31 넣음 · 11/15 1000 씀' / '10/31 넣음 → 11/15 다 씀'
  function filmBoxNote(it) {
    var parts = [it.at ? shortDate(it.at) + ' 넣음' : ''];
    var last = (it.log || [])[it.log.length - 1];
    if (last && last.from > last.to) parts.push(shortDate(last.at) + ' ' + (last.from - last.to) + ' 씀');
    var t = parts.filter(Boolean).join(' · ');
    return it.usedAt ? t + ' → ' + shortDate(it.usedAt) + ' 다 씀' : t;
  }
  /* 모든 현장 박스에서 번호로 찾기 (다 쓴 것 빼고). 번호 일부만 쳐도 된다(ps01 → PS010).
     빈 칸이면 전체. 번호순, 같은 번호는 최근에 넣은 것 먼저 → [{ site, item }] */
  function filmBoxSearch(sites, query) {
    var q = filmKey(query), out = [];
    (sites || []).forEach(function (s) {
      filmBoxActive(s && s.filmBox).forEach(function (it) {
        if (!q || filmKey(it.code).indexOf(q) !== -1) out.push({ site: s, item: it });
      });
    });
    return out.sort(function (a, b) {
      var ka = filmKey(a.item.code), kb = filmKey(b.item.code);
      if (ka !== kb) return ka < kb ? -1 : 1;
      return a.item.at < b.item.at ? 1 : (a.item.at > b.item.at ? -1 : 0);
    });
  }

  /* ---------- 내 차 재고 (2026-10-19) ----------
     본드·장갑 같은 상비 부자재는 현장마다 '준비'하는 게 아니라 차에 싣고 다니다가 현장에서 꺼내 쓴다(불출).
     그래서 보충은 현장이 아니라 '나'에게 붙는 할 일이다 — 현장이 3곳이어도 할 일은 하나.
     목록은 설정의 부자재 기본 항목(settings.supplyDefaults = 차 상비품)을 그대로 쓰고,
     모자란 것만 settings.stockLow = { 품목명: true } 로 표시해 둔다. */
  function stockNames(settings) {
    var out = [], 본 = {};
    (((settings || {}).supplyDefaults) || []).forEach(function (n) {
      var v = str(n);
      if (v && !본[v]) { 본[v] = true; out.push(v); }
    });
    return out;
  }
  function isStockItem(settings, name) { return stockNames(settings).indexOf(str(name)) !== -1; }
  // 지금 모자란 상비품 이름들 (목록에서 빠진 이름은 무시)
  function stockLowNames(settings) {
    var low = ((settings || {}).stockLow) || {};
    return stockNames(settings).filter(function (n) { return !!low[n]; });
  }
  // 부족 표시를 켜고 끈 새 표를 돌려준다 (원본은 안 바뀐다)
  function setStockLow(settings, name, low) {
    var out = Object.assign({}, ((settings || {}).stockLow) || {});
    var n = str(name);
    if (!n) return out;
    if (low) out[n] = true; else delete out[n];
    return out;
  }

  function autoTasks(sites, today, rules, holds, settings) {
    var r = normalizeTaskRules(rules);
    var out = [];
    var make = function (kind, id, title, link) {
      out.push({ id: id, auto: true, kind: kind, title: title, date: today, time: '', link: link, done: false });
    };
    (sites || []).forEach(function (s) {
      if (!s || !s.id) return;
      var name = titleLine(s);
      var siteLink = { type: 'site', id: s.id, siteId: s.id, label: name };
      var first = str(s.date);
      if (within(today, first, r.filmDays) && filmStageOf(s) < 2) make('film', 'auto:film:' + s.id, '필름 주문: ' + name, siteLink);
      var rcShort = recruitShort(s);
      if (within(today, first, r.staffDays) && rcShort > 0) make('staff', 'auto:staff:' + s.id, '인원 모집: ' + name + ' (' + rcShort + '명 부족)', siteLink);
      // ✋ 직접 구인 (11/6): 문자 없이 사장님이 구한다 — 다 채울 때까지 날짜 기준 없이 날마다 남는다
      selfHireLeft(s, today).forEach(function (x) {
        make('selfhire', 'auto:selfhire:' + s.id + ':' + x.iso, '직접 구인: ' + name + ' · ' + dayLabel(x.iso) + ' (' + x.left + '명 남음)', siteLink);
      });
      /* 현장 자재: 차에 늘 싣고 다니는 상비품(설정의 부자재 기본 항목)은 뺀다 —
         그건 아래 '차 보충' 할 일 하나로 본다. 그 현장에만 챙겨야 하는 것만 현장 할 일로 */
      var 특수 = (s.supplies || []).filter(function (x) {
        return x && str(x.name) && !x.ready && !isStockItem(settings, x.name) && !isSiliconeSupply(s, x.name);
      }).map(function (x) { return str(x.name); });
      // 실리콘은 보충에 시간이 걸려 따로, 2일 전부터 (부자재 기준 일수와 무관)
      var 실 = siliconeLeft(s);
      if (within(today, first, SILICONE_DAYS) && 실.length) {
        make('silicone', 'auto:silicone:' + s.id, '실리콘 준비: ' + name + ' (' + 실.join('·') + ')', siteLink);
      }
      if (within(today, first, r.supplyDays) && 특수.length) {
        make('supply', 'auto:supply:' + s.id, '현장 자재 챙기기: ' + name + ' (' + 특수.join('·') + ')', siteLink);
      }
      servicesOf(s).forEach(function (v) {
        if (v.done || !within(today, str(v.date), r.supplyDays)) return;
        var ready = v.toolsReady || [];
        var left = (v.tools || []).some(function (t) { return ready.indexOf(t) === -1; });
        if (!left) return;
        make('supply', 'auto:supply:' + s.id + ':' + v.id, serviceLabel(v) + ' 부자재: ' + name,
          { type: 'service', id: v.id, siteId: s.id, label: name + ' ' + serviceLabel(v) });
      });
    });
    // 차 보충 — 상비품 중 '부족' 으로 표시해 둔 게 있으면 하루에 하나 (현장과 무관한 내 할 일)
    var 모자란 = stockLowNames(settings);
    if (모자란.length) {
      out.push({ id: 'auto:stock', auto: true, kind: 'stock', date: today, time: '', link: null, done: false,
        title: '차 보충: ' + 모자란.join('·'), stockLow: 모자란 });
    }
    // 대기 인원이 남은 날 — 현장 배정을 잊지 않게 (인원 모집과 같은 기준 일수)
    Object.keys(holds || {}).sort().forEach(function (iso) {
      if (!within(today, iso, r.staffDays)) return;
      var open = heldOpen(holds, sites, iso);
      if (!open.length) return;
      out.push({ id: 'auto:hold:' + iso, auto: true, kind: 'hold', holdDate: iso, date: today, time: '', link: null, done: false,
        title: '인원 배정: ' + dayLabel(iso) + ' 대기 ' + open.length + '명 (' + open.join('·') + ')' });
    });
    return out;
  }
  /* 📋 내일 업무일정표 (2026-11-03 사장님 — 오후 5시(11/5 당김) n8n 업무일정표 흐름이 이 함수로 만든다, 결재함).
     today = 오늘. 돌려줌 { date: 내일, today, done: [{ kind, title, res }], next: [{ id, kind, title, res, siteId, act }] }.
     act: 'film' = 필름 발주(진행해 → 담당자 골라 9시 문자), 'crew' = 인원 모집(9시 시작), '' = 확인만.
     설계 songil docs/superpowers/specs/2026-11-03-결재함-design.md */
  var REPORT_ASK_DAYS = 7, REPORT_PAY_DAYS = 14;
  // 업체에 물어볼 것 (n8n 빈칸고르기와 같은 기준): 비번·화장실·필름 빈칸 + 안 답한 업체 확인 질문 → 노트북 gaps.run_ask 가 번호를 매겨 보낸다
  function siteAskItems(s, settings) {
    // 📞 통화로 확인 — 그만 묻기 (2026-11-13 사장님: 통화로 다 받았는데 또 물었다). 결재함·노트북 모두 이 현장은 안 묻는다
    if (s && str(s.askStop)) return { missing: [], checks: [] };
    var missing = ASK_KEYS.filter(function (k) { return !fieldValue(s, k); });
    // 필름 번호를 맨 먼저 묻는다 (2026-12-01 사장님: 가장 중요한 질문) — 질문폼·질문 글 모두 이 순서
    if (!(Array.isArray(s.films) && s.films.some(function (x) { return x && str(x.code); }))) missing.unshift('films');
    missing = missing.filter(function (k) { return askOn(s, k); });   // 기본 안 물음 (11/13)
    var checks = normalizeChecks((settings || {}).checks).filter(function (c) {
      if (c.off || !str(c.id) || !str(c.text) || !askOn(s, c.id)) return false;
      return !checkAnswer(s, c.id);
    }).map(function (c) { return { id: c.id, text: c.text, ok: !!c.ok }; });
    return { missing: missing, checks: checks };
  }
  /* 📋 업체 질문폼에 띄울 것 (11/13) — 업체가 고르기만 하게. type: pw(숫자 칸 + 보기) · choice(보기, free 면 직접 쓰기) · text(직접 쓰기만).
     n8n 업체확인폼 이 이 함수(배포된 share.js)를 그대로 써서 폼을 만든다 */
  var ASK_FORM_URL = 'https://jayunsu22.github.io/sitenote/ask.html#';
  function askFormItems(s, settings) {
    var it = siteAskItems(s, settings), all = normalizeChecks((settings || {}).checks), out = [];
    it.missing.forEach(function (k) {
      if (k === 'films') { out.push({ id: k, label: '필름 번호 (위치별로 한 줄씩)', type: 'text', opts: [], free: true }); return; }
      var f = FIELD_MAP[k] || {}, opts = fieldOpts(settings, k);
      if (k === 'pwLobby' || k === 'pwUnit') out.push({ id: k, label: ASK_LABEL[k], type: 'pw', opts: opts.concat(opts.indexOf('당일 알려드림') === -1 ? ['당일 알려드림'] : []), free: true });
      else out.push({ id: k, label: ASK_LABEL[k] || f.label || k, type: opts.length ? 'choice' : 'text', opts: opts, free: f.type !== 'select' });
    });
    it.checks.forEach(function (c0) {
      var c = all.filter(function (x) { return x.id === c0.id; })[0] || c0;
      var opts = cleanOpts(c.opts);
      out.push({ id: c.id, label: checkText(c, s), type: opts.length ? 'choice' : 'text', opts: opts, free: opts.length ? c.free !== false : true });
    });
    return out;
  }
  // 그 현장 전용 질문폼 주소 — 앱이 처음 '묻기' 를 켤 때 만든 무작위 열쇠(site.askKey)
  function askLink(s) { return s && /^[a-z0-9]{12,40}$/.test(str(s.askKey)) ? ASK_FORM_URL + str(s.askKey) : ''; }
  /* ❓ 출입정보 질문 — 누구에게·카톡/문자 (2026-11-05 사장님: 보현나이스 질문을 누구에게 어떻게 물을지 정해야).
     거래처 담당자(client.contacts)·현장 발주처 담당자(site.owners) 마다 ask(질문 담당)·via('kakao'|'sms')·kakaoRoom.
     정하는 순서: 현장 발주처 담당자 중 질문 담당 → 거래처 담당자 중 질문 담당 → 거래처 담당자가 하나면 그 사람 → 첫 담당자.
     방법을 안 정했으면 카톡방 이름이 있으면 카톡, 없으면 문자. 결재함 [진행해] 에서 고른 것이 9시에 그대로 나간다 */
  var ASK_LABEL = { pwLobby: '공동현관 비번', pwUnit: '세대 비번', toilet: '화장실 위치', films: '필름 번호 (위치별)',
    barrier: '입구차단기 (경비호출 / 비번)', gate: '방문객 차량 출입구', carReg: '출입 시 차량등록', parking: '주차할 곳', cargoEv: '화물 엘리베이터' };
  var ASK_GREETING = '안녕하세요. 실장님~';
  // 업체에 보낼 번호 질문 — 노트북 gaps.question 과 같은 글 (답을 번호로 맞춰 읽는다)
  function askQuestion(s, settings) {
    var it = siteAskItems(s, settings);
    var qs = it.missing.map(function (k) { return ASK_LABEL[k]; }).filter(Boolean)
      .concat(it.checks.map(function (c) { return checkText(c, s); }));
    if (!qs.length) return '';
    // 📋 질문폼 링크 (11/13) — 업체는 눌러서 고르기만. 열쇠가 없는 옛 현장은 예전처럼 번호 질문
    var link = askLink(s);
    if (link) return [ASK_GREETING, titleLine(s) + ' (' + shortDate(s.date) + ' 시공) 몇 가지만 확인 부탁드려요 😊',
      '아래 눌러서 고르기만 하시면 돼요 (1분)', link].join('\n');
    return [ASK_GREETING, titleLine(s) + ' (' + shortDate(s.date) + ' 시공) 확인 부탁드려요.']
      .concat(qs.map(function (q, i) { return (i + 1) + '. ' + q; })).join('\n');
  }
  /* 카톡방이 있으면 카톡, 없으면 문자 (2026-11-11 사장님: 오니브디자인은 카톡방이 있는데 문자로 물었다 — 방이 노트북 설정에만 있어서 몰랐다).
     거래처의 방 = 담당자 아래 적은 방 · 카톡 정리로 연결된 방(kakaoRooms) · 노트북이 알려 준 방(laptopRooms, 앱이 거래처에 적어 둔다). 뺀 방(kakaoRoomsOff)은 빼고 */
  function clientKakaoRooms(client) {
    var c = client || {}, off = c.kakaoRoomsOff || [], out = [];
    (c.contacts || []).map(function (x) { return str(x && x.kakaoRoom); }).concat(c.kakaoRooms || [], c.laptopRooms || []).forEach(function (n) {
      n = str(n); if (n && off.indexOf(n) === -1 && out.indexOf(n) === -1) out.push(n);
    });
    return out;
  }
  function askVia(r, client, from) {
    if (str(r && r.kakaoRoom)) return 'kakao';
    if (from !== 'site' && clientKakaoRooms(client).length) return 'kakao';
    return r && r.via === 'kakao' ? 'kakao' : 'sms';
  }
  function askPerson(r, from, client) {
    var room = str(r.kakaoRoom) || (from !== 'site' ? (clientKakaoRooms(client)[0] || '') : '');
    return { name: str(r.name) || str(r.role) || '담당자', phone: phoneDigits(r.phone), kakaoRoom: room, via: askVia(r, client, from), from: from, client: str(client && client.name) };
  }
  // 정해 둔 질문 담당 (없으면 null)
  function askTarget(s, client) {
    var owners = ownerRows(s && s.owners), cs = ((client && client.contacts) || []).filter(function (c) { return c && (str(c.name) || str(c.phone) || str(c.kakaoRoom)); });
    var o = owners.filter(function (r) { return r.ask; })[0];
    if (o) return askPerson(o, 'site', client);
    var c = cs.filter(function (r) { return r.ask; })[0] || (cs.length === 1 ? cs[0] : null) || cs[0];
    return c ? askPerson(c, 'client', client) : null;
  }
  // 결재함 [진행해] 때 고를 목록 — 정해 둔 사람·방법이 맨 위 (추천). 카톡은 방 이름(없으면 노트북이 거래처 이름으로 찾음), 문자는 번호가 있어야
  function askChoices(s, client) {
    var out = [], seen = {}, pick = askTarget(s, client);
    var add = function (p, only) {
      (only ? [only] : ['kakao', 'sms']).forEach(function (via) {
        if (via === 'sms' && p.phone.length < 9) return;
        if (via === 'kakao' && p.from === 'site' && !p.kakaoRoom) return;   // 발주처 담당자 카톡은 방 이름이 있어야
        var v = Object.assign({}, p, { via: via });
        var k = v.name + '|' + via;
        if (seen[k]) return;
        seen[k] = true;
        out.push({ label: v.name + ' · ' + (via === 'kakao' ? '💬 카톡 (' + (v.kakaoRoom || (v.client ? v.client + ' 방' : '거래처 방')) + ')' : '📨 문자 ' + v.phone), value: v });
      });
    };
    if (pick) add(pick, pick.via);   // 정해 둔 사람·방법 먼저
    ownerRows(s && s.owners).forEach(function (r) { add(askPerson(r, 'site', client)); });
    ((client && client.contacts) || []).forEach(function (r) { if (r && (str(r.name) || str(r.phone) || str(r.kakaoRoom))) add(askPerson(r, 'client', client)); });
    if (pick && out.length && out[0].value.name === pick.name && out[0].value.via === pick.via) out[0].label += ' (정해 둔 것)';
    return out;
  }
  function askWho(p) { return p ? p.name + ' · ' + (p.via === 'kakao' ? '💬 카톡' : '📨 문자') : ''; }
  // 입금 기록이 하나라도 있나 (정산 내역)
  function sitePaidAny(s) {
    return Object.keys(s.settleLog || {}).some(function (k) { return str((s.settleLog[k] || {}).입금일); }) ||
      splitSettleManual(s.settleManual).some(function (m) { return m.종류 === '입금'; });
  }
  /* 👤 개인고객 (2026-11-04 사장님: 블로그·소개로 오는 1회성 고객) — 고객마다 거래처를 만들지 않고 '개인고객' 탭 하나에 현장으로 넣는다.
     고객 이름·연락처는 발주처 담당자 첫 줄(owners[0]), 경로는 site.source('블로그'|'소개'|'기타')·sourceBy. 설계 songil docs/superpowers/specs/2026-11-05-개인고객-design.md */
  var PRIVATE_NAME = '개인고객', PRIVATE_SOURCES = ['블로그', '소개', '기타'];
  function isPrivateClient(c) { return !!c && str(c.name).replace(/\s+/g, '') === PRIVATE_NAME; }
  function privateCustomer(s) { return ownerRows(s && s.owners)[0] || { name: '', phone: '' }; }
  // 끝남 = 시공이 지났고 잔금까지 받음. 잔금을 안 받았으면 계속 진행 목록에 둔다
  function privateDone(s, today) {
    if (handoverOf(s)) return true;   // 넘긴 현장은 받을 잔금이 없다
    var ds = daysOf(s).map(function (d) { return str(d.date); }).filter(isIsoDate).sort();
    var end = ds[ds.length - 1] || (isIsoDate(str(s.date)) ? str(s.date) : '');
    return !!end && end < today && (!!str(s.payDone) || sitePaidAny(s));
  }
  // 이름·전화번호·아파트로 찾기 — 낱말이 모두 들어 있으면
  function privateMatch(s, query) {
    var squash = function (v) { return str(v).replace(/\s+/g, '').toLowerCase(); };
    var owners = ownerRows(s.owners);
    var hay = squash(titleLine(s) + ' ' + owners.map(function (r) { return r.name; }).join(' '));
    var nums = owners.map(function (r) { return phoneDigits(r.phone); }).join(' ');
    return str(query).split(/\s+/).filter(Boolean).every(function (w) {
      var d = phoneDigits(w).replace(/\+/g, '');
      return hay.indexOf(squash(w)) !== -1 || (d.length >= 3 && nums.indexOf(d) !== -1);
    });
  }
  // 이 번호로 전에 한 현장 (최근 것부터) — '전에 시공한 고객이에요'
  function sitesByPhone(sites, phone, exceptId) {
    var d = phoneDigits(phone);
    if (d.length < 9) return [];
    return (sites || []).filter(function (s) {
      return s.id !== exceptId && ownerRows(s.owners).some(function (r) { return phoneDigits(r.phone) === d; });
    }).sort(function (a, b) { return str(a.date) < str(b.date) ? 1 : -1; });
  }
  /* 🚚 업체가 필름을 현장에 가져다줌 (2026-11-05 사장님) — 주문할 필름이 아니다. 켜면 '필름 주문' 단계로 올려 주문 알림·결재함·빨간 깜빡임이 모두 멈춘다.
     끄면 그 단계만 되돌린다. 필름 번호는 그대로 묻는다 (현장에서 맞는지 봐야 해서) */
  function filmVendorPatch(site, on) {
    var k = filmStageOf(site);
    return on ? { filmVendor: true, filmStage: Math.max(k, 2) } : { filmVendor: false, filmStage: k === 2 ? 1 : k };
  }
  /* 📨 작업자 안내 문자 (앱 비서·낮 12시 자동이 같은 글을 쓴다). 출입정보만 — 필름 번호·현장사진·🚚 줄은 안 보낸다 (사장님 11/8) */
  // 'date' (사장님 11/16): 시공날짜 줄·날짜별 일하는 사람 줄은 작업자 안내 문자에 안 넣는다 — 사람마다 일하는 날이 다르고, 누가 언제 오는지는 안 알린다
  var WORKER_SHARE_SKIP = ['name', 'owners', 'calRegion', 'quoteUrl', 'memo', 'films', 'photoUrl', 'date'], OWNER_NAMES = ['김정헌'];
  function workerInfoText(s) {
    var keys = FIELDS.map(function (f) { return f.key; }).filter(function (k) { return WORKER_SHARE_SKIP.indexOf(k) === -1; });
    var text = buildShare(s, keys.concat([WORKER_KEY]));
    var addr = navAddress(s), cut = text.indexOf('\n');
    if (addr) text = cut === -1 ? text + '\n📍 주소: ' + addr : text.slice(0, cut) + '\n📍 주소: ' + addr + text.slice(cut);
    return text;
  }
  /* ☀️🌇 반나절 (12/8 사장님: 오전에 현관문 한 곳, 오후에 다른 곳) — 날짜마다 종일/오전/오후.
     site.half = { 'YYYY-MM-DD': '오전' | '오후' } (없으면 종일). 픽업과 같이 일차 줄 밖에 둔다.
     오전 하나 + 오후 하나인 날은 겹침이 아니다 (달력 빨강·같은 사람 두 현장 경고 둘 다) */
  var HALVES = ['오전', '오후'];
  var HALF_START = { 오전: '오전 8시 시작합니다', 오후: '오후 1시 시작합니다' };
  function halfOf(site, iso) { var v = ((site && site.half) || {})[str(iso)]; return HALVES.indexOf(v) !== -1 ? v : ''; }
  function halfRank(site, iso) { var h = halfOf(site, iso); return h === '오전' ? 0 : h === '오후' ? 2 : 1; }
  function halfPatch(site, iso, v) {
    var all = Object.assign({}, (site && site.half) || {});
    if (HALVES.indexOf(v) !== -1) all[str(iso)] = v; else delete all[str(iso)];
    var patch = { half: all };
    // 시작시간이 기본값이면 반나절에 맞춰 바꿔 준다 (직접 적은 시간은 그대로)
    var st = str(site && site.startTime), auto = !st || st === DEFAULT_START_TIME || st === HALF_START.오전 || st === HALF_START.오후;
    if (auto) patch.startTime = v === '오후' ? HALF_START.오후 : DEFAULT_START_TIME;
    return patch;
  }
  // 날짜를 옮기면(시작날짜 바꿈) 일차 순서대로 반나절도 따라간다
  function shiftHalf(site, newDays) {
    var old = daysOf(site), h = (site && site.half) || {}, out = {};
    (newDays || []).forEach(function (d, i) { var o = old[i] && str(old[i].date); if (o && HALVES.indexOf(h[o]) !== -1 && isIsoDate(str(d.date))) out[str(d.date)] = h[o]; });
    return out;
  }
  // 그날 일 나눔 { iso: { am, pm, full } } — AS·추가작업은 종일로 센다
  function dateHalves(sites) {
    var out = {};
    var add = function (iso, k) { var o = out[iso] = out[iso] || { am: 0, pm: 0, full: 0 }; o[k]++; };
    (sites || []).forEach(function (s) {
      daysOf(s).forEach(function (d) { var iso = str(d.date); if (!isIsoDate(iso)) return; var h = halfOf(s, iso); add(iso, h === '오전' ? 'am' : h === '오후' ? 'pm' : 'full'); });
      servicesOf(s).forEach(function (v) { if (isIsoDate(str(v.date))) add(v.date, 'full'); });
    });
    return out;
  }
  // 오전 하나·오후 하나로 딱 나뉜 날 (= 겹침 아님)
  function splitDay(h) { return !!h && !h.full && h.am <= 1 && h.pm <= 1 && h.am + h.pm >= 2; }

  /* 🚗 픽업 (사장님 11/8): 사장님 차로 같이 가는 사람 — 날짜마다 따로. 안내 문자 대신 사장님께 '전화하세요' 알림.
     site.pickup = { 'YYYY-MM-DD': [이름…] } (일차 줄은 저장할 때 date·staff 만 남겨서 현장에 둔다) */
  function pickupOf(site, iso) {
    var p = ((site && site.pickup) || {})[str(iso)];
    return Array.isArray(p) ? p.map(str).filter(Boolean) : [];
  }
  function pickupPatch(site, iso, name, on) {
    var all = Object.assign({}, (site && site.pickup) || {}), cur = pickupOf(site, iso).filter(function (n) { return n !== str(name); });
    if (on) cur.push(str(name));
    if (cur.length) all[str(iso)] = cur; else delete all[str(iso)];
    return { pickup: all };
  }
  // 내일 일하는 작업자마다 한 통 (사장님 11/5: 전날 낮 12시). 오늘도 같은 현장에 있던 사람은 이미 안다 → 안 보냄. 사장님 본인도 뺀다
  function workerNotices(sites, settings, today) {
    var tomorrow = addDays(today, 1), people = (settings && settings.people) || {}, out = [];
    (sites || []).forEach(function (s) {
      if (!s || !s.id || s.hide) return;
      var days = daysOf(s), day = days.filter(function (d) { return str(d.date) === tomorrow; })[0];
      if (!day) return;
      var prev = days.filter(function (d) { return str(d.date) === today; })[0];
      var before = ((prev && prev.staff) || []).map(str);
      var missing = [['pwLobby', '공동현관 비번'], ['pwUnit', '세대 비번'], ['toilet', '화장실']].filter(function (k) { return !str(s[k[0]]); }).map(function (k) { return k[1]; });
      var pick = pickupOf(s, tomorrow);
      (day.staff || []).map(str).filter(Boolean).forEach(function (name) {
        if (before.indexOf(name) !== -1 || OWNER_NAMES.indexOf(name) !== -1) return;
        if (pick.indexOf(name) !== -1) {   // 🚗 픽업 — 문자 없이 사장님께만
          out.push({ siteId: s.id, date: tomorrow, name: name, phone: phoneDigits((people[name] || {}).phone || ''), title: titleLine(s), missing: [], pickup: true, text: '' });
          return;
        }
        var hf = halfOf(s, tomorrow);
        out.push({ siteId: s.id, date: tomorrow, name: name, phone: phoneDigits((people[name] || {}).phone || ''), title: titleLine(s), missing: missing, half: hf,
          text: '안녕하세요 섬세한손길입니다 🙂\n내일 ' + (hf === '오전' ? '☀️ 오전 ' : hf === '오후' ? '🌇 오후 ' : '') + '작업 안내드립니다.' + '\n\n' + workerInfoText(s) });
      });
    });
    // 같은 사람이 오전·오후 두 곳이면 오전 안내가 먼저 가게
    var rk = function (h) { return h === '오전' ? 0 : h === '오후' ? 2 : 1; };
    return out.map(function (w, i) { return { w: w, i: i }; }).sort(function (a, b) { return rk(a.w.half) - rk(b.w.half) || a.i - b.i; }).map(function (x) { return x.w; });
  }
  // 👤 개인고객 시공 후 안부·후기 문자 (사장님 11/5). 링크는 설정 › 후기 링크, 없으면 빼고 보낸다
  function reviewSms(site, settings) {
    var who = str(privateCustomer(site).name), link = str((settings || {}).reviewLink);
    return '안녕하세요' + (who ? ' ' + who + '님' : '') + ', 섬세한손길입니다 🙂\n시공 잘 마무리됐는지요? 쓰시다 불편한 곳 있으면 편하게 말씀 주세요.\n' +
      '괜찮으셨다면 후기 한 줄 부탁드려요 🙏' + (link ? '\n' + link : '');
  }
  /* 👋 안부 인사 (2026-11-05 사장님) — 마지막 현장일이 2주 넘게 지났고 앞으로 잡힌 현장이 없는 업체. 보낸 곳은 4주 동안 빠진다.
     카톡·전화를 주고받았는지는 알 수 없어서 목록은 후보일 뿐이고, 사장님이 체크한 곳에만 나간다 */
  var HELLO_AFTER_DAYS = 14, HELLO_AGAIN_DAYS = 28;
  var HELLO_TEXT = '안녕하세요 {이름}님 😊 섬세한손길 김정헌입니다.\n요즘 잘 지내시죠? 날이 많이 쌀쌀해졌어요.\n필름 시공 필요한 현장 있으시면 편하게 연락 주세요!';
  function helloList(sites, clients, today) {
    var out = [];
    (clients || []).forEach(function (c) {
      if (!c || !c.id || isPrivateClient(c) || c.helloOff) return;
      if (isIsoDate(str(c.helloAt)) && dayDiff(str(c.helloAt), today) < HELLO_AGAIN_DAYS) return;
      var last = '', lastSite = null, ahead = false;
      (sites || []).forEach(function (s) {
        if (!s || s.hide || s.clientId !== c.id) return;
        daysOf(s).map(function (d) { return str(d.date); }).filter(isIsoDate).forEach(function (d) {
          if (d >= today) ahead = true;
          if (d > last) { last = d; lastSite = s; }
        });
      });
      if (!last || ahead || dayDiff(last, today) < HELLO_AFTER_DAYS) return;
      var who = ((c.contacts || []).filter(function (x) { return x && (str(x.name) || str(x.phone)); }))[0] || {};
      out.push({ clientId: c.id, name: str(c.name), who: str(who.name), phone: phoneDigits(who.phone || ''), last: last, days: dayDiff(last, today), site: titleLine(lastSite), helloAt: str(c.helloAt) });
    });
    return out.sort(function (a, b) { return a.days - b.days; });
  }
  function helloText(text, row) { return String(text || '').split('{이름}').join(row.who || row.name); }
  /* 🚗 내 동선 (12/8 사장님: 현장·대리점·견적 다니는 일정과 챙겨갈 자재) — 할 일에 trip 을 붙인 것.
     trip = { kind: 현장|견적|대리점|기타, place, items: [{ t, ok }] } — 날짜·시간·현장 연결은 할 일 칸 그대로 */
  var TRIP_KINDS = ['현장', '견적', '대리점', '기타'];
  var TRIP_AUTO = { 현장: [], 견적: ['샘플북', '레이저 줄자', '견적서 양식'], 대리점: ['주문할 필름 목록', '반품할 것'], 기타: [] };
  function normalizeTrip(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var seen = {};
    var items = (Array.isArray(raw.items) ? raw.items : []).map(function (x) {
      return typeof x === 'string' ? { t: x.trim(), ok: false } : { t: String((x && x.t) || '').trim(), ok: !!(x && x.ok) };
    }).filter(function (x) { if (!x.t || seen[x.t]) return false; seen[x.t] = 1; return true; }).slice(0, 40);
    return { kind: TRIP_KINDS.indexOf(raw.kind) !== -1 ? raw.kind : '기타', place: String(raw.place || '').trim(), items: items,
      addr: String(raw.addr || '').trim(), vendorId: String(raw.vendorId || '').trim() };   // 길안내 주소 · 고른 대리점 (12/9)
  }
  // settings.trip = { defaults: { 종류: [자주 넣는 것] }, always: [매번 챙기는 것], loaded: { 날짜: [실은 매번 것] } }
  function normalizeTripSettings(raw, today) {
    var r = raw && typeof raw === 'object' ? raw : {};
    var list = function (a, def) { return Array.isArray(a) ? a.map(function (x) { return String(x || '').trim(); }).filter(Boolean).slice(0, 30) : def.slice(); };
    var defaults = {};
    TRIP_KINDS.forEach(function (k) { defaults[k] = list(r.defaults && r.defaults[k], TRIP_AUTO[k]); });
    var loaded = {};
    Object.keys(r.loaded || {}).forEach(function (iso) { if (isIsoDate(iso) && (!today || iso >= addDays(today, -3)) && Array.isArray(r.loaded[iso])) loaded[iso] = list(r.loaded[iso], []); });
    return { defaults: defaults, always: list(r.always, ['공구가방', '사다리']), loaded: loaded };
  }
  // 카톡·보고서 한 줄 — '🚗 15:30 견적 부천 중동 · 챙길 것 샘플북, 레이저 줄자'
  function tripLine(t) {
    var tr = t && t.trip; if (!tr) return t ? t.title : '';
    var left = tr.items.filter(function (x) { return !x.ok; }).map(function (x) { return x.t; });
    return '🚗 ' + (t.time ? t.time + ' ' : '') + tr.kind + ' ' + (tr.place || t.title) + (left.length ? ' · 챙길 것 ' + left.join(', ') : '');
  }

  function dailyReport(sites, settings, tasks, today) {
    settings = settings || {};
    var tomorrow = addDays(today, 1), done = [], next = [];
    var dayOf = function (ms) { return new Date(ms + 9 * 3600e3).toISOString().slice(0, 10); };   // 한국 날짜
    var won = function (n) { return Math.round(n / 10000) + '만원'; };
    (sites || []).forEach(function (s) {
      if (!s || !s.id) return;
      var name = titleLine(s);
      // 오늘 결과 — 보낸 필름 주문, 받은 입금
      (s.filmOrders || []).forEach(function (o) {
        if (o && str(o.at) === today) done.push({ kind: 'film', title: name + ' 필름 발주 완료', res: str(o.to) + (o.items ? ' — ' + str(o.items) : '') });
      });
      var paid = 0;
      Object.keys(s.settleLog || {}).forEach(function (k) {
        var L = s.settleLog[k] || {};
        if (str(L.입금일) === today) paid += Number(L.입금액) || Number(L.금액) || 0;
      });
      splitSettleManual(s.settleManual).forEach(function (m) { if (m.종류 === '입금' && str(m.날짜) === today) paid += Number(m.금액) || 0; });
      if (paid) done.push({ kind: 'pay', title: name + ' 입금 받음', res: won(paid) });
      // 내일 — AS 방문
      servicesOf(s).forEach(function (v) {
        if (v.done || str(v.date) !== tomorrow) return;
        next.push({ id: 'as:' + s.id + ':' + v.id, kind: 'as', title: name + ' ' + serviceLabel(v) + ' 방문', res: str(v.memo || v.request || '').slice(0, 60), siteId: s.id, act: '' });
      });
      // 내일 — 출입정보 질문 (시공 7일 전부터 전날까지, 공동현관·세대 비번·화장실·필름 빈칸)
      // 2026-12-01 사장님: 7일 전 '그날' 에만 카드를 만들어서, 그 뒤에 ❓ 묻기를 켠 금곡동 현장은 영영 안 물었다.
      // 시공 전날까지 날마다 올린다 — 이미 물은 현장은 업무일정표(run.js)가 '업체 답 없음 — 직접 물어보세요' 로 바꾸고 다시 안 묻는다
      var first = str(s.date);
      if (isIsoDate(first) && dayDiff(tomorrow, first) >= 1 && dayDiff(tomorrow, first) <= REPORT_ASK_DAYS) {
        // 빈칸(비번·화장실·필름) + 안 받은 업체 확인 질문 (11/5) — 둘 다 없으면 카드 없음. 누구에게·어떻게는 앱이 카드에 붙인다
        var ai = siteAskItems(s, settings), SHORT = { pwLobby: '공동현관', pwUnit: '세대 비번', toilet: '화장실', films: '필름 번호' };
        if (ai.missing.length || ai.checks.length) {
          next.push({ id: 'ask:' + s.id, kind: 'ask', title: name + ' 출입정보 질문', siteId: s.id, act: 'ask',
            res: ai.missing.map(function (k) { return SHORT[k]; }).concat(ai.checks.length ? ['확인 질문 ' + ai.checks.length + '개'] : []).join('·') });
        }
      }
      // 내일 — 잔금 받기 (시공 끝난 지 14일 안, 입금 기록이 하나도 없음, 결재함 [완료표시] 안 함 = payDone)
      var ds = daysOf(s).map(function (d) { return str(d.date); }).filter(isIsoDate).sort();
      var end = ds[ds.length - 1];
      if (end && !str(s.payDone) && dayDiff(end, tomorrow) >= 1 && dayDiff(end, tomorrow) <= REPORT_PAY_DAYS) {
        // 2026-11-30 사장님: 잔금은 예민해서 직접 받는다 → 업무보고·결재함에 '잔금 받기' 를 올리지 않는다
        // if (!sitePaidAny(s)) next.push({ id: 'pay:' + s.id, kind: 'pay', ... });
      }
      // 내일 — 👤 개인고객 안부·후기 문자 (시공 끝나고 이틀 뒤 아침, 결재해야 나감, 11/5)
      var cust = ownerRows(s.owners)[0];
      if (end && dayDiff(end, tomorrow) === 2 && cust && phoneDigits(cust.phone).length >= 9 && (str(s.source) || str(cust.role) === '고객')) {
        next.push({ id: 'review:' + s.id, kind: 'review', title: name + ' 고객 후기 문자', res: str(cust.name) || '고객', siteId: s.id, act: 'review' });
      }
    });
    // 내일 — 앱 자동 할 일과 같은 기준 (필름 발주·인원 모집·실리콘·자재·차 보충·대기 인원 배정)
    autoTasks(sites, tomorrow, settings.taskRules, settings.holds, settings).forEach(function (t) {
      var siteId = t.link && t.link.siteId || '';
      var site = siteId && (sites || []).filter(function (s) { return s && s.id === siteId; })[0];
      var it = { id: t.id.replace(/^auto:/, ''), kind: t.kind, title: t.title, res: '', siteId: siteId, act: '' };
      if (t.kind === 'film') { it.act = 'film'; it.res = site ? filmOrderText(site).split('\n').join(' · ') : ''; }
      if (t.kind === 'staff') { it.kind = 'crew'; it.act = 'crew'; }
      next.push(it);
    });
    // 할 일 — 오늘 끝낸 것(결과), 내일 날짜로 적어 둔 것(예정)
    (tasks || []).forEach(function (t) {
      if (!t || !t.title) return;
      if (t.done && t.doneAt && dayOf(t.doneAt) === today) done.push({ kind: 'task', title: t.title, res: str(t.result) });
      // 업체가 부탁한 일 (11/5)은 끝낼 때까지 날마다 올린다
      if (!t.done && (str(t.date) === tomorrow || (t.fromVendor && str(t.date) && str(t.date) < tomorrow))) next.push({ id: 'task:' + t.id, kind: 'task', title: t.trip ? tripLine(t) : t.title, res: str(t.time), siteId: t.link && t.link.siteId || '', act: '' });
    });
    // 월요일 보고서 — 👋 안부 인사 카드 (몇 곳인지는 앱이 열 때 센다)
    if (new Date(today + 'T00:00:00Z').getUTCDay() === 1) next.push({ id: 'hello:' + today, kind: 'hello', title: '연락 뜸한 업체 안부 인사', res: '', siteId: '', act: '' });
    return { date: tomorrow, today: today, done: done, next: next };
  }
  /* 결재함 카드가 앱 기록으로 이미 끝났는가 (2026-11-05 사장님: 현장 화면·카톡으로 끝낸 일이 카드에 남아 있었다).
     보고서는 전날 만든 그대로라, 카드를 그릴 때 지금 앱 내용과 맞춰 본다. 고객 후기·안부 인사는 사람이 정할 일이라 뺀다 */
  function reportItemDone(x, repDate, sites, settings, tasks) {
    if (!x) return false;
    var cfg = settings || {};
    var site = x.siteId ? (sites || []).filter(function (s) { return s && s.id === x.siteId; })[0] : null;
    if (x.kind === 'ask') return !site || ['pwLobby', 'pwUnit', 'toilet'].every(function (k) { return str(site[k]); });
    if (x.kind === 'pay') return !site || !!str(site.payDone) || sitePaidAny(site);
    if (x.kind === 'as') {
      if (!site) return true;
      var sid = String(x.id || '').split(':')[2];
      var v = servicesOf(site).filter(function (o) { return o.id === sid; })[0];
      return !v || !!v.done;
    }
    if (x.kind === 'task') {
      var tid = String(x.id || '').replace(/^task:/, '');
      var t = (tasks || []).filter(function (o) { return o && o.id === tid; })[0];
      return !!(t && t.done);
    }
    if (['film', 'crew', 'selfhire', 'silicone', 'supply', 'stock', 'hold'].indexOf(x.kind) === -1) return false;
    return !autoTasks(sites, repDate, cfg.taskRules, cfg.holds, cfg).some(function (o) { return o.id === 'auto:' + x.id; });
  }
  // 카톡 김정헌방에 올리는 글 (C안) — 링크를 누르면 앱 결재함
  function dailyReportKakao(rep, url) {
    var lines = ['📋 ' + dayLabel(rep.date) + ' 업무일정표'];
    lines.push('✅ 오늘 결과 ' + rep.done.length + '건');
    rep.done.slice(0, 8).forEach(function (d) { lines.push(' · ' + d.title); });
    lines.push('📅 내일 예정 ' + rep.next.length + '건' + (rep.next.length ? ' — 결재해 주세요' : ''));
    rep.next.slice(0, 10).forEach(function (n) { lines.push(' · ' + n.title + (n.link ? '\n   🔗 ' + n.link : '')); });   // 🙋 직접 물어보기는 링크도 (11/13)
    if (rep.next.length > 10) lines.push(' · … 외 ' + (rep.next.length - 10) + '건');
    lines.push('👉 결재하기: ' + url);
    return lines.join('\n');
  }
  // 밴드에 올리는 인원 모집 문구. 현장명·주소는 넣지 않는다(공개 게시판) — 동네 이름만
  function buildRecruitText(site) {
    var st = staffStatus(site);
    var days = daysOf(site).map(function (d) { return str(d.date); }).filter(isIsoDate).map(dayLabel);
    var lines = ['🙋 필름시공 같이 일하실 분 구합니다'];
    if (days.length) lines.push('📅 ' + days.join(', '));
    var rg = regionOf(site);
    if (rg) lines.push('📍 ' + rg);
    if (st.short) lines.push('👥 ' + st.short + '명');
    lines.push('가능하신 분 댓글이나 연락 주세요');
    return lines.join('\n');
  }
  /* ---------- 대기 인원 (2026-10-14) ----------
     사람을 먼저 그날로 잡아 두고 현장은 나중에 정한다. holds = { 'YYYY-MM-DD': [이름…] }.
     대기 = 잡아 둔 사람 − 그날 현장·AS 에 이미 들어간 사람. 현장에 넣으면 저절로 대기에서 빠진다 */
  var HOLD_KEEP_DAYS = 30;
  function normalizeHolds(raw, today) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    var oldest = isIsoDate(today) ? addDays(today, -HOLD_KEEP_DAYS) : '';
    Object.keys(raw).forEach(function (iso) {
      if (!isIsoDate(iso) || (oldest && iso < oldest)) return;
      var seen = {}, names = [];
      (Array.isArray(raw[iso]) ? raw[iso] : []).forEach(function (n) {
        var v = str(n), k = normName(v);
        if (v && !seen[k]) { seen[k] = 1; names.push(v); }
      });
      if (names.length) out[iso] = names;
    });
    return out;
  }
  function heldOpen(holds, sites, iso) {
    var list = (holds && holds[iso]) || [];
    if (!list.length) return [];
    var busy = {};
    (sites || []).forEach(function (s) {
      daysOf(s).forEach(function (d) { if (str(d.date) === iso) staffOf(d).forEach(function (n) { busy[normName(n)] = 1; }); });
      servicesOf(s).forEach(function (v) { if (str(v.date) === iso) staffOf(v).forEach(function (n) { busy[normName(n)] = 1; }); });
    });
    return list.filter(function (n) { return !busy[normName(n)]; });
  }

  /* ---------- 인원 모집 (2026-11-01 사장님) ----------
     날짜마다 인건비 예산·필요 인원 → 고정 팀원 일당을 빼고 남은 예산 안에서 모집 순서대로 문자.
     site.dayPlan = { 'YYYY-MM-DD': { budget(만원), need(명) } }, site.recruitOrder = [이름…] (비면 설정 팀원 순서).
     설계 songil docs/superpowers/specs/2026-11-01-인원모집-design.md */
  function dayPlanOf(site, iso) {
    var p = ((site && site.dayPlan) || {})[str(iso)] || {};
    var x = parseInt(p.need, 10);
    return { need: x > 0 ? x : 0, selfHire: !!p.selfHire };
  }
  // 💰 인건비 예산 (11/6): 현장에 하나, 만원. 참고용이라 문자를 막지 않는다. 0 = 미정
  var LABOR_BUDGETS = [];
  for (var lb = 20; lb <= 300; lb += 10) LABOR_BUDGETS.push(lb);
  function laborBudgetOf(site) {
    var x = parseInt(site && site.laborBudget, 10);
    return x > 0 ? x : 0;
  }
  /* 💰 견적 → 페이 예산 (2026-11-13 사장님: 견적을 넣으면 인건비가 자동으로 — 인건비 150만이면 100만은 페이, 50만은 이득).
     quoteLaborOf(견적서) = 품목 인건비(인건비표시금액) 합 × (총액/소계) — 업체조정가·절삭으로 깎은 만큼 인건비도 같은 비율로 줄인다.
     인건비를 모르는 줄(예전 직접 입력·연결만 한 견적)은 빼고 그 수를 unknown 으로. 원 단위 */
  function quoteLaborOf(q) {
    var lines = (q && q.라인들) || [], labor = 0, unknown = 0;
    lines.forEach(function (l) {
      if (!l) return;
      var w = l.인건비표시금액 != null ? Number(l.인건비표시금액) : l.인건비금액 != null ? Number(l.인건비금액) : NaN;
      if (isFinite(w)) labor += w; else if (Number(l.표시금액 || l.라인금액) > 0) unknown++;
    });
    // 업체 할인·절삭·조정 (11/13 사장님): 인건비·일감 기준은 그대로 두고 이득에서만 뺀다 — 할인한 만큼 사람들을 더 일하게 하지 않는다.
    // adj = 총액 − 소계 (할인이면 음수). factor 는 1 (예전 호출과 맞추려고 남겨 둔다)
    var sub = Number(q && q.소계) || 0, tot = Number(q && q.총액) || 0;
    var adj = sub > 0 && tot > 0 && tot < sub * 3 ? tot - sub : 0;
    // 견적 금액 (할인 전) — 자재비 = 견적 − 인건비 (11/14 사장님: '견적 224만 − 자재 51.5만 = 인건비')
    var sum = sub > 0 ? sub : lines.reduce(function (a, l) { return a + (l && Number(l.표시금액 || l.라인금액) > 0 ? Number(l.표시금액 || l.라인금액) : 0); }, 0) || tot;
    return { labor: Math.round(labor), unknown: unknown, factor: 1, adj: Math.round(adj), sum: Math.round(sum) };
  }
  // 이득 비율 (%) — 페이 대비. 50 이면 페이 × 1.5 = 인건비. 현장마다 바꾼다 (기본 50)
  var PROFIT_RATE = 50;
  function profitRateOf(site, settings) {
    var x = site && site.profitRate != null && site.profitRate !== '' ? Number(site.profitRate) : Number(settings && settings.profitRate);
    return isFinite(x) && x >= 0 && x <= 200 ? x : PROFIT_RATE;
  }
  // { labor 만, rate %, budget 만 (페이 예산), profit 만, paid 만 (배정 페이 합), left 만 } — 연결한 견적서 인건비가 없으면 null
  function laborPlan(site, settings) {
    var ql = site && site.quoteLabor;
    if (!ql || !(Number(ql.labor) > 0) || (site.quoteCode && ql.code && ql.code !== site.quoteCode)) return null;
    var rate = profitRateOf(site, settings), labor = Number(ql.labor) / 10000;
    var budget = Math.round(labor / (1 + rate / 100) * 10) / 10;
    var paid = laborPaySum(site, settings && settings.people);
    var adj = Math.round((Number(ql.adj) || 0) / 1000) / 10;   // 업체 할인(음수)·조정 — 이득에서만
    var r1 = function (v) { return Math.round(v * 10) / 10; };
    // 🙋 내 근로소득 (11/14 사장님 2번): 사장님이 일한 날 × 가상 일당. 실제 이득 = 인건비 − 기사 페이(실제 배정) − 근로소득 + 할인, 총이익 = 실제 이득 + 근로소득
    var people = (settings && settings.people) || {}, ownDays = 0, own = 0, ownPay = 0;
    daysOf(site).forEach(function (d) { staffOf(d).forEach(function (n) { if (isOwnerName(n)) { ownDays++; ownPay = ownerVirtualPay(people, n); own += ownPay; } }); });
    var quote = r1((Number(ql.sum) || 0) / 10000);
    return { labor: r1(labor), rate: rate, budget: budget, profit: r1(labor - budget + adj),
      paid: paid, left: r1(budget - paid), unknown: Number(ql.unknown) || 0, code: ql.code || '', adj: adj,
      quote: quote, material: quote > labor ? r1(quote - labor) : 0, own: own, ownDays: ownDays, ownPay: ownPay,
      net: r1(labor - paid - own + adj), total: r1(labor - paid + adj) };
  }
  /* 🧑‍🔧 기사별 일감 (2026-11-13 사장님 A·B안): 기사 한 사람이 이 현장에서 맡은 일의 값 vs 페이 × (1 + 이득 비율).
     itemValues = { 현장업무 품목: 인건비(원) } (QuoteLink.품목값), tasks = 현장업무 [{ fields: { 시공품목, 밑작업기사, 시공기사 } }],
     onceItems = 한 번에 하는 품목(현장정리 — 담당은 시공기사 한 명, 값을 다 그 사람에게).
     페이는 이 현장에 나오는 날수만큼 (설정 › 팀원 일당). 돌려주는 값 [{ name, pay 만, days, goal 만, value 만, items: [{ 품목, 단계, 만 }], state: over|ok|low|nopay }] */
  var BASE_SHARE = 1 / 3;
  function workerLoads(site, settings, itemValues, tasks, onceItems) {
    var rate = profitRateOf(site, settings), people = (settings && settings.people) || {}, by = {};
    var once = {}; (onceItems || []).forEach(function (n) { once[n] = true; });
    var add = function (who, item, stage, won) {
      who = str(who); if (!who || !(won > 0)) return;
      var w = by[who] = by[who] || { name: who, value: 0, items: [] };
      w.value += won; w.items.push({ 품목: item, 단계: stage, 만: Math.round(won / 1000) / 10 });
    };
    (tasks || []).forEach(function (t) {
      var f = (t && t.fields) || {}, item = str(f.시공품목), won = Number((itemValues || {})[item]) || 0;
      if (!item || !won) return;
      if (once[item]) { add(f.시공기사, item, '시공', won); return; }
      add(f.밑작업기사, item, '밑작업', won * BASE_SHARE);
      add(f.시공기사, item, '시공', won * (1 - BASE_SHARE));
    });
    var days = {};
    daysOf(site).forEach(function (d) { staffOf(d).forEach(function (n) { days[n] = (days[n] || 0) + 1; }); });
    Object.keys(days).forEach(function (n) { if (!by[n]) by[n] = { name: n, value: 0, items: [] }; });
    return Object.keys(by).map(function (n) {
      var owner = isOwnerName(n), w = by[n], pay = owner ? ownerVirtualPay(people, n) : parseInt(personOf(people, n).pay, 10) || 0, dn = days[n] || 1;
      var goal = Math.round(pay * dn * (1 + rate / 100) * 10) / 10, value = Math.round(w.value / 1000) / 10;
      var st = !pay ? 'nopay' : value > goal * 1.05 ? 'over' : value < goal * 0.85 ? 'low' : 'ok';
      return { name: n, pay: pay, days: dn, goal: goal, value: value, items: w.items, state: st, owner: owner };
    }).sort(function (a, b) { return b.value - a.value; });
  }
  /* ---------- 🔍 팀원 이름 찾기 (2026-12-17 사장님: 67명이라 찾기 힘듦) ----------
     글자 그대로 또는 초성으로 (ㄱㅈ → 고정욱, 고ㅈ 도 됨). 맞으면 [시작, 길이], 안 맞으면 null */
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function choOf(ch) {
    var k = String(ch || '').charCodeAt(0) - 0xAC00;
    return k >= 0 && k < 11172 ? CHO.charAt(Math.floor(k / 588)) : String(ch || '');
  }
  function nameMatch(name, q) {
    var n = str(name), w = str(q).replace(/\s+/g, '');
    if (!w) return null;
    var lo = n.toLowerCase(), wl = w.toLowerCase();
    for (var i = 0; i + w.length <= n.length; i++) {
      var ok = true;
      for (var j = 0; j < w.length && ok; j++) {
        var c = wl.charAt(j), t = lo.charAt(i + j);
        ok = c === t || (CHO.indexOf(c) >= 0 && choOf(t) === c);
      }
      if (ok) return [i, w.length];
    }
    return null;
  }

  /* ---------- 거래처 찾기 (2026-12-30 사장님: 거래처가 많아져서 찾기 힘듦) ----------
     펼친 목록을 최근 6곳 · 나머지(가나다순) · 지난 거래처(두 달 넘게 현장 없음)로 나눈다.
     마지막 날 = 현장을 새로 넣은 날과 시공한 날 중 늦은 것. 현장이 없으면 거래처를 만든 날(id 에 들어 있음).
     앞으로 할 시공이 있거나 👤 개인고객이면 지난 거래처로 접지 않는다 → { recent, rest, old } 각각 [{ client, last }] */
  function clientGroups(clients, sites, today) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today), cut = isoOf(new Date(+m[1], +m[2] - 3, +m[3]));
    var by = {};
    (sites || []).forEach(function (s) { if (s && !s.deleted) (by[s.clientId] = by[s.clientId] || []).push(s); });
    var dayOfMs = function (ms) { return ms > 1577836800000 && ms < 4102444800000 ? isoOf(new Date(ms)) : ''; };
    var rows = (clients || []).map(function (c) {
      var mine = by[c.id] || [], last = '', ahead = false;
      mine.forEach(function (s) {
        var ds = daysOf(s).map(function (d) { return str(d.date); }).filter(isIsoDate);
        ds.concat(dayOfMs(Number(s.createdAt))).forEach(function (d) {
          if (d > today) ahead = true; else if (d > last) last = d;
        });
      });
      var made = /^c_([0-9a-z]{8})/.exec(str(c.id));
      return { client: c, has: mine.length > 0, ahead: ahead, last: last || (made ? dayOfMs(parseInt(made[1], 36)) : '') };
    });
    var name = function (a, b) {
      var x = str(a.client.name), y = str(b.client.name);
      return (/^[a-z]/i.test(y) - /^[a-z]/i.test(x)) || x.localeCompare(y, 'ko');
    };
    var isOld = function (r) { return !r.ahead && !isPrivateClient(r.client) && r.last < cut; };
    var recent = rows.filter(function (r) { return r.has && !isPrivateClient(r.client) && !isOld(r); })
      .sort(function (a, b) { return a.last < b.last ? 1 : a.last > b.last ? -1 : 0; }).slice(0, 6);
    var left = rows.filter(function (r) { return recent.indexOf(r) < 0; }).sort(name);
    return { recent: recent, rest: left.filter(function (r) { return !isOld(r); }), old: left.filter(isOld) };
  }

  /* ---------- 📢 공지 문자 (2026-12-11 사장님: 공지가 생기면 단체로) ----------
     받는 사람 묶음: 전체(현장 기간 동안 일하는 모두) + 일차별. 사장님 본인은 뺀다, 같은 사람은 한 번
     → [{ key: 'all' | 일차 번호, label, sub, names }] (사람 없는 날은 뺀다) */
  function noticeScopes(site) {
    var uniq = function (arr) { var seen = {}, out = []; arr.forEach(function (n) { n = str(n); var k = normName(n); if (n && !isOwnerName(n) && !seen[k]) { seen[k] = 1; out.push(n); } }); return out; };
    var days = daysOf(site), all = [], out = [];
    days.forEach(function (d, i) {
      var names = uniq(staffOf(d));
      all = all.concat(names);
      if (names.length) out.push({ key: i, label: (i + 1) + '일차 ' + (dayLabel(str(d.date)) || ''), names: names });
    });
    all = uniq(all);
    if (all.length) out.unshift({ key: 'all', label: '전체 ' + days.length + '일', names: all });
    return out;
  }
  // 받는 사람이 보는 글 — 맨 앞에 [현장명 공지]
  function noticeText(site, body) {
    var b = str(body);
    return b ? '[' + titleLine(site) + ' 공지]\n' + b : '';
  }
  /* ⏰ 공지 예약 (2026-12-11 사장님) — 빠른 시각 고르기와 시각 글. now = 그 기기 시각(ms) */
  function noticeAtChoices(now) {
    var d = new Date(now), out = [];
    var at = function (dayAdd, h, m) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayAdd, h, m || 0, 0, 0); return x.getTime(); };
    var hour = new Date(Math.ceil((now + 3600e3) / 600e3) * 600e3);
    out.push({ label: '1시간 뒤', at: hour.getTime() });
    if (d.getHours() < 17 || (d.getHours() === 17 && d.getMinutes() < 30)) out.push({ label: '오늘 저녁 6시', at: at(0, 18) });
    out.push({ label: '내일 아침 7시', at: at(1, 7) });
    out.push({ label: '내일 아침 8시', at: at(1, 8) });
    return out;
  }
  function noticeAtLabel(ms, now) {
    var d = new Date(ms), n = new Date(now);
    var day = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    var hm = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
    if (day === 0) return '오늘 ' + hm;
    if (day === 1) return '내일 ' + hm;
    if (day === -1) return '어제 ' + hm;
    return (d.getMonth() + 1) + '/' + d.getDate() + '(' + '일월화수목금토'[d.getDay()] + ') ' + hm;
  }
  // datetime-local 칸 값 ↔ ms (그 기기 시각)
  function localInputValue(ms) {
    var d = new Date(ms), p = function (v) { return String(v).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  // 문자앱 단체로 열기 — 안드로이드 sms:번호,번호?body= / 아이폰 sms:/open?addresses=번호,번호&body=
  function smsGroupHref(phones, body, ios) {
    var nums = (phones || []).map(phoneDigits).filter(Boolean);
    if (!nums.length) return '';
    var b = body ? encodeURIComponent(str(body)) : '';
    return ios ? 'sms:/open?addresses=' + nums.join(',') + (b ? '&body=' + b : '') : 'sms:' + nums.join(',') + (b ? '?body=' + b : '');
  }
  /* ---------- 💸 페이 보내기 (2026-12-10 사장님: 일 끝나고 계좌이체가 번거롭다, 토스 씀) ----------
     그날 일한 사람(현장 날짜 + AS 날짜, 사장님 본인 빼고)을 한 번씩 — 두 현장을 돌아도 하루 일당 한 번.
     돌려주는 값 [{ name, pay(만), bank, account, sites:[현장 이름] }] */
  var BANKS = ['국민은행', '신한은행', '우리은행', '하나은행', '농협은행', '지역농협', '기업은행', '카카오뱅크', '토스뱅크', '케이뱅크',
    '새마을금고', '우체국', '신협', '수협은행', 'SC제일은행', '부산은행', 'iM뱅크', '경남은행', '광주은행', '전북은행', '제주은행', '씨티은행'];
  function payListOn(sites, people, iso) {
    var by = {}, order = [];
    var add = function (n, site) {
      n = str(n); if (!n || isOwnerName(n)) return;
      var k = normName(n);
      if (!by[k]) {
        var p = personOf(people, n);
        by[k] = { name: n, pay: parseInt(p.pay, 10) || 0, bank: p.bank, account: p.account, sites: [] };
        order.push(k);
      }
      var t = titleLine(site);
      if (t && by[k].sites.indexOf(t) === -1) by[k].sites.push(t);
    };
    (sites || []).forEach(function (s) {
      daysOf(s).forEach(function (d) { if (str(d.date) === iso) staffOf(d).forEach(function (n) { add(n, s); }); });
      servicesOf(s).forEach(function (v) { if (str(v.date) === iso) staffOf(v).forEach(function (n) { add(n, s); }); });
    });
    return order.map(function (k) { return by[k]; });
  }
  // 토스 보내기 링크 — 받는 계좌·금액을 채워서 토스 앱을 연다 (토스가 공개한 기능이 아니라 바뀌면 안 될 수 있다 → 계좌 복사가 대신)
  function tossSendHref(bank, account, won) {
    var acc = str(account).replace(/\D/g, '');
    if (!acc) return '';
    return 'supertoss://send?' + (won > 0 ? 'amount=' + Math.round(won) + '&' : '') + 'bank=' + encodeURIComponent(str(bank)) + '&accountNo=' + acc + '&origin=qr';
  }
  // 계좌 복사 문구 — '국민은행 123456789 안병군 250,000원' (은행 앱이 복사한 계좌를 알아서 띄운다)
  function payCopyText(r) {
    var won = (r.pay || 0) * 10000;
    return [str(r.bank), str(r.account).replace(/[^\d-]/g, ''), str(r.name), won ? won.toLocaleString('ko-KR') + '원' : ''].filter(Boolean).join(' ');
  }
  // 보낸 표시 { 'YYYY-MM-DD': { 이름: 1 } } — 90일 지난 건 버린다
  function normalizePaySent(v, today) {
    var out = {}, src = (v && typeof v === 'object') ? v : {};
    var cut = isIsoDate(today) ? new Date(Date.parse(today + 'T00:00:00Z') - 90 * 864e5).toISOString().slice(0, 10) : '';
    Object.keys(src).forEach(function (d) {
      if (!isIsoDate(d) || (cut && d < cut)) return;
      var m = {}; Object.keys(src[d] || {}).forEach(function (n) { if (str(n) && src[d][n]) m[str(n)] = 1; });
      if (Object.keys(m).length) out[d] = m;
    });
    return out;
  }
  // 넣은 사람 일당 합계 (같은 사람이 이틀 나오면 두 번)
  // 사장님(김정헌)이 직접 일한 날은 페이로 세지 않는다 (11/13 A안) — 사장님 몫은 이득이다
  function isOwnerName(n) { return OWNER_NAMES.indexOf(str(n)) !== -1; }
  // 👑 사장님 가상 일당 (11/13 B안): 일감 기준선만 (페이 × 날수 × (1+이득 비율)). 이득 계산에는 비용으로 넣지 않는다.
  // 설정 › 팀원 › 김정헌 일당, 비어 있으면 20만
  var OWNER_VIRTUAL_PAY = 20;
  function ownerVirtualPay(people, n) { return parseInt(personOf(people || {}, n).pay, 10) || OWNER_VIRTUAL_PAY; }
  function laborPaySum(site, people) {
    return daysOf(site).reduce(function (a, d) {
      return staffOf(d).reduce(function (b, n) { return isOwnerName(n) ? b : b + (parseInt(personOf(people || {}, n).pay, 10) || 0); }, a);
    }, 0);
  }
  // 문자로 구해야 할 수 — 직접 구인 날은 뺀다. 날마다 정하지 않은 예전 현장은 전체 부족 수
  function recruitShort(site) {
    if (!dayNeedSum(site)) return staffStatus(site).short;
    return daysOf(site).reduce(function (a, d) {
      var p = dayPlanOf(site, d.date);
      return a + (p.selfHire ? 0 : Math.max(0, p.need - staffOf(d).length));
    }, 0);
  }
  // 직접 구인인데 아직 빈 날 [{ iso, left }]. 필요 인원을 안 정했으면 아무도 없을 때 1명으로 본다
  function selfHireLeft(site, today) {
    var out = [];
    daysOf(site).forEach(function (d) {
      var iso = str(d.date), p = dayPlanOf(site, iso);
      if (!p.selfHire || !isIsoDate(iso) || iso < str(today)) return;
      var left = Math.max(0, (p.need || 1) - staffOf(d).length);
      if (left) out.push({ iso: iso, left: left });
    });
    return out;
  }
  // 문자 보낼 사람 (11/6: 고른 사람에게만) — 이 현장에서 고른 명단, 없으면 설정의 기본 명단. 명단에 없는 이름은 버린다
  function recruitPickOf(site, settings) {
    var cfg = settings || {}, team = (cfg.team || []).map(str).filter(Boolean), out = [], seen = {};
    var own = (site && site.recruitOrder) || [];
    (own.length ? own : (cfg.recruitPick || [])).forEach(function (n) {
      var k = normName(n);
      if (!k || seen[k] || !team.some(function (x) { return normName(x) === k; })) return;
      seen[k] = 1; out.push(str(n));
    });
    return out;
  }
  // 팀원 화면 정렬 스위치 (11/6, 보기용): 등급 → 페이 높은 순 → 가나다 (12/11). 둘 다 꺼지면 가나다 순
  var GRADE_RANK = { A: 0, B: 1, C: 2, F: 3 };
  function teamSorted(names, people, opt) {
    opt = opt || {};
    var rank = function (n) { var g = GRADE_RANK[personOf(people || {}, n).grade]; return g == null ? 9 : g; };
    var pay = function (n) { return parseInt(personOf(people || {}, n).pay, 10) || 0; };
    return (names || []).map(function (n, i) { return { n: n, i: i }; }).sort(function (a, b) {
      if (opt.grade && rank(a.n) !== rank(b.n)) return rank(a.n) - rank(b.n);
      if (opt.pay && pay(a.n) !== pay(b.n)) return pay(b.n) - pay(a.n);
      // 나머지는 가나다 순 (12/11 사장님) — 명단에 넣은 순서가 아니라 이름으로 찾기 쉽게
      return String(a.n).localeCompare(String(b.n), 'ko') || a.i - b.i;
    }).map(function (x) { return x.n; });
  }
  // 그날 어느 현장·AS 에 들어갔거나 대기로 잡힌 사람 { 이름: 1 }
  function busyOn(sites, holds, iso) {
    var busy = {};
    (sites || []).forEach(function (s) {
      daysOf(s).forEach(function (d) { if (str(d.date) === iso) staffOf(d).forEach(function (n) { busy[normName(n)] = 1; }); });
      servicesOf(s).forEach(function (v) { if (str(v.date) === iso) staffOf(v).forEach(function (n) { busy[normName(n)] = 1; }); });
    });
    ((holds && holds[iso]) || []).forEach(function (n) { busy[normName(n)] = 1; });
    return busy;
  }
  /* 한 날짜의 모집 판 — { iso, need, selfHire, have:[{name,pay}], slots, noPay:[이름],
     queue:[{name, phone, pay}] (고른 사람 중 그날 비고 번호 있는 사람, 순서대로), first:[처음 보낼 사람] }.
     예산·일당으로 거르지 않는다 (사장님 11/6: 예산은 참고, 페이는 사장님이 판단) */
  function recruitPlan(site, iso, sites, settings) {
    settings = settings || {};
    var plan = dayPlanOf(site, iso), people = settings.people || {};
    var day = daysOf(site).filter(function (d) { return str(d.date) === iso; })[0];
    var have = staffOf(day).map(function (n) { var p = personOf(people, n); return { name: n, pay: parseInt(p.pay, 10) || 0 }; });
    var slots = Math.max(0, plan.need - have.length);
    var busy = busyOn(sites, settings.holds, iso);
    var queue = [];
    recruitPickOf(site, settings).forEach(function (n) {
      if (busy[normName(n)]) return;
      var p = personOf(people, n);
      if (!phoneDigits(p.phone)) return;
      queue.push({ name: n, phone: phoneDigits(p.phone), pay: parseInt(p.pay, 10) || 0 });
    });
    return { iso: iso, need: plan.need, selfHire: plan.selfHire, have: have, slots: slots,
      noPay: have.filter(function (h) { return !h.pay; }).map(function (h) { return h.name; }),
      queue: queue, first: queue.slice(0, slots) };
  }
  /* 여러 날 한 번에 모집 (11/1 사장님) — 자리 남은 날들 → { days:[{iso,label,slots,budget,left}],
     queue:[{name, phone, pay, dates:[되는 날]}] (고른 사람 중 그 날들에 하루라도 비는 사람, 순서대로),
     first:[{name, pay, dates}] (처음 묻는 사람 — n8n 인원모집 advance 와 같은 규칙: 순서대로, 아직 빈 날 중 그 사람이 되는 날을 묻고 자리를 잡아 둔다) } */
  function recruitMulti(site, isos, sites, settings) {
    var plans = (isos || []).map(function (iso) { return recruitPlan(site, iso, sites, settings); }).filter(function (p) { return p.slots > 0 && !p.selfHire; });
    var byName = {}, queue = [];
    plans.forEach(function (p) {
      p.queue.forEach(function (c) {
        var k = normName(c.name);
        if (!byName[k]) { byName[k] = { name: c.name, phone: c.phone, pay: c.pay, dates: [] }; }
        byName[k].dates.push(p.iso);
      });
    });
    recruitPickOf(site, settings).forEach(function (n) { var c = byName[normName(n)]; if (c) queue.push(c); });
    // 처음 묻는 사람 — 날마다 남은 자리를 잡아 가며
    var open = {};
    plans.forEach(function (p) { open[p.iso] = p.slots; });
    var waits = queue.slice(), first = [];
    for (var guard = 0; guard < 50; guard++) {
      var hit = -1, dates = [];
      for (var i = 0; i < waits.length && hit < 0; i++) {
        dates = plans.filter(function (p) {
          return open[p.iso] > 0 && waits[i].dates.indexOf(p.iso) >= 0;
        }).map(function (p) { return p.iso; });
        if (dates.length) hit = i;
      }
      if (hit < 0) break;
      var c = waits.splice(hit, 1)[0];
      dates.forEach(function (iso) { open[iso]--; });
      first.push({ name: c.name, pay: c.pay, dates: dates });
    }
    return { days: plans.map(function (p) { return { iso: p.iso, label: dayLabel(p.iso), slots: p.slots }; }),
      queue: queue, first: first };
  }
  // '11월 15일,16일,18일' · 달이 바뀌면 '11월 30일, 12월 1일'
  function recruitDatesText(isos) {
    var g = [];
    isos.forEach(function (iso) {
      var m = parseInt(iso.slice(5, 7), 10), d = parseInt(iso.slice(8, 10), 10) + '일';
      if (!g.length || g[g.length - 1].m !== m) g.push({ m: m, d: [] });
      g[g.length - 1].d.push(d);
    });
    return g.map(function (x) { return x.m + '월 ' + x.d.join(','); }).join(', ');
  }
  // 팀원에게 가는 묻기 문자 (사장님 11/1) — 일당·현장명은 넣지 않는다. n8n 인원모집 lib.js ASK 와 같은 글
  function recruitAskText(isos) {
    isos = [].concat(isos || []);
    return '안녕하세요. 김정헌실장님의\nAI 인원모집비서입니다.\n\n' + recruitDatesText(isos) + ' 구인중입니다.\n일정 되시는날을 알려주세요.\n\n' +
      isos.map(function (iso, i) { return parseInt(iso.slice(8, 10), 10) + '일 ' + (i === 1 ? '불가능' : '가능'); }).join('\n') +
      '\n\n이렇게 보내주시면 됩니다.\n감사합니다.';
  }

  /* ---------- 하루 수익 (2026-10-14) ----------
     사장님이 그날 인건비·자재비 등을 빼고 남은 돈을 직접 적는다. income = { 'YYYY-MM-DD': [{ id, amt(원), memo }] }.
     지난 날 기록이라 오래돼도 지우지 않는다. 금액 0·잘못된 날짜는 버린다 */
  function normalizeIncome(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (iso) {
      if (!isIsoDate(iso)) return;
      var list = [];
      (Array.isArray(raw[iso]) ? raw[iso] : []).forEach(function (e, i) {
        if (!e) return;
        var amt = Math.round(Number(e.amt) || 0);
        if (!amt) return;
        list.push({ id: str(e.id) || (iso + '-' + i), amt: amt, memo: str(e.memo) });
      });
      if (list.length) out[iso] = list;
    });
    return out;
  }
  function incomeOfDay(income, iso) {
    return ((income && income[iso]) || []).reduce(function (a, e) { return a + (Number(e.amt) || 0); }, 0);
  }
  // 'YYYY-MM' 한 달 합계와 적은 날 수
  function incomeOfMonth(income, ym) {
    var total = 0, days = 0;
    Object.keys(income || {}).forEach(function (iso) {
      if (iso.slice(0, 7) !== ym) return;
      var d = incomeOfDay(income, iso);
      if (d) { total += d; days++; }
    });
    return { total: total, days: days };
  }
  // 그 달 1일부터 iso 날까지 쌓인 합계 (달력 칸 아랫줄)
  function incomeRunning(income, iso) {
    var ym = String(iso).slice(0, 7), total = 0;
    Object.keys(income || {}).forEach(function (d) {
      if (d.slice(0, 7) === ym && d <= iso) total += incomeOfDay(income, d);
    });
    return total;
  }
  // 달력 칸용 짧은 표시: 400000 → '40만', 425000 → '42.5만', 85000 → '8.5만', -50000 → '-5만', 3000 → '3천'
  function manwon(amt) {
    var n = Math.round(Number(amt) || 0);
    if (!n) return '';
    var sign = n < 0 ? '-' : '', a = Math.abs(n);
    if (a < 10000) return sign + Math.round(a / 1000) + '천';
    var v = Math.round(a / 1000) / 10;   // 만원 단위, 소수 한 자리
    return sign + (v % 1 ? v.toFixed(1) : String(v)) + '만';
  }
  // 입력 칸: '40' 또는 '40만' 은 40만원, '425000' 처럼 큰 수는 원 단위로 본다. '-5' 는 -5만원(손해 본 날)
  function parseManwon(text) {
    var t = String(text == null ? '' : text).replace(/[,\s원]/g, '');
    var m = /^(-?)(\d+(?:\.\d+)?)(만)?$/.exec(t);
    if (!m) return 0;
    var v = parseFloat(m[2]);
    var won = (m[3] || v < 10000) ? Math.round(v * 10000) : Math.round(v);
    return m[1] ? -won : won;
  }
  function wonText(amt) {
    var n = Math.round(Number(amt) || 0);
    return (n < 0 ? '-' : '') + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원';
  }

  // 같은 날 안의 순서: 시각 있는 것(이른 순) → 오전 → 오후 → 시간 없음
  function taskTimeKey(t) {
    var v = str(t && t.time);
    if (/^\d{2}:\d{2}$/.test(v)) return '1' + v;
    if (v === '오전') return '2';
    if (v === '오후') return '3';
    return '4';
  }
  // 순서를 정한 할 일(order 1, 2, …)이 먼저, 나머지는 시간 순 (2026-10-24 순서 빠르게 정하기)
  function byTime(a, b) {
    var oa = Number(a.order) || 0, ob = Number(b.order) || 0;
    if (oa && ob && oa !== ob) return oa - ob;
    if (!oa !== !ob) return oa ? -1 : 1;
    return taskTimeKey(a).localeCompare(taskTimeKey(b)) || (a.createdAt || 0) - (b.createdAt || 0);
  }
  // 일정 화면용 묶기. overdue = 날짜가 지났는데 안 끝남(위 빨간 상자), undated = 날짜 없고 안 끝남,
  // byDate = 날짜마다 { open, done }. 지난 날짜의 안 끝난 할 일은 overdue 로만 간다
  function taskGroups(tasks, today) {
    var g = { overdue: [], undated: [], byDate: {} };
    var day = function (iso) { return g.byDate[iso] || (g.byDate[iso] = { open: [], done: [] }); };
    (tasks || []).forEach(function (t) {
      if (!t) return;
      var d = str(t.date);
      if (!isIsoDate(d)) { if (!t.done) g.undated.push(t); return; }
      if (t.done) { day(d).done.push(t); return; }
      if (d < today) { g.overdue.push(t); day(d); return; }
      day(d).open.push(t);
    });
    g.overdue.sort(function (a, b) { return a.date.localeCompare(b.date) || byTime(a, b); });
    g.undated.sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
    Object.keys(g.byDate).forEach(function (k) { g.byDate[k].open.sort(byTime); g.byDate[k].done.sort(byTime); });
    return g;
  }

  /* ---------- 필름 겹침 (2026-10-22) ----------
     필름 번호가 비슷해서 가까운 날짜 현장끼리 같은 필름을 두 번 시키는 일이 잦다.
     번호는 공백·하이픈·대소문자를 빼고 비교한다(PW-881 = pw 881). 필름 줄마다 orderedAt('YYYY-MM-DD' | '') 로 주문을 남긴다.
     현장의 '필름 시점' 은 시공 첫날(site.date) — 필름은 첫날 전에 와 있어야 한다 */
  var FILM_NEAR_DAYS = 7;     // 앞뒤 이만큼 안이면 '겹침'
  function filmKey(code) { return str(code).replace(/[\s\-_.]/g, '').toUpperCase(); }
  // 한 현장 안에서 번호별로 한 번 — 같은 번호 줄이 여럿이면 모두 주문돼야 '주문'(가장 늦은 날짜)
  function siteFilmKeys(site) {
    var out = [], byKey = {};
    ((site && site.films) || []).forEach(function (r) {
      var k = filmKey(r && r.code);
      if (!k) return;
      var o = isIsoDate(r.orderedAt) ? r.orderedAt : '';
      if (!byKey[k]) { byKey[k] = { key: k, code: str(r.code), orderedAt: o, all: !!o }; out.push(byKey[k]); return; }
      var e = byKey[k];
      e.all = e.all && !!o;
      if (o && o > e.orderedAt) e.orderedAt = o;
    });
    /* 상태는 필름 전체 보기(filmStatus)와 같은 규칙 — 단계 띠에서 '주문'·'수령' 을 누르면 줄마다 주문을
       안 찍어도 주문한 것이다 (2026-10-24: 다 시켰는데 '그쪽 미주문' 이 뜨던 문제) */
    var st = filmStageOf(site);
    return out.map(function (e) {
      var at = e.all ? e.orderedAt : '';
      return { key: e.key, code: e.code, orderedAt: at, status: st >= 3 ? '수령' : (st === 2 || at) ? '주문' : '미주문' };
    });
  }
  function near(a, b) { return isIsoDate(a) && isIsoDate(b) && Math.abs(dayDiff(a, b)) <= FILM_NEAR_DAYS; }
  // 이 현장의 이 번호가 가까운 날 다른 현장에도 있나 → [{ site, date, orderedAt }]
  function filmOverlaps(sites, site, code) {
    var k = filmKey(code);
    if (!k || !site || !isIsoDate(site.date)) return [];
    var out = [];
    (sites || []).forEach(function (s) {
      if (!s || s.id === site.id || !near(site.date, s.date)) return;
      siteFilmKeys(s).forEach(function (e) { if (e.key === k) out.push({ site: s, date: s.date, orderedAt: e.orderedAt, status: e.status }); });
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
  }
  /* 겹침 경고 한 줄 (2026-10-24 사장님: 간단하게) — '10/23(금) 소사역 푸르지오 현장(pk디자인)'.
     현장명에서 동·호수는 뗀다. clientName 은 거래처 이름 (없으면 괄호 없이) */
  function siteShortName(site) {
    var t = titleLine(site).replace(/\s*\d+\s*동.*$/, '').trim();
    return t || titleLine(site);
  }
  function filmOverlapText(x, clientName) {
    var c = str(clientName);
    return dayLabel(x.date) + ' ' + siteShortName(x.site) + ' 현장' + (c ? '(' + c + ')' : '');
  }
  /* 현장 화면·할 일 창용 겹침 (2026-10-24 사장님) — 이미 끝난 현장은 빼고 앞으로 남은 일정만.
     그쪽 마지막 작업일이 오늘 전이면 지나간 일정 (오늘 작업 중이면 아직 남은 것) */
  function filmOverlapsAhead(sites, site, code, today) {
    var t = today || todayIso();
    return filmOverlaps(sites, site, code).filter(function (x) {
      var last = lastWorkDate(x.site) || str(x.date);
      return last >= t;
    });
  }
  // 모아보기: today 부터 days 일 안에 시작하는 현장의 필름을 번호별로. 두 곳 이상 쓰는 번호 먼저, 그다음 이른 날짜
  function filmBoard(sites, today, days) {
    var end = addDays(today, (days || 14) - 1);
    var groups = {}, order = [];
    (sites || []).filter(function (s) { return s && isIsoDate(s.date) && s.date >= today && s.date <= end; })
      .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0)); })
      .forEach(function (s) {
        siteFilmKeys(s).forEach(function (e) {
          if (!groups[e.key]) { groups[e.key] = { key: e.key, code: e.code, uses: [] }; order.push(groups[e.key]); }
          groups[e.key].uses.push({ site: s, date: s.date, orderedAt: e.orderedAt, status: e.status });
        });
      });
    var idx = function (g) { return order.indexOf(g); };
    return order.slice().sort(function (a, b) {
      var da = a.uses.length > 1 ? 0 : 1, db = b.uses.length > 1 ? 0 : 1;
      return (da - db) || (idx(a) - idx(b));
    });
  }
  // 모아보기에서 아직 안 시킨 번호만 (번호마다 한 줄)
  function filmBoardText(board) {
    return (board || []).filter(function (g) { return g.uses.some(function (u) { return u.status === '미주문'; }); })
      .map(function (g) { return g.code; }).join('\n');
  }
  // 달력 '필름' 보기: 시공 첫날 칸에 그 현장 필름 번호. 앞뒤 7일 안 다른 현장에도 있으면 dup
  function dateFilms(sites) {
    var out = {};
    (sites || []).forEach(function (s) {
      if (!s || !isIsoDate(s.date)) return;
      siteFilmKeys(s).forEach(function (e) {
        (out[s.date] = out[s.date] || []).push({ code: e.code, dup: filmOverlaps(sites, s, e.code).length > 0 });
      });
    });
    return out;
  }
  /* 날짜별 주문 내역 (2026-10-22) — 사용자: '날짜별로 주문한 내역이 나와야 겹치는 걸 확인할 수 있다'.
     today 기준 days 일 전부터 주문한 줄을 주문한 날짜별로(최근 먼저). 같은 날·같은 현장·같은 번호는 한 줄(시공위치는 모아 적음).
     dup = 그 기간에 이 번호를 주문한 현장 수 (2 이상이면 겹침) */
  function filmOrderLog(sites, today, days) {
    var from = addDays(today, -((days || 30) - 1));
    var byDate = {}, sitesByKey = {};
    (sites || []).forEach(function (s) {
      ((s && s.films) || []).forEach(function (r) {
        var k = filmKey(r && r.code), o = r && r.orderedAt;
        if (!k || !isIsoDate(o) || o < from || o > today) return;
        (sitesByKey[k] = sitesByKey[k] || {})[s.id] = 1;
        var day = byDate[o] = byDate[o] || {};
        var id = s.id + '|' + k;
        if (!day[id]) day[id] = { code: str(r.code), key: k, site: s, siteDate: str(s.date), places: [] };
        if (str(r.place) && day[id].places.indexOf(placeLine(r.place)) === -1) day[id].places.push(placeLine(r.place));
      });
    });
    return Object.keys(byDate).sort().reverse().map(function (date) {
      var items = Object.keys(byDate[date]).map(function (id) {
        var it = byDate[date][id];
        var n = Object.keys(sitesByKey[it.key]).length;
        return { code: it.code, key: it.key, site: it.site, siteDate: it.siteDate, places: it.places.join(', '), dup: n > 1 ? n : 0 };
      });
      return { date: date, items: items };
    });
  }
  // 이 번호를 최근 days 일 안에 다른 현장에서 주문한 기록 → [{ site, orderedAt }] (최근 먼저)
  function filmOrderedBefore(sites, site, code, today, days) {
    var k = filmKey(code);
    if (!k) return [];
    var from = addDays(today, -((days || 30) - 1));
    var out = [];
    (sites || []).forEach(function (s) {
      if (!s || (site && s.id === site.id)) return;
      var best = '';
      ((s.films) || []).forEach(function (r) {
        var o = r && r.orderedAt;
        if (filmKey(r && r.code) === k && isIsoDate(o) && o >= from && o <= today && o > best) best = o;
      });
      if (best) out.push({ site: s, orderedAt: best });
    });
    return out.sort(function (a, b) { return a.orderedAt < b.orderedAt ? 1 : -1; });
  }
  /* 필름 전체 보기 (2026-10-22) — 사용자: '필름칸에 넣어진 모든 필름넘버를 알려주고 주문/수령 단계를 표시'.
     시공 첫날이 today-back ~ today+ahead 인 현장의 번호 있는 줄 전부를 시공 날짜별 → 현장별로.
     줄 단계: 현장 단계 수령(3) → '수령', 줄에 주문 날짜가 있거나 현장 단계 주문(2) → '주문', 아니면 '미주문'.
     dup = 이 범위 안에서 이 번호가 들어간 현장 수 (2 이상이면 겹침) */
  function filmStatus(site, row) {
    var st = filmStageOf(site);
    if (st >= 3) return '수령';
    if (st === 2 || isIsoDate(row && row.orderedAt)) return '주문';
    return '미주문';
  }
  function filmSchedule(sites, today, back, ahead) {
    var from = addDays(today, -(back || 0)), to = addDays(today, ahead || 14);
    var list = (sites || []).filter(function (s) { return s && isIsoDate(s.date) && s.date >= from && s.date <= to; })
      .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0)); });
    var sitesByKey = {};
    list.forEach(function (s) { (s.films || []).forEach(function (r) { var k = filmKey(r && r.code); if (k) (sitesByKey[k] = sitesByKey[k] || {})[s.id] = 1; }); });
    var days = [], byDate = {};
    list.forEach(function (s) {
      var rows = (s.films || []).filter(function (r) { return r && filmKey(r.code); }).map(function (r) {
        var k = filmKey(r.code), n = Object.keys(sitesByKey[k]).length;
        return { code: str(r.code), key: k, place: placeLine(r.place), status: filmStatus(s, r),
          orderedAt: isIsoDate(r.orderedAt) ? r.orderedAt : '', dup: n > 1 ? n : 0 };
      });
      if (!rows.length) return;
      if (!byDate[s.date]) { byDate[s.date] = { date: s.date, sites: [] }; days.push(byDate[s.date]); }
      byDate[s.date].sites.push({ site: s, stage: filmStageOf(s), rows: rows });
    });
    return days;
  }
  function filmScheduleText(days) {
    var seen = {}, out = [];
    (days || []).forEach(function (d) { d.sites.forEach(function (x) { x.rows.forEach(function (r) {
      if (r.status === '미주문' && !seen[r.key]) { seen[r.key] = 1; out.push(r.code); }
    }); }); });
    return out.join('\n');
  }
  function filmOrderCount(site) {
    var rows = ((site && site.films) || []).filter(function (r) { return r && filmKey(r.code); });
    return { ordered: rows.filter(function (r) { return isIsoDate(r.orderedAt); }).length, total: rows.length };
  }

  /* ---------- 추가작업 → 인원·필름 (2026-10-26 사장님, 월곡동) ----------
     기사앱 사장님 보기에서 적은 재시공·AS·추가요청(작업목록 줄에 추가구분)을 미리 일정에 넣는다.
     - 시간: 품목 종류별 대략 분 (문류 1개 80분, 샤시 1m 25분, 길이로 재는 가구·몰딩 1m 30분, 그 밖 1개 60분), AS 는 부분 보수라 반
     - 인원: 8시간 = 1품. 필요 인원에는 올림해서 더한다 (반품이라도 사람 한 명이 와야 한다)
     - 필름: 품목 설정 자재소모량 × 수량 (m). 번호는 현장 필름 줄 중 시공위치가 원래 품목과 맞는 것, 없으면 가장 많이 쓴 번호
     tasks 는 기사앱 조회(film-quality-get-v2)의 tasks, items 는 같은 응답의 items (품목 설정) */
  var EXTRA_DOOR = /방문|화장실문|방화문|터닝도어|현관문|중문|실외기실문|세탁실문|문\+틀|문틀/;
  function extraMinutes(item, name, qty, kind) {
    var c2 = str(item && item.카테고리2), q = Number(qty) || 0;
    var per;
    if (EXTRA_DOOR.test(c2 || name)) per = 80;
    else if (/샤시/.test(c2 || name)) per = 25;
    else if (item && item.길이입력) per = 30;
    else per = 60;
    return Math.round(per * q * (kind === 'AS' ? 0.5 : 1));
  }
  function extraFilmCode(films, origName) {
    var rows = (films || []).filter(function (r) { return r && str(r.code); });
    if (!rows.length) return '';
    var n = str(origName).replace(/\s+/g, '');
    var hit = n && rows.find(function (r) { var p = str(r.place).replace(/\s+/g, ''); return p && (n.indexOf(p) >= 0 || p.indexOf(n) >= 0); });
    if (hit) return str(hit.code);
    var cnt = {}, best = '', bestN = 0;
    rows.forEach(function (r) { var k = str(r.code); cnt[k] = (cnt[k] || 0) + 1; if (cnt[k] > bestN) { bestN = cnt[k]; best = k; } });
    return best;
  }
  function extraPlan(tasks, items, site) {
    var done = (site && site.extraDone) || {};
    var rows = (tasks || []).filter(function (t) { return t && t.fields && t.fields.추가구분; }).map(function (t) {
      var f = t.fields, orig = str(f.원품목);
      var item = (items && (items[orig] || items[f.시공품목])) || {};
      var qty = Number(f.추가수량) || 1;
      var per = typeof item.자재소모량 === 'number' ? item.자재소모량 : 0;
      return {
        id: t.id, name: str(f.시공품목), kind: f.추가구분, bill: f.청구 || '고객청구', who: str(f.청구처),
        amount: Math.round(Number(f.추가금액) || 0), qty: qty, done: !!(f.시공완료),
        minutes: extraMinutes(item, orig || f.시공품목, qty, f.추가구분),
        filmM: Math.round(per * qty * 10) / 10,
        filmCode: extraFilmCode(site && site.films, orig || f.시공품목),
        staffDone: !!(done[t.id] && done[t.id].staff), filmDone: !!(done[t.id] && done[t.id].film)
      };
    });
    var open = rows.filter(function (r) { return !r.done; });
    var minutes = open.reduce(function (a, r) { return a + r.minutes; }, 0);
    var pum = Math.ceil(minutes / 60 / 8 * 2) / 2;   // 0.5품 단위
    var newMin = open.filter(function (r) { return !r.staffDone; }).reduce(function (a, r) { return a + r.minutes; }, 0);
    var byFilm = {};
    rows.forEach(function (r) { if (r.filmM > 0 && r.filmCode) byFilm[r.filmCode] = Math.round(((byFilm[r.filmCode] || 0) + r.filmM) * 10) / 10; });
    return {
      rows: rows, minutes: minutes, pum: pum,
      addStaff: newMin ? Math.ceil(newMin / 60 / 8) : 0,               // 필요 인원에 더할 사람 수 (아직 안 더한 줄만)
      films: Object.keys(byFilm).map(function (k) { return { code: k, m: byFilm[k] }; }),
      newFilmRows: rows.filter(function (r) { return !r.filmDone && r.filmM > 0 && r.filmCode; })
    };
  }
  function extraFilmRow(r) { return { place: '추가 ' + r.name + ' ' + r.filmM + 'm', code: r.filmCode, ready: false, orderedAt: '' }; }

  /* ---------- 정산 내역 (2026-10-26 사장님) ----------
     일이 띄엄띄엄 여러 날이면 중간중간 정산한다. 발행한 정산견적(list)이 바탕이지만
     - 실제로 받기로 한 돈은 견적서 금액과 다를 수 있다 (조정·네고) → log[코드].금액 + 사유
     - 견적서 없이 더한 정산도 있다 (말로 정한 추가분 등) → manual [{ id, 날짜, 내용, 금액, 입금일, 입금액 }]
     - 같은 견적을 고쳐 다시 낸 것은 자동으로 '고친 전' (나중 발행이 앞 품목을 다 담음) — 사장님이 합계 넣기/빼기로 바꿀 수 있다 (log[코드].포함 true/false)
     - 입금은 일부만 받을 수도 있다 → log[코드].입금액 · 입금일
     log = site.settleLog { 코드: { 금액, 사유, 포함, 입금일, 입금액 } } */
  function settleRounds(list, log, manual) {
    log = log || {};
    var num = function (v) { return (v === '' || v == null || isNaN(Number(v))) ? null : Math.round(Number(v)); };
    var qs = (list || []).slice().sort(function (a, b) { return str(a.발행일시).localeCompare(str(b.발행일시)); });
    var keyOf = function (r) { return (r.품목 || []).concat((r.추가작업 || []).map(function (a) { return '+' + a.품목명; })); };
    var rows = qs.map(function (r, i) {
      var mine = keyOf(r);
      var later = qs.slice(i + 1).find(function (n) {
        var theirs = keyOf(n);
        return mine.length ? mine.every(function (k) { return theirs.indexOf(k) >= 0; }) : n.총액 === r.총액;
      });
      var L = log[r.코드] || {};
      var 견적 = Math.round(Number(r.총액) || 0);
      var 정산 = num(L.금액) != null ? num(L.금액) : 견적;
      var 포함 = typeof L.포함 === 'boolean' ? L.포함 : !later;
      var 입금액 = num(L.입금액) != null ? num(L.입금액) : (L.입금일 ? 정산 : 0);
      return Object.assign({}, r, { key: r.코드, 날짜: str(r.발행일시).slice(0, 10), 견적금액: 견적, 정산금액: 정산, 조정: 정산 !== 견적, 사유: str(L.사유),
        자동대체: later ? later.코드 : '', 포함: 포함, 입금일: str(L.입금일), 입금액: 입금액, 수동: false });
    });
    (manual || []).forEach(function (m) {
      if (!m || !m.id) return;
      var 금 = num(m.금액) || 0;
      rows.push({ key: m.id, 코드: '', 수동: true, 날짜: str(m.날짜), 내용: str(m.내용), 견적금액: 0, 정산금액: 금, 조정: false, 사유: '',
        자동대체: '', 포함: m.포함 !== false, 입금일: str(m.입금일), 입금액: num(m.입금액) != null ? num(m.입금액) : (m.입금일 ? 금 : 0) });
    });
    rows.sort(function (a, b) { return a.날짜.localeCompare(b.날짜); });
    var live = rows.filter(function (r) { return r.포함; });
    var 합 = live.reduce(function (a, r) { return a + r.정산금액; }, 0);
    var 받은 = live.reduce(function (a, r) { return a + (r.입금액 || 0); }, 0);
    var n = 0;
    live.forEach(function (r) { r.회 = ++n; });
    return { rows: rows, 회차: live.length, 합계: 합, 받은: 받은, 남은: 합 - 받은 };
  }

  /* ---------- 정산 장부 (2026-10-28 사장님) ----------
     한 줄씩 날짜순으로: ① 기존 견적금액 → ② 10/30 입금 또는 추가견적 → ③ 10/31 … 맨 아래 총액·납입금·미수금.
     manual = site.settleManual [{ id, 종류: '견적'|'추가'|'입금', 날짜, 금액, 내용, 포함 }]
     발행한 정산견적(list)은 '견적서' 줄이 되고, 그 견적에 적은 입금은 따로 '입금' 줄로 나온다.
     예전 판(종류 없이 금액+입금액 한 줄)은 splitSettleManual 이 청구 줄과 입금 줄로 나눈다 */
  function splitSettleManual(manual) {
    var out = [];
    (manual || []).forEach(function (m) {
      if (!m || !m.id) return;
      if (m.종류 === '견적' || m.종류 === '추가' || m.종류 === '입금') { out.push(m); return; }
      var paid = Math.round(Number(m.입금액) || 0) || (m.입금일 ? Math.round(Number(m.금액) || 0) : 0);
      out.push({ id: m.id, 종류: '추가', 날짜: str(m.날짜), 금액: Math.round(Number(m.금액) || 0), 내용: str(m.내용), 포함: m.포함 !== false });
      if (paid) out.push({ id: m.id + 'p', 종류: '입금', 날짜: str(m.입금일 || m.날짜), 금액: paid, 내용: str(m.내용), 포함: m.포함 !== false });
    });
    return out;
  }
  var LEDGER_ORDER = { 견적: 0, 추가: 1, 입금: 2 };
  function settleLedger(list, log, manual) {
    var lines = [];
    settleRounds(list, log, []).rows.forEach(function (r) {
      lines.push({ key: r.key, 종류: '견적', 견적서: r, 날짜: r.날짜, 금액: r.정산금액, 내용: '', 포함: r.포함 });
      if (r.입금액) lines.push({ key: 'pay:' + r.key, 종류: '입금', 견적서: r, 날짜: r.입금일 || r.날짜, 금액: r.입금액, 내용: '', 포함: r.포함 });
    });
    splitSettleManual(manual).forEach(function (m) {
      lines.push({ key: m.id, 종류: m.종류, 수동: true, 날짜: str(m.날짜), 금액: Math.round(Number(m.금액) || 0), 내용: str(m.내용), 부가세: str(m.부가세), 포함: m.포함 !== false });
    });
    lines.forEach(function (l, i) { l._i = i; });
    lines.sort(function (a, b) { return a.날짜.localeCompare(b.날짜) || LEDGER_ORDER[a.종류] - LEDGER_ORDER[b.종류] || a._i - b._i; });
    var 총액 = 0, 납입 = 0, n = 0;
    lines.forEach(function (l) {
      delete l._i;
      if (!l.포함) return;
      if (l.종류 === '입금') 납입 += l.금액; else 총액 += l.금액;
      l.번 = ++n;
      l.미수 = 총액 - 납입;   // 이 줄까지 남은 돈
    });
    return { lines: lines, 총액: 총액, 납입: 납입, 미수: 총액 - 납입 };
  }

  var Share = {
    settleRounds: settleRounds,
    settleLedger: settleLedger, splitSettleManual: splitSettleManual,
    extraMinutes: extraMinutes,
    extraFilmCode: extraFilmCode,
    extraPlan: extraPlan,
    extraFilmRow: extraFilmRow,
    filmKey: filmKey, placeLine: placeLine,
    parseFilmLabel: parseFilmLabel,
    parseFilmLabels: parseFilmLabels,
    filmSizeText: filmSizeText,
    normalizeFilmBox: normalizeFilmBox,
    filmBoxActive: filmBoxActive,
    filmBoxPut: filmBoxPut,
    filmBoxUse: filmBoxUse,
    filmBoxSetLength: filmBoxSetLength,
    filmBoxUndoUse: filmBoxUndoUse,
    filmBoxNote: filmBoxNote,
    filmBoxSearch: filmBoxSearch,
    choseong: choseong, nameInitial: nameInitial, nameMatch: nameMatch, staffFrequency: staffFrequency,
    busyElsewhere: busyElsewhere, staffPickGroups: staffPickGroups,
    filmOverlaps: filmOverlaps, filmOverlapsAhead: filmOverlapsAhead, filmOverlapText: filmOverlapText, siteShortName: siteShortName,
    filmBoard: filmBoard,
    filmBoardText: filmBoardText,
    dateFilms: dateFilms,
    filmOrderCount: filmOrderCount,
    filmSchedule: filmSchedule,
    filmScheduleText: filmScheduleText,
    filmStatus: filmStatus,
    filmOrderLog: filmOrderLog,
    filmOrderedBefore: filmOrderedBefore,
    WORKER_KEY: WORKER_KEY,
    sceneLink: sceneLink,
    workerLink: workerLink,
    choOf: choOf, nameMatch: nameMatch,
    DEFAULT_TASK_RULES: DEFAULT_TASK_RULES,
    normalizeTaskRules: normalizeTaskRules,
    autoTasks: autoTasks,
    filmVendors: filmVendors,
    vendorAddrText: vendorAddrText,
    vendorForSite: vendorForSite,
    stockNames: stockNames,
    isStockItem: isStockItem,
    stockLowNames: stockLowNames,
    setStockLow: setStockLow,
    taskTimeKey: taskTimeKey,
    taskGroups: taskGroups,
    normalizeHolds: normalizeHolds,
    normalizeIncome: normalizeIncome, incomeOfDay: incomeOfDay, incomeOfMonth: incomeOfMonth, incomeRunning: incomeRunning,
    manwon: manwon, parseManwon: parseManwon, wonText: wonText,
    heldOpen: heldOpen,
    ownerRows: ownerRows,
    siteAskItems: siteAskItems, isPrivateClient: isPrivateClient, privateCustomer: privateCustomer, privateDone: privateDone, privateMatch: privateMatch, sitesByPhone: sitesByPhone, PRIVATE_NAME: PRIVATE_NAME, PRIVATE_SOURCES: PRIVATE_SOURCES,
    ownerLine: ownerLine,
    buildRecruitText: buildRecruitText,
    dayPlanOf: dayPlanOf,
    recruitPickOf: recruitPickOf,
    recruitShort: recruitShort,
    selfHireLeft: selfHireLeft,
    dayNeedSum: dayNeedSum,
    LABOR_BUDGETS: LABOR_BUDGETS,
    laborBudgetOf: laborBudgetOf, quoteLaborOf: quoteLaborOf, profitRateOf: profitRateOf, laborPlan: laborPlan, PROFIT_RATE: PROFIT_RATE, workerLoads: workerLoads, isOwnerName: isOwnerName, ownerVirtualPay: ownerVirtualPay,
    laborPaySum: laborPaySum,
    teamSorted: teamSorted,
    recruitPlan: recruitPlan,
    recruitAskText: recruitAskText,
    recruitMulti: recruitMulti,
    dailyReport: dailyReport,
    TRIP_KINDS: TRIP_KINDS, TRIP_AUTO: TRIP_AUTO, normalizeTrip: normalizeTrip, normalizeTripSettings: normalizeTripSettings, tripLine: tripLine,
    reportItemDone: reportItemDone,
    filmVendorPatch: filmVendorPatch,
    workerInfoText: workerInfoText,
    workerNotices: workerNotices, filmPendingRows: filmPendingRows, filmLastVendor: filmLastVendor,
    pickupOf: pickupOf,
    pickupPatch: pickupPatch,
    reviewSms: reviewSms,
    HELLO_TEXT: HELLO_TEXT,
    helloList: helloList,
    helloText: helloText,
    dailyReportKakao: dailyReportKakao,
    parseTeamPaste: parseTeamPaste,
    mergeTeamPaste: mergeTeamPaste,
    personHistory: personHistory,
    itemKind: itemKind,
    workerExperience: workerExperience, workDurations: workDurations, timeTrend: timeTrend, timedKind: timedKind,
    normalizeEvals: normalizeEvals,
    askQuestion: askQuestion, askFormItems: askFormItems, ASK_KEYS: ASK_KEYS, fieldOpts: fieldOpts, fieldValue: fieldValue, DEFAULT_FIELD_OPTS: DEFAULT_FIELD_OPTS, askLink: askLink, askOn: askOn, toiletOpts: toiletOpts, DEFAULT_ASK_OPTS: DEFAULT_ASK_OPTS, ASK_LABEL: ASK_LABEL, askTarget: askTarget, askChoices: askChoices, askWho: askWho, clientKakaoRooms: clientKakaoRooms,
    DEFAULT_CHECKS: DEFAULT_CHECKS, normalizeChecks: normalizeChecks, checkText: checkText, checkAnswer: checkAnswer, checkSkipped: checkSkipped,
    DEFAULT_REVIEW_QUESTIONS: DEFAULT_REVIEW_QUESTIONS,
    DEFAULT_REVIEW_TAGS: DEFAULT_REVIEW_TAGS,
    REVIEW_TAG_MAX: REVIEW_TAG_MAX,
    normalizeReview: normalizeReview,
    reviewHasContent: reviewHasContent,
    reviewNeeded: reviewNeeded,
    reviewQuestionsOf: reviewQuestionsOf,
    collectReviews: collectReviews,
    FIELDS: FIELDS,
    linkUrl: linkUrl,
    FIELD_MAP: FIELD_MAP,
    DEFAULT_QUESTIONS: DEFAULT_QUESTIONS,
    COLOR_COUNT: COLOR_COUNT,
    TAB_COLORS: TAB_COLORS,
    tabColorOf: tabColorOf, clientGroups: clientGroups,
    PHOTO_MAX_BYTES: PHOTO_MAX_BYTES,
    PHOTO_MAX_DIM: PHOTO_MAX_DIM,
    PHOTO_MIN_DIM: PHOTO_MIN_DIM,
    PHOTO_THUMB_DIM: PHOTO_THUMB_DIM,
    PHOTO_THUMB_BYTES: PHOTO_THUMB_BYTES,
    PHOTO_CHUNK: PHOTO_CHUNK,
    splitChunks: splitChunks,
    joinChunks: joinChunks,
    dataUrlBytes: dataUrlBytes,
    isImageDataUrl: isImageDataUrl,
    fmtBytes: fmtBytes,
    isEmpty: isEmpty,
    titleLine: titleLine,
    navAddress: navAddress,
    HALVES: HALVES, HALF_START: HALF_START, halfOf: halfOf, halfRank: halfRank, halfPatch: halfPatch, shiftHalf: shiftHalf, dateHalves: dateHalves, splitDay: splitDay,
    filmOrderText: filmOrderText,
    filmOrderAsk: filmOrderAsk,
    filmOrderSms: filmOrderSms,
    filmOrderLines: filmOrderLines,
    FILM_QTYS: FILM_QTYS,
    filmOrderMessage: filmOrderMessage,
    phoneDigits: phoneDigits,
    telHref: telHref,
    smsHref: smsHref,
    isIosUA: isIosUA,
    newFilmRow: newFilmRow,
    shortDate: shortDate,
    buildQuestion: buildQuestion,
    buildShare: buildShare,
    handoverOf: handoverOf, handoverSite: handoverSite, handoverDates: handoverDates, handoverText: handoverText,
    sortSites: sortSites,
    nextColor: nextColor,
    mergeQueue: mergeQueue,
    isIsoDate: isIsoDate,
    todayIso: todayIso,
    addDays: addDays,
    shiftDays: shiftDays,
    daysOf: daysOf,
    groupByDate: groupByDate,
    dateCounts: dateCounts,
    autoRegion: autoRegion,
    regionOf: regionOf,
    calLabel: calLabel,
    dateRegions: dateRegions,
    siteSchedule: siteSchedule,
    scheduleSites: scheduleSites,
    findOverlaps: findOverlaps,
    readyCount: readyCount,
    isReady: isReady,
    staffLine: staffLine,
    staffShortLine: staffShortLine,
    MAX_NEED_STAFF: MAX_NEED_STAFF,
    needStaffOf: needStaffOf,
    staffStatus: staffStatus,
    staffTotal: staffTotal,
    staffTotalLabel: staffTotalLabel,
    dayStaffCount: dayStaffCount,
    staffCountLabel: staffCountLabel,
    DEFAULT_START_TIME: DEFAULT_START_TIME,
    DEFAULT_BARRIER: DEFAULT_BARRIER,
    FILM_STAGES: FILM_STAGES,
    isUrgent: isUrgent,
    filmStageOf: filmStageOf,
    filmOrderLate: filmOrderLate,
    SILICONE_COLORS: SILICONE_COLORS, SILICONE_DAYS: SILICONE_DAYS, siliconeOf: siliconeOf, siliconeName: siliconeName,
    siliconeLeft: siliconeLeft, siliconeLate: siliconeLate, siliconeShareLine: siliconeShareLine,
    dayDiff: dayDiff,
    datesLine: datesLine,
    workSummary: workSummary,
    monthGrid: monthGrid,
    monthGridFull: monthGridFull,
    dayLabel: dayLabel,
    holidayName: holidayName,
    isRedDay: isRedDay,
    personOf: personOf,
    noticeScopes: noticeScopes, noticeText: noticeText, smsGroupHref: smsGroupHref, noticeAtChoices: noticeAtChoices, noticeAtLabel: noticeAtLabel, localInputValue: localInputValue,
    BANKS: BANKS, payListOn: payListOn, tossSendHref: tossSendHref, payCopyText: payCopyText, normalizePaySent: normalizePaySent,
    payOf: payOf,
    PAY_MIN: PAY_MIN,
    PAY_MAX: PAY_MAX,
    mergePerson: mergePerson,
    PERSON_GRADES: PERSON_GRADES,
    contactKey: contactKey,
    clientContactsOf: clientContactsOf,
    serviceBizContact: serviceBizContact,
    visitsByPerson: visitsByPerson,
    buildWorkerContacts: buildWorkerContacts,
    buildCarList: buildCarList,
    buildClientContacts: buildClientContacts,
    servicesOf: servicesOf,
    serviceLabel: serviceLabel,
    dateServices: dateServices,
    dateStaff: dateStaff,
    upcomingServices: upcomingServices,
    waitingServices: waitingServices,
    openServiceCount: openServiceCount,
    buildServiceOrder: buildServiceOrder,
    buildServiceVisit: buildServiceVisit,
    buildServiceCars: buildServiceCars
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Share;
  else root.Share = Share;
})(typeof window !== 'undefined' ? window : this);
