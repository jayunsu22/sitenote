/* quote_link.js — 현장 ↔ 견적서 잇기 (2026-10-18)
   현장 머리줄의 [📄 견적서] 가 쓰는 조각들. 화면은 app.js 에 있고 여기는 계산·통신만 한다.
     - 견적서 받아오기: pro-quote?id=<견적코드> (발행된 견적서 한 장)
     - 내역 요약: 구역별 품목·수량·금액 (인원 몇 명 넣을지 가늠하는 용도)
     - 현장업무 품목 자동 체크: 견적 품목 → 현장관리자 품목명 짝짓기 → toggle_item_create
   짝짓기 규칙은 견적앱(songil/quote_to_site.js)과 같은 규칙을 옮겨 적은 것이다 —
   한쪽을 고치면 다른 쪽도 같이 고쳐야 한다. 순수 계산은 node 테스트: test/quote_link.test.js */
(function (root) {
  'use strict';

  var BASE = 'https://primary-production-a6fa.up.railway.app/webhook';
  var QUOTE_URL = BASE + '/pro-quote';
  var SAVE_URL = BASE + '/film-quality-save';
  var DETAIL_URL = BASE + '/film-quality-get-v2';
  var VIEW_URL = 'https://songil.netlify.app/q/';
  // 정산 견적서 (2026-11-12): songil.netlify.app/s/<코드>. 현장에 이을 때 코드 앞에 's:' 를 붙여 방문견적과 가른다
  var SETTLE_QUOTE_URL = BASE + '/settle-quote';
  var SETTLE_VIEW_URL = 'https://songil.netlify.app/s/';
  // 1분견적 (2026-12-03): 카드에 뜨는 번호 '1130가172838' 로도 잇는다. 현장에는 '1:' 를 붙여 둔다.
  // 1분견적은 공개 견적서 주소가 없어 서버(견적요청 표)에 저장된 내역을 quick-quote 로 받는다
  var QUICK_QUOTE_URL = BASE + '/quick-quote';

  function str(v) { return String(v == null ? '' : v).trim(); }

  // ---------- 견적코드 ----------
  // 'AB12CD34' · '/q/AB12CD34' · 'https://songil.netlify.app/q/AB12CD34?x=1' 다 받는다
  // 정산 견적서는 '/s/AB12' 주소 또는 's:AB12' → 's:AB12'
  function 코드뽑기(값) {
    var v = str(값);
    if (!v) return '';
    var s = /\/s\/([A-Za-z0-9_-]+)/.exec(v) || /^s:([A-Za-z0-9_-]+)$/.exec(v);
    if (s) return 's:' + s[1];
    var q1 = /^(?:1:)?(\d{4})\s*([가-힣])\s*(\d{6})$/.exec(v);
    if (q1) return '1:' + q1[1] + q1[2] + q1[3];
    var m = /\/q\/([A-Za-z0-9_-]+)/.exec(v);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]+$/.test(v) ? v : '';
  }
  function is정산(code) { return /^s:/.test(str(code)); }
  function is1분(code) { return /^1:/.test(str(code)); }
  // 1분견적도 방문견적 견적서 화면(/q/<번호>)으로 연다 (12/03) — 한글이라 주소에 넣을 때 인코딩
  function 보기주소(code) {
    var c = str(code);
    return is1분(c) ? VIEW_URL + encodeURIComponent(c.slice(2)) : is정산(c) ? SETTLE_VIEW_URL + c.slice(2) : VIEW_URL + c;
  }
  function 짧은주소(code) { var c = str(code); return is1분(c) ? '1분견적 ' + c.slice(2) : is정산(c) ? '/s/' + c.slice(2) : '/q/' + c; }

  /* 정산 견적서(settle-quote 응답) → 방문견적과 같은 꼴 { 현장명, 총액, 발행일시, 라인들:[{구역,품목명,수량,단위,표시금액}] }.
     품목 견적: 품목마다 금액. 품수 견적: 인건비(품수) · 자재별 금액 + 품목 이름(금액 0).
     부가 항목·고객청구 추가작업·미수금도 줄로. 업체청구 추가작업은 고객 합계 밖이라 뺀다 */
  function 정산견적변환(d) {
    var s = (d && d.스냅샷) || {};
    var 줄 = [];
    var 넣기 = function (구역, 품목명, 수량, 단위, 금액) {
      줄.push({ 구역: 구역, 품목명: 품목명, 수량: 수량 == null ? '' : 수량, 단위: 단위 || '', 표시금액: Math.round(Number(금액) || 0) });
    };
    var 범위 = function (p) { return p.시공범위 && p.시공범위 !== '문+틀 양쪽면 시공' ? ' (' + p.시공범위 + ')' : ''; };
    if (s.방식 === '품목') {
      (s.시공품목 || []).forEach(function (p) {
        var n = Number(p.개수) || 1;
        넣기(str(p.구역) || '기타', str(p.품목명) + 범위(p), n > 1 ? n : '', n > 1 ? '개' : '', p.금액);
        // 정산 품목마다 인건비가 따로 저장돼 있다 (11/13 — 166만→132만 고침)
        if (p.인건비 != null && isFinite(Number(p.인건비))) 줄[줄.length - 1].품목인건비 = Math.round(Number(p.인건비));
      });
    } else {
      var 인 = s.인건비 || {};
      if (Number(인.품수) || Number(인.금액)) 넣기('인건비', '시공 인건비', Number(인.품수) || '', '품', 인.금액);
    }
    (s.자재소계 || []).forEach(function (r) { 넣기('자재비', str(r.자재명), Number(r.소모량합) || '', 'm', r.금액); });
    (s.품목 || []).forEach(function (p) {
      if (p.종류 === '금액') { 넣기('직접 추가', str(p.품목명), '', '', p.금액); return; }
      if (s.방식 === '품목') return;   // 품목 견적의 필름 추가 줄은 위 자재비에 이미 들어 있다
      넣기(str(p.구역) || '기타', str(p.품목명) + 범위(p), Number(p.소모량) || '', 'm', 0);
    });
    (s.부가 || []).forEach(function (e) { 넣기('부가 항목', str(e.항목명) + (e.비고 ? ' (' + e.비고 + ')' : ''), '', '', e.금액); });
    (s.추가작업 || []).forEach(function (a) {
      if ((a.청구 || '고객청구') !== '고객청구') return;
      넣기('추가 작업', str(a.품목명) + (a.구분 ? ' (' + a.구분 + ')' : ''), '', '', a.금액);
    });
    (s.미수금 || []).forEach(function (m) { 넣기('미수금', str(m.현장명), '', '', m.금액); });
    // 💰 인건비 (2026-11-13): 품수 견적은 '시공 인건비' 줄이 인건비, 자재비·부가·추가·미수금은 인건비 아님.
    // 품목 견적은 품목 금액에서 자재비만큼 같은 비율로 뺀 나머지를 인건비로 본다 (기사별 일감·페이 예산)
    var 품목합 = 0, 자재합 = 0;
    줄.forEach(function (l) { if (l.구역 === '자재비') 자재합 += l.표시금액; else if (s.방식 === '품목' && ['직접 추가', '부가 항목', '추가 작업', '미수금'].indexOf(l.구역) < 0) 품목합 += l.표시금액; });
    // 품목에 인건비가 없으면 견적서 합계의 인건비 ÷ 품목 합 비율, 그것도 없으면 자재비 줄만큼 뺀 비율
    var 합인 = Number((s.합계 || {}).인건비);
    var 인건비율 = 품목합 > 0 ? (isFinite(합인) && 합인 > 0 ? Math.min(1, 합인 / 품목합) : Math.max(0, 1 - 자재합 / 품목합)) : 0;
    줄.forEach(function (l) {
      if (l.구역 === '인건비') l.인건비표시금액 = l.표시금액;
      else if (s.방식 === '품목' && ['자재비', '직접 추가', '부가 항목', '추가 작업', '미수금'].indexOf(l.구역) < 0) l.인건비표시금액 = l.품목인건비 != null ? l.품목인건비 : Math.round(l.표시금액 * 인건비율);
      else l.인건비표시금액 = 0;
      delete l.품목인건비;
    });
    return { 견적코드: str(d && d.견적코드), 현장명: str(d && d.현장명), 평형: '', 정산: true,
      총액: Math.round(Number(d && d.총액 != null ? d.총액 : (s.합계 || {}).총액) || 0),
      발행일시: str(d && d.발행일시), 라인들: 줄 };
  }

  // ---------- 견적 내역 ----------
  // 발행된 견적서의 라인들 → 화면에 그릴 구역별 묶음. 금액은 표시금액(조정까지 반영된 값)
  function 구역별(라인들) {
    var 순서 = [], 묶음 = {};
    (라인들 || []).forEach(function (l) {
      if (!l) return;
      var z = str(l.구역) || '기타';
      if (!묶음[z]) { 묶음[z] = []; 순서.push(z); }
      묶음[z].push({
        품목명: str(l.품목명),
        수량: l.수량 === 0 || l.수량 ? str(l.수량) : '',
        단위: str(l.단위),
        금액: Math.round(l.표시금액 || l.라인금액 || l.직접금액 || 0)
      });
    });
    return 순서.map(function (z) {
      var 줄 = 묶음[z];
      return { 구역: z, 줄: 줄, 합: 줄.reduce(function (s, x) { return s + x.금액; }, 0) };
    });
  }
  function 요약(견적) {
    var 라인 = (견적 && 견적.라인들) || [];
    return {
      현장명: str(견적 && 견적.현장명),
      평형: str(견적 && 견적.평형),
      총액: Math.round((견적 && 견적.총액) || 0),
      줄수: 라인.length,
      발행일시: str(견적 && (견적.발행일시 || 견적.생성일시))
    };
  }

  // ---------- 견적 품목 → 현장관리자 품목명 (견적앱 quote_to_site.js 와 같은 규칙) ----------
  var 몰딩류 = ['몰딩', '크라운몰딩', '걸레받이'];
  function 앞머리(구역) {
    if (구역 === '세탁실') return '거실세탁실';
    if (구역 === '실외기실') return '거실실외기실';
    return 구역;
  }
  function 기본이름(품목명) { return str(품목명).split(' (')[0].trim(); }
  function 몰딩구역(방수) {
    var n = Math.max(1, Math.min(5, parseInt(방수, 10) || 3));
    var out = ['거실', '주방', '현관', '방1'];
    for (var i = 2; i <= n; i++) out.push('방' + i);
    return out;
  }
  /* 🔗 짝 기억 (2026-11-13 사장님: 짝 없는 견적 품목은 관리자 앱 배정 화면에서 현장업무 품목을 골라 맞춘다).
     '구역|기본이름' → 현장업무 품목. 이 폰(jayunsu22.github.io — 일정 앱·관리자 앱 같이)에 기억 */
  var ALIAS_KEY = 'quoteItemAlias';
  function 짝기억() {
    try { return (typeof localStorage !== 'undefined' && JSON.parse(localStorage.getItem(ALIAS_KEY) || '{}')) || {}; } catch (e) { return {}; }
  }
  function 짝기억찾기(구역, 품목명) { return 짝기억()[str(구역) + '|' + 기본이름(품목명)] || ''; }
  function 짝기억저장(구역, 품목명, 현장품목) {
    try {
      var m = 짝기억(), k = str(구역) + '|' + 기본이름(품목명);
      if (현장품목) m[k] = 현장품목; else delete m[k];
      localStorage.setItem(ALIAS_KEY, JSON.stringify(m));
      return true;
    } catch (e) { return false; }
  }
  function 후보(구역, 품목명, 방수) {
    var 이름 = 기본이름(품목명);
    var P = 앞머리(구역);
    var 기억 = 짝기억찾기(구역, 품목명);
    if (기억) return { 후보: [기억] };
    if (몰딩류.indexOf(이름) >= 0) {
      var 끝 = 이름 === '걸레받이' ? '걸레받이' : '몰딩';
      if (구역 === '전체공통') return { 묶음: 몰딩구역(방수).map(function (z) { return z + 끝; }) };
      return { 후보: [P + 끝] };
    }
    if (이름 === '방문' || 이름 === '문짝' || 이름 === '문틀') return { 후보: [P + '문+틀', P + '문'] };
    if (이름 === '샤시1' || 이름 === '샤시2') return { 후보: [P + 이름, P + '샤시'] };
    if (/^(붙박이장|수납장)/.test(이름)) return { 후보: [P + '수납장'] };
    if (이름 === '등박스') return { 후보: [P + '등박스'] };
    if (이름 === '화장실문' || 이름 === '화장실 문짝') return { 후보: [P + '화장실문+틀', P + '화장실문'] };
    if (이름 === '화장대') return { 후보: ['화장대'] };
    if (이름 === '거실베란다 통로문' || 이름 === '베란다 중문') return { 후보: ['거실베란다문'] };
    if (이름 === '아치') return { 후보: [P + '아치문틀'] };
    if (이름 === '아트월') return { 후보: ['아트월'] };
    if (이름 === '가벽') return { 후보: 구역 === '거실' ? ['가벽', '거실가벽'] : [P + '가벽'] };
    if (/^신발장(틀|문짝)$/.test(이름)) return { 후보: ['신발장1'] };
    if (/^싱크대/.test(이름)) return { 후보: ['싱크대'] };
    if (/^냉장고장/.test(이름)) return { 후보: ['냉장고장'] };
    if (이름 === '세탁실문') return { 후보: ['거실세탁실문'] };
    if (이름 === '실외기실문') return { 후보: ['거실실외기실문'] };
    if (/^중문/.test(이름) && 구역 === '현관') return { 후보: ['현관중문'] };
    if (이름 === '신발장1' || 이름 === '신발장2' || 이름 === '현관문') return { 후보: [이름] };
    // 정산 견적은 품목명이 이미 현장업무 이름(방1문+틀) — 구역을 또 붙이면 '방1방1문+틀' 이 돼 짝을 못 찾았다 (11/13)
    var 붙인 = 이름.replace(/\s+/g, '');
    return { 후보: P && 붙인.indexOf(P) === 0 ? [붙인, P + 붙인] : [P + 붙인] };
  }
  // 라인들 → [{구역, 품목명}] (금액 0 짜리도 시공은 하므로 뺄 이유가 없다)
  function 견적품목들(라인들) {
    var out = [];
    (라인들 || []).forEach(function (l) {
      if (!l) return;
      var z = str(l.구역), n = str(l.품목명);
      if (z && n) out.push({ 구역: z, 품목명: n });
    });
    return out;
  }
  // 방이 몇 개인 집인지는 견적 구역에서 읽는다 (전체공통 몰딩을 방마다 나눠 체크할 때 쓴다)
  function 방수추정(라인들) {
    var n = 0;
    (라인들 || []).forEach(function (l) {
      var m = /^방([1-5])/.exec(str(l && l.구역));
      if (m) n = Math.max(n, +m[1]);
    });
    return n || 3;
  }
  function 짝짓기(견적품목, 방수, 현장품목명들) {
    var 있음 = {};
    (현장품목명들 || []).forEach(function (n) { if (n) 있음[n] = true; });
    var 짝 = [], 짝없음 = [], 넣은품목 = {}, 넣은없음 = {};
    (견적품목 || []).forEach(function (q) {
      var h = 후보(q.구역, q.품목명, 방수);
      var 찾은 = [];
      if (h.묶음) {
        찾은 = h.묶음.filter(function (n) { return 있음[n]; });
      } else {
        for (var i = 0; i < h.후보.length; i++) { if (있음[h.후보[i]]) { 찾은 = [h.후보[i]]; break; } }
      }
      if (!찾은.length) {
        var k = q.구역 + '|' + q.품목명;
        if (!넣은없음[k]) { 넣은없음[k] = true; 짝없음.push({ 구역: q.구역, 견적품목: q.품목명 }); }
        return;
      }
      찾은.forEach(function (n) {
        if (넣은품목[n]) return;
        넣은품목[n] = true;
        짝.push({ 구역: q.구역, 견적품목: q.품목명, 현장품목: n });
      });
    });
    return { 짝: 짝, 짝없음: 짝없음 };
  }

  /* 💰 품목 값 (2026-11-13 사장님: 기사가 오늘 한 일의 값 = 품목 인건비, 밑작업 ⅓ · 시공 ⅔).
     견적서 줄의 인건비(인건비표시금액 × 깎은 비율)를 현장업무 품목으로 옮긴다 — 품목맞추기와 같은 짝(후보).
     한 줄이 여러 품목(전체공통 몰딩 → 방마다)이면 똑같이 나누고, 여러 줄이 한 품목이면 더한다. 원 단위.
     돌려주는 값: { 값: { 현장품목: 원 }, 짝없음: [{ 구역, 견적품목, 원 }] } */
  // picks = { '구역|기본이름': 현장품목 } — 이 견적서에서 사장님이 직접 고른 짝 (11/14 '현관문 → 현관방화문' 처럼 애매할 때). 규칙·기억보다 먼저.
  // 돌려주는 값에 줄짝: [{ 구역, 견적품목, 원, 현장품목들, key, 방식: 'pick'|'alias'|'rule' }] (짝 찾은 줄만)
  function 품목값(라인들, 현장품목명들, factor, picks) {
    var 있음 = {}, 값 = {}, 짝없음 = [], 줄짝 = [], f = factor > 0 ? factor : 1, 방수 = 방수추정(라인들);
    (현장품목명들 || []).forEach(function (n) { if (n) 있음[n] = true; });
    (라인들 || []).forEach(function (l) {
      if (!l) return;
      var w = l.인건비표시금액 != null ? Number(l.인건비표시금액) : l.인건비금액 != null ? Number(l.인건비금액) : NaN;
      if (!(w > 0)) return;
      w = w * f;
      var key = str(l.구역) + '|' + 기본이름(l.품목명), 고른 = picks && picks[key], 방식 = 'rule';
      var h = 고른 && 있음[고른] ? { 후보: [고른] } : 후보(str(l.구역), str(l.품목명), 방수), 찾은 = [];
      if (고른 && 있음[고른]) 방식 = 'pick'; else if (짝기억찾기(l.구역, l.품목명)) 방식 = 'alias';
      if (h.묶음) 찾은 = h.묶음.filter(function (n) { return 있음[n]; });
      else for (var i = 0; i < h.후보.length; i++) { if (있음[h.후보[i]]) { 찾은 = [h.후보[i]]; break; } }
      if (!찾은.length) { 짝없음.push({ 구역: str(l.구역), 견적품목: str(l.품목명), 원: Math.round(w) }); return; }
      찾은.forEach(function (n) { 값[n] = (값[n] || 0) + w / 찾은.length; });
      줄짝.push({ 구역: str(l.구역), 견적품목: str(l.품목명), 원: Math.round(w), 현장품목들: 찾은, key: key, 방식: 방식 });
    });
    Object.keys(값).forEach(function (k) { 값[k] = Math.round(값[k]); });
    return { 값: 값, 짝없음: 짝없음, 줄짝: 줄짝 };
  }

  // ---------- 통신 (fetchFn 주입) ----------
  var TIMEOUT_MS = 15000;
  function request(deps, url, opt) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS) : null;
    var o = Object.assign({}, opt || {});
    if (ctrl) o.signal = ctrl.signal;
    return Promise.resolve(deps.fetchFn(url, o)).then(function (res) {
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res;
    }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  function 견적받기(code, deps) {
    var c = 코드뽑기(code);
    if (!c) return Promise.reject(new Error('견적코드가 없습니다'));
    if (is1분(c)) {
      return request(deps, QUICK_QUOTE_URL + '?id=' + encodeURIComponent(c.slice(2)), { method: 'GET', cache: 'no-store' })
        .then(function (res) { return res.json(); }, function (e) {
          throw /HTTP 404/.test(e && e.message) ? new Error('1분견적을 찾지 못했습니다') : e;
        })
        .then(function (j) {
          if (Array.isArray(j)) j = j[0];
          if (!j || j.error) throw new Error('1분견적을 찾지 못했습니다');
          j.일분 = true;
          return j;
        });
    }
    if (is정산(c)) {
      return request(deps, SETTLE_QUOTE_URL + '?id=' + encodeURIComponent(c.slice(2)), { method: 'GET', cache: 'no-store' })
        .then(function (res) { return res.json(); })
        .then(function (j) {
          if (Array.isArray(j)) j = j[0];
          if (!j || j.error) throw new Error('정산 견적서를 찾지 못했습니다');
          return 정산견적변환(j);
        });
    }
    return request(deps, QUOTE_URL + '?id=' + encodeURIComponent(c), { method: 'GET', cache: 'no-store' })
      .then(function (res) { return res.json(); })
      .then(function (j) {
        if (Array.isArray(j)) j = j[0];
        if (!j || j.error) throw new Error('견적서를 찾지 못했습니다');
        return j;
      });
  }
  function 현장상세받기(adminId, deps) {
    return request(deps, DETAIL_URL + '?code=' + encodeURIComponent(adminId) + '&_t=' + Date.now(), { method: 'GET', cache: 'no-store' })
      .then(function (res) { return res.json(); })
      .then(function (d) { return Array.isArray(d) ? (d[0] || {}) : (d || {}); });
  }
  /* 견적서대로 현장업무 품목을 켠다.
     돌려주는 값: { 켠것, 이미, 짝없음, 실패 } — 이미 켜진 품목은 건드리지 않는다(실수로 꺼지지 않게) */
  function 품목맞추기(adminId, code, deps) {
    // 정산 견적서는 현장업무 품목으로 만든 견적이라 다시 켤 품목이 없다
    if (is정산(코드뽑기(code))) return Promise.resolve({ 켠것: [], 이미: [], 짝없음: [], 실패: [], 정산: true });
    var 견적;
    return 견적받기(code, deps).then(function (q) {
      견적 = q;
      return 현장상세받기(adminId, deps);
    }).then(function (d) {
      var 현장품목 = ((d && d.masterItems) || []).map(function (m) { return str(m && m.품목명); }).filter(Boolean);
      var 이미맵 = {};
      ((d && d.activeItems) || []).forEach(function (n) { 이미맵[str(n)] = true; });
      var r = 짝짓기(견적품목들(견적.라인들), 방수추정(견적.라인들), 현장품목);
      var 새것 = r.짝.filter(function (x) { return !이미맵[x.현장품목]; });
      var 이미 = r.짝.filter(function (x) { return 이미맵[x.현장품목]; });
      var 켠것 = [], 실패 = [];
      var 하나씩 = function (i) {
        if (i >= 새것.length) return Promise.resolve();
        var 이름 = 새것[i].현장품목;
        return request(deps, SAVE_URL, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'toggle_item_create', projectCode: adminId, itemName: 이름 })
        }).then(function () { 켠것.push(이름); }, function () { 실패.push(이름); })
          .then(function () { return 하나씩(i + 1); });
      };
      return 하나씩(0).then(function () {
        return { 켠것: 켠것, 이미: 이미.map(function (x) { return x.현장품목; }), 짝없음: r.짝없음, 실패: 실패 };
      });
    });
  }

  // 견적 메모 (2026-12-11): 견적서 한 장에 메모 하나. 나만(기본) / 업체도.
  // pro-quote-memo 는 사장님 열쇠 전용 (owner-key.js 가 x-owner-key 를 붙인다). 메모를 안 보내면 읽기만 한다
  var MEMO_URL = BASE + '/pro-quote-memo';
  function 메모주고받기(code, deps, 보낼) {
    var c = 코드뽑기(code);
    if (!c || is정산(c) || is1분(c)) return Promise.reject(new Error('이 견적서는 메모를 달 수 없습니다'));
    return request(deps, MEMO_URL, { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Object.assign({ code: c }, 보낼 || {})) })
      .then(function (res) { return res.json(); })
      .then(function (j) {
        if (!j || j.error) throw new Error('견적서를 찾지 못했습니다');
        return { 메모: str(j.메모), 나만: j.나만 !== false };
      });
  }
  function 메모받기(code, deps) { return 메모주고받기(code, deps); }
  function 메모저장(code, 메모, 나만, deps) { return 메모주고받기(code, deps, { 메모: String(메모 || ''), 나만: !!나만 }); }

  var QuoteLink = {
    QUOTE_URL: QUOTE_URL, SAVE_URL: SAVE_URL, DETAIL_URL: DETAIL_URL,
    코드뽑기: 코드뽑기, 보기주소: 보기주소, 짝기억찾기: 짝기억찾기, 짝기억저장: 짝기억저장, 짝기억목록: 짝기억, 짧은주소: 짧은주소, is정산: is정산, is1분: is1분, 정산견적변환: 정산견적변환,
    구역별: 구역별, 요약: 요약,
    후보: 후보, 견적품목들: 견적품목들, 방수추정: 방수추정, 짝짓기: 짝짓기,
    견적받기: 견적받기, 현장상세받기: 현장상세받기, 품목맞추기: 품목맞추기, 품목값: 품목값,
    메모받기: 메모받기, 메모저장: 메모저장
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = QuoteLink;
  else root.QuoteLink = QuoteLink;
})(typeof window !== 'undefined' ? window : this);
