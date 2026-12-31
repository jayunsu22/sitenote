/* 🎬 현장 영상 (2026-12-31 사장님: 현장별로 영상을 한곳에서 관리) — 영상 화면 #video/현장id(/단계) 와 #videos 모아보기.
   화면은 순서대로 넘기는 탭: 전체 · 1 소개 · 2 현장 · 3 전후 · 올리기 (2027-01-01 사장님이 목업 보고 고름). 적는 대로 저장.
   영상 순서는 사장님이 정한 그대로: 1 섬세한손길 소개 → 2 현장 소개·주의사항 → 3 핵심구역 전후, 전체 전후.
   값은 site.video 한 칸(현장과 함께 백업됨), 소개 글은 모든 현장이 같이 쓰는 settings.videoIntro.
   사진은 시공사진과 같은 서버(n8n photo-share → 에어테이블)에 올린다. 다만 코드는 따로(site.video.photoCode) —
   업체에 보내는 시공사진 링크에 영상용 사진이 섞이지 않게. 전·후 사진은 구역 이름('p1 전', 'all 후')으로 자리를 찾는다. 영상 파일은 사장님이 PC 에 따로 저장한다 (12/31).
   대본에는 현장명·동호수를 넣지 않는다 (유튜브에 나가는 글이라 지역만). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Video = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var STAGES = ['촬영 전', '촬영 중', '편집 중', '올림'];
  var SPOT_MAX = 5;
  var DEFAULT_INTRO = '안녕하세요, 섬세한손길입니다.\n저희는 필름을 붙이는 것만큼 주변과 잘 어울리는 마무리를 중요하게 생각합니다.\n도배, 바닥, 몰딩과 만나는 자리까지 깔끔하게 끝내는 것이 저희 목표입니다.';
  // 이미 마감된 곳 → 조심할 것 · 찍을 것
  var FINISHES = [
    { key: '도배', care: ['벽지에 본드가 묻지 않게 커버링을 설치합니다.', '도배가 찢기지 않게 조심합니다.'],
      before: { id: 'cover', label: '벽지에 커버링 설치하는 모습' }, after: { id: 'uncover', label: '커버링 떼는 모습 (벽지 멀쩡한 것까지)' } },
    { key: '바닥', care: ['바닥에 보양지를 깔아 본드가 떨어지는 것과 스크래치를 막습니다.'],
      before: { id: 'floor', label: '바닥에 보양지 까는 모습' } }
  ];
  function str(v) { return String(v == null ? '' : v).trim(); }
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }

  function normalize(raw) {
    var v = isObj(raw) ? raw : {}, done = {};
    if (isObj(v.done)) Object.keys(v.done).forEach(function (k) { if (v.done[k]) done[k] = 1; });
    var spots = (Array.isArray(v.spots) ? v.spots : []).filter(function (p) { return isObj(p) && p.id; }).map(function (p) {
      return { id: String(p.id), place: String(p.place || ''), how: String(p.how || '') };
    });
    if (!spots.length) spots = [{ id: 'p1', place: '', how: '' }, { id: 'p2', place: '', how: '' }];
    return {
      stage: Math.max(0, Math.min(STAGES.length - 1, Math.floor(Number(v.stage) || 0))),
      finishes: FINISHES.map(function (f) { return f.key; }).filter(function (k) { return Array.isArray(v.finishes) && v.finishes.indexOf(k) !== -1; }),
      work: String(v.work || ''), care: String(v.care || ''), url: String(v.url || ''), photoCode: /^[A-Z0-9]{10}$/.test(v.photoCode) ? v.photoCode : '', done: done, spots: spots
    };
  }
  function used(site) { return !!(site && isObj(site.video)); }
  function spotName(p, i) { return str(p.place) || '핵심구역 ' + (i + 1); }
  function finishesOf(v) { return FINISHES.filter(function (f) { return v.finishes.indexOf(f.key) !== -1; }); }

  // 찍을 것 — 영상 순서 1·2·3 단계별. before = 필름을 붙이면 다시 못 찍는 컷
  function shots(raw) {
    var v = normalize(raw), fs = finishesOf(v), two = [{ id: 'film', label: '필름 넘버 (롤 라벨)', before: true }], three = [];
    if (fs.length) two.push({ id: 'finished', label: '이미 마감된 곳 (' + fs.map(function (f) { return f.key; }).join('·') + ')', before: true });
    fs.forEach(function (f) { two.push(Object.assign({ before: true }, f.before)); });
    fs.forEach(function (f) { if (f.after) two.push(f.after); });
    v.spots.forEach(function (p, i) {
      var n = spotName(p, i);
      three.push({ id: p.id + ':before', label: n + ' 전', before: true }, { id: p.id + ':work', label: n + ' 작업 중' }, { id: p.id + ':after', label: n + ' 후' });
    });
    three.push({ id: 'all:before', label: '방 전체 전', before: true }, { id: 'all:after', label: '방 전체 후' });
    return [
      { step: 1, title: '섬세한손길 소개', list: [{ id: 'intro', label: '소개하는 모습' }] },
      { step: 2, title: '현장 소개 · 주의사항', list: two },
      { step: 3, title: '핵심구역 전후', list: three }
    ];
  }
  // 단계마다 { step, title, done, all, next } + 붙이기 전에 남은 것 { n, step }
  function summary(raw) {
    var v = normalize(raw), left = 0, first = 0;
    var steps = shots(v).map(function (g) {
      var rest = g.list.filter(function (x) { return !v.done[x.id]; }), b = rest.filter(function (x) { return x.before; }).length;
      if (b && !first) first = g.step;
      left += b;
      return { step: g.step, title: g.title, done: g.list.length - rest.length, all: g.list.length, next: rest.length ? rest[0].label : '' };
    });
    return { steps: steps, beforeLeft: left, beforeStep: first };
  }
  function progress(raw) {
    var v = normalize(raw), n = 0, all = 0;
    shots(v).forEach(function (g) { g.list.forEach(function (x) { all++; if (v.done[x.id]) n++; }); });
    return { done: n, all: all };
  }
  function filmLines(site) {
    return ((site && site.films) || []).filter(function (r) { return r && str(r.code); }).map(function (r) {
      return (str(r.place) ? str(r.place) + ': ' : '') + str(r.code);
    });
  }
  function careLines(raw) {
    var v = normalize(raw), out = [];
    finishesOf(v).forEach(function (f) { out = out.concat(f.care); });
    return out.concat(v.care.split('\n').map(str).filter(Boolean));
  }
  // 대본 — 사장님이 정한 1·2·3 순서. 빈 칸은 (적을 것) 으로 남겨 빠진 게 보이게
  function script(site, intro) {
    var v = normalize(site && site.video), region = str(site && site.calRegion).replace(/\s*\([^)]*\)\s*$/, '');
    var films = filmLines(site), care = careLines(v), out = [];
    out.push('1. 섬세한손길 소개', str(intro) || '(소개 글 적을 것)', '');
    out.push('2. 현장 소개 · 주의사항');
    if (region) out.push('지역: ' + region);
    out.push('작업내역: ' + (str(v.work) || '(적을 것)'));
    out.push('필름 넘버: ' + (films.length ? films.join(', ') : '(적을 것)'));
    if (v.finishes.length) out.push('이미 마감된 곳: ' + v.finishes.join(', '));
    care.forEach(function (c) { out.push('- ' + c); });
    out.push('', '3. 핵심구역 전후');
    v.spots.forEach(function (p, i) {
      out.push((i + 1) + ') ' + spotName(p, i), '   여기는 이렇게 마감했어요: ' + (str(p.how) || '(적을 것)'));
    });
    out.push('', '전체 전후 비교');
    return out.join('\n');
  }
  // 모아보기 — 영상을 시작한 현장만. 안 올린 것 먼저, 그 안에서는 최근 시공 순
  function collect(sites, stage) {
    return (sites || []).filter(used).map(function (s) { return { site: s, video: normalize(s.video), progress: progress(s.video) }; })
      .filter(function (x) { return stage == null || stage < 0 || x.video.stage === stage; })
      .sort(function (a, b) {
        var ua = a.video.stage === 3 ? 1 : 0, ub = b.video.stage === 3 ? 1 : 0;
        return ua - ub || String(b.site.date || '').localeCompare(String(a.site.date || ''));
      });
  }
  function linkOf(url) { return /^https?:\/\/[^\s"'<>]+$/i.test(str(url)) ? str(url) : ''; }

  function isYoutube(url) { return /^https?:\/\/((www|m)\.)?(youtube\.com|youtu\.be)\//i.test(str(url)); }
  // 카톡·유튜브에서 복사하면 앞뒤에 글이 붙어 오기도 한다 — 주소만 꺼낸다
  function pickUrl(t) { var m = /https?:\/\/[^\s"'<>]+/i.exec(str(t)); return m ? m[0] : str(t); }

  // ---------- 화면 ----------
  var d = null;   // app.js 가 넣어 주는 것: Store, Share, toast, copyText, modalConfirm, modalSheet, go, back, clientName, openFilm
  var TABS = [['전체', '한눈에'], ['1 소개'], ['2 현장'], ['3 전후'], ['올리기']];
  var cur = { id: '', step: 0 };   // 지금 보는 현장·단계
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function $(id) { return document.getElementById(id); }
  function get(id) { return normalize((d.Store.getSite(id) || {}).video); }
  function save(id, fn) { var v = get(id); fn(v); d.Store.updateSite(id, { video: v }); return v; }
  function introText() { var t = d.Store.state.settings.videoIntro; return typeof t === 'string' ? t : DEFAULT_INTRO; }
  function card(head, small) {
    var c = el('div', 'vd-card'); if (head) { var h = el('h3', '', head); if (small) h.appendChild(el('small', '', small)); c.appendChild(h); }
    return c;
  }
  function area(name, value, ph, rows, onInput) {
    var t = el('textarea'); t.rows = rows; t.value = value; t.placeholder = ph; t.setAttribute('aria-label', name); t.setAttribute('data-no-stamp', '');
    t.addEventListener('input', function () { onInput(t.value); });
    return t;
  }
  function setDone(id, key, on) {
    save(id, function (x) { if (on) x.done[key] = 1; else delete x.done[key]; if (on && x.stage === 0) x.stage = 1; });
    redraw();
  }
  // 단계를 옮길 때는 주소만 바꿔 끼운다 — 폰 뒤로가기 한 번이면 현장으로 돌아가게
  function goStep(n) { history.replaceState(null, '', '#video/' + cur.id + (n ? '/' + n : '')); cur.step = n; openSpot = ''; redraw(); window.scrollTo(0, 0); if (n === 3 || n === 4) opened(cur.id); }

  function drawHead() {
    var s = d.Store.getSite(cur.id), v = get(cur.id), sum = summary(v), p = progress(v);
    $('vdName').textContent = d.Share.titleLine(s);
    $('vdSum').textContent = '찍은 것 ' + p.done + '/' + p.all;
    var nav = $('vdNav'); nav.innerHTML = '';
    TABS.forEach(function (t, i) {
      var g = sum.steps[i - 1], full = g && g.done === g.all;
      var b = btn((i === cur.step ? 'on' : '') + (full ? ' done' : ''), t[0], function () { goStep(i); });
      if (i === cur.step) b.setAttribute('aria-current', 'page');
      b.appendChild(el('small', '', i === 0 ? t[1] : g ? (full ? '✓' : g.done + '/' + g.all) : STAGES[v.stage]));
      nav.appendChild(b);
    });
    $('vdPrev').hidden = !cur.step;
    $('vdNext').textContent = cur.step < 4 ? '다음: ' + TABS[cur.step + 1][0] : '전체 보기';
  }
  function redraw() {
    if (!cur.id || !d.Store.getSite(cur.id)) return;
    drawHead();
    var m = $('vdMain'); m.innerHTML = '';
    [drawAll, drawIntro, drawSite, drawSpots, drawUpload][cur.step](m, cur.id);
  }
  function drawAll(m, id) {
    var v = get(id), sum = summary(v);
    if (sum.beforeLeft) {
      var now = btn('vd-now', null, function () { goStep(sum.beforeStep); }), t = el('span');
      t.appendChild(el('b', '', '붙이기 전에 찍을 것 ' + sum.beforeLeft + '개')); t.appendChild(document.createTextNode('필름을 붙이면 다시 못 찍어요'));
      now.appendChild(t); now.appendChild(el('i', '', '›')); m.appendChild(now);
    }
    var c = el('div', 'vd-card list');
    var row = function (mark, name, state, sub, ok, step) {
      var b = btn('vd-step' + (ok ? ' ok' : ''), null, function () { goStep(step); });
      b.appendChild(el('i', '', mark)); b.appendChild(el('b', '', name)); b.appendChild(el('em', '', state)); b.appendChild(el('small', '', sub)); c.appendChild(b);
    };
    sum.steps.forEach(function (g) { row(g.step, g.title, g.done + '/' + g.all, g.next ? '다음: ' + g.next : '다 찍었어요', !g.next, g.step); });
    row('↑', '사진 · 유튜브 올리기', STAGES[v.stage], linkOf(v.url) ? '유튜브 주소 있음' : '유튜브 주소 아직 없음', !!linkOf(v.url), 4);
    m.appendChild(c);
    m.appendChild(btn('vd-ghost', '모든 현장 영상 보기', function () { d.go('#videos'); }));
  }
  function shotList(m, id, step) {
    var v = get(id), c = el('div', 'vd-card list'); c.appendChild(el('h3', '', '찍을 것'));
    shots(v)[step - 1].list.forEach(function (x) {
      var row = el('label', 'vd-shot'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!v.done[x.id];
      cb.onchange = function () { setDone(id, x.id, cb.checked); };
      row.appendChild(cb); row.appendChild(el('span', '', x.label));
      if (x.before && !v.done[x.id]) row.appendChild(el('u', '', '붙이기 전'));
      c.appendChild(row);
    });
    m.appendChild(c);
  }
  function drawIntro(m, id) {
    m.appendChild(el('h2', '', '1. 섬세한손길 소개'));
    var c = card('소개 글', '모든 현장 공통');
    c.appendChild(area('소개 글', introText(), '작업 방향, 목표, 철학', 7, function (t) { d.Store.setSettings({ videoIntro: t }); }));
    m.appendChild(c); shotList(m, id, 1);
  }
  function drawSite(m, id) {
    var s = d.Store.getSite(id), v = get(id), films = filmLines(s);
    m.appendChild(el('h2', '', '2. 현장 소개 · 주의사항'));
    var c = card('작업내역');
    c.appendChild(area('작업내역', v.work, '예: MDF 벽선반 4단과 뒷판 필름', 2, function (t) { save(id, function (x) { x.work = t; }); }));
    c.appendChild(el('h3', 'gap', '필름 넘버'));
    films.forEach(function (t) { c.appendChild(el('p', 'vd-film', t)); });
    c.appendChild(btn('vd-ghost', films.length ? '필름 탭에서 고치기' : '필름 탭에서 적기', function () { d.openFilm(id); }));
    m.appendChild(c);
    var f = card('이미 마감된 곳'), chips = el('div', 'vd-chips'), care = [];
    FINISHES.forEach(function (k) {
      var on = v.finishes.indexOf(k.key) !== -1;
      var b = btn(on ? 'on' : '', k.key, function () {
        save(id, function (x) { x.finishes = on ? x.finishes.filter(function (n) { return n !== k.key; }) : x.finishes.concat([k.key]); }); redraw();
      });
      b.setAttribute('aria-pressed', on); chips.appendChild(b); if (on) care = care.concat(k.care);
    });
    f.appendChild(chips);
    if (care.length) { var ul = el('ul'); care.forEach(function (t) { ul.appendChild(el('li', '', t)); }); f.appendChild(ul); }
    else f.appendChild(el('p', 'vd-hint', '누르면 주의사항과 찍을 것이 저절로 들어가요'));
    f.appendChild(el('h3', 'gap', '더 조심할 것'));
    f.appendChild(area('더 조심할 것', v.care, '한 줄에 하나씩', 2, function (t) { save(id, function (x) { x.care = t; }); }));
    m.appendChild(f); shotList(m, id, 2);
  }
  // [찍기]·[앨범] — 찍기는 카메라가 바로 열린다. 올리는 중에도 계속 찍을 수 있게 막지 않는다
  function shootRow(id, zone, more) {
    var r = el('div', 'vd-shoot');
    r.appendChild(btn('vd-ghost cam', more ? '더 찍기' : '찍기', function () { pickFiles(true, function (f) { upload(id, f, zone, true); }); }));
    r.appendChild(btn('vd-ghost', '앨범', function () { pickFiles(false, function (f) { upload(id, f, zone); }); }));
    return r;
  }
  function photoBtn(id, p, name) {
    var b = btn('pic', null, function () {
      var items = [{ label: '내려받기', value: 'get' }]; if (p.mine) items.push({ label: '지우기', cls: 'danger', value: 'del' });
      d.modalSheet(name, items).then(function (a) { if (a === 'get') download(id, p.id); else if (a === 'del') removePhoto(id, p); });
    });
    b.setAttribute('aria-label', name);
    var img = el('img'); img.src = p.작은 || p.url; img.alt = ''; img.loading = 'lazy'; b.appendChild(img);
    return b;
  }
  // 전·후 사진 자리 — 여러 장 넣을 수 있다 (2027-01-01 사장님). 마지막에 넣은 것을 크게, 나머지는 아래 작게
  function slot(id, key, when, name) {
    var zone = key + ' ' + when, list = ((media[id] || {}).list || []).filter(function (p) { return p.mine && p.구역 === zone; }), wait = waiting(id, zone);
    var col = el('div', 'vd-col'), last = list[list.length - 1], what = name + ' ' + when + ' 사진';
    var main = last ? photoBtn(id, last, what) : btn('', wait ? '' : when + ' 사진 찍기', function () { pickFiles(true, function (f) { upload(id, f, zone, true); }); });
    main.className += ' main';
    if (last) main.appendChild(el('span', '', when + (list.length > 1 ? ' ' + list.length + '장' : '')));
    if (wait) main.appendChild(el('em', '', '올리는 중 ' + wait + '장'));
    col.appendChild(main);
    col.appendChild(shootRow(id, zone, !!last));
    if (list.length > 1) {
      var more = el('div', 'vd-grid');
      list.slice(0, -1).reverse().forEach(function (p) { more.appendChild(photoBtn(id, p, what)); });
      col.appendChild(more);
    }
    return col;
  }
  /* 핵심구역은 제목만 보이고 누르면 바로 아래로 펼쳐진다 (2027-01-01 사장님). 한 번에 한 곳만 */
  var openSpot = '';
  function toggleSpot(pid) {
    openSpot = openSpot === pid ? '' : pid; redraw();
    var h = openSpot && $('vdSpot_' + openSpot);   // 위에 펼쳐진 곳이 접히면 자리가 밀리므로 누른 제목을 머리 바로 밑에
    if (h) window.scrollTo(0, Math.max(0, h.getBoundingClientRect().top + window.scrollY - document.querySelector('.vd-head').offsetHeight - 10));
  }
  function spotState(id, v, pid) {
    var keys = pid === 'all' ? ['before', 'after'] : ['before', 'work', 'after'], list = (media[id] || {}).list, out = [];
    if (list) ['전', '후'].forEach(function (w) { var n = list.filter(function (p) { return p.mine && p.구역 === pid + ' ' + w; }).length; out.push(w + ' 사진 ' + n); });
    out.push('영상 ' + keys.filter(function (k) { return v.done[pid + ':' + k]; }).length + '/' + keys.length);
    return out.join(' · ');
  }
  function drawSpots(m, id) {
    var v = get(id);
    m.appendChild(el('h2', '', '3. 핵심구역 전후'));
    if ((media[id] || {}).err) m.appendChild(btn('vd-ghost vd-err', '사진을 못 불러왔어요. 다시 받기', function () { loadPhotos(id); }));
    v.spots.concat([{ id: 'all', place: '방 전체' }]).forEach(function (p, i) {
      var all = p.id === 'all', name = all ? '방 전체' : spotName(p, i), box = el('div', 'vd-fold'), on = openSpot === p.id;
      var head = btn('vd-fold-h', null, function () { toggleSpot(p.id); }), nm = el('b', '', name);
      head.id = 'vdSpot_' + p.id; head.setAttribute('aria-expanded', on);
      head.appendChild(nm); head.appendChild(el('small', '', spotState(id, v, p.id))); head.appendChild(el('i')); box.appendChild(head); m.appendChild(box);
      if (!on) return;
      var c = el('div', 'vd-fold-b'); box.appendChild(c);
      if (!all) {
        var top = el('div', 'vd-top'), inp = el('input'); inp.type = 'text'; inp.value = p.place; inp.placeholder = '핵심구역 ' + (i + 1) + ' (예: 뒷판 끝과 벽지)'; inp.setAttribute('aria-label', '핵심구역 ' + (i + 1));
        inp.addEventListener('input', function () { save(id, function (x) { x.spots.forEach(function (q) { if (q.id === p.id) q.place = inp.value; }); }); nm.textContent = str(inp.value) || '핵심구역 ' + (i + 1); });
        top.appendChild(inp);
        if (v.spots.length > 1) top.appendChild(btn('vd-ghost', '빼기', function () { dropSpot(id, p.id, i); }));
        c.appendChild(top);
      }
      var ba = el('div', 'vd-ba'); ba.appendChild(slot(id, p.id, '전', name)); ba.appendChild(slot(id, p.id, '후', name)); c.appendChild(ba);
      c.appendChild(el('p', 'vd-hint', '영상 찍은 것 누르기'));
      var ck = el('div', 'vd-ck' + (all ? ' two' : ''));
      [['before', '전'], ['work', '작업 중'], ['after', '후']].forEach(function (k) {
        if (all && k[0] === 'work') return;
        var key = p.id + ':' + k[0], on = !!v.done[key], b = btn(on ? 'on' : '', (on ? '✓ ' : '') + k[1], function () { setDone(id, key, !on); });
        b.setAttribute('aria-pressed', on); ck.appendChild(b);
      });
      c.appendChild(ck);
      if (!all) c.appendChild(area(name + ' 마감 설명', p.how, '여기는 이렇게 마감했어요', 2, function (t) { save(id, function (x) { x.spots.forEach(function (q) { if (q.id === p.id) q.how = t; }); }); }));
    });
    if (v.spots.length < SPOT_MAX) m.appendChild(btn('vd-ghost', '＋ 핵심구역 추가', function () {
      var pid = 'p' + Date.now().toString(36);
      save(id, function (x) { x.spots.push({ id: pid, place: '', how: '' }); }); openSpot = ''; toggleSpot(pid);
    }));
  }
  function dropSpot(id, pid, i) {
    var x = get(id), p = x.spots.filter(function (q) { return q.id === pid; })[0]; if (!p) return;
    var go = function () {
      save(id, function (y) {
        y.spots = y.spots.filter(function (q) { return q.id !== pid; });
        Object.keys(y.done).forEach(function (k) { if (k.indexOf(pid + ':') === 0) delete y.done[k]; });
      }); redraw();
    };
    if (!str(p.place) && !str(p.how) && !Object.keys(x.done).some(function (k) { return k.indexOf(pid + ':') === 0; })) { go(); return; }
    d.modalConfirm('핵심구역 빼기', spotName(p, i) + '에 적은 글과 촬영 체크가 지워집니다. 사진은 올리기 탭에 남아요.', '빼기').then(function (ok) { if (ok) go(); });
  }
  function drawUpload(m, id) {
    var v = get(id), md = media[id] || {}, list = md.list || [];
    m.appendChild(el('h2', '', '사진 · 유튜브 올리기'));
    var c = card('편집할 때'), two = el('div', 'vd-two');
    two.appendChild(btn('vd-ghost', '대본 복사', function () { d.copyText(script(d.Store.getSite(id), introText()), '대본을 복사했어요'); }));
    var dn = btn('vd-ghost', busy ? busy : '사진 내려받기' + (list.length ? ' ' + list.length : ''), function () { download(id); }); dn.disabled = !!busy || !list.length;
    two.appendChild(dn); c.appendChild(two); m.appendChild(c);
    var g = card('진행'), chips = el('div', 'vd-chips');
    STAGES.forEach(function (t, i) {
      var b = btn(v.stage === i ? 'on' : '', t, function () { save(id, function (x) { x.stage = i; }); redraw(); }); b.setAttribute('aria-pressed', v.stage === i); chips.appendChild(b);
    });
    g.appendChild(chips); m.appendChild(g);
    var y = card('유튜브 주소'), u = el('input'); u.type = 'url'; u.value = v.url; u.placeholder = 'https://'; u.setAttribute('aria-label', '유튜브 주소'); u.setAttribute('data-no-voice', '');
    u.addEventListener('input', function () { save(id, function (x) { x.url = pickUrl(u.value); if (isYoutube(x.url)) x.stage = 3; }); });
    u.addEventListener('change', redraw);   // 유튜브 주소를 넣으면 '올림'
    y.appendChild(u);
    if (linkOf(v.url)) { var a = el('a', 'vd-ghost vd-link', '유튜브에서 보기'); a.href = linkOf(v.url); a.target = '_blank'; a.rel = 'noopener'; y.appendChild(a); }
    m.appendChild(y);
    var slots = {}; v.spots.concat([{ id: 'all' }]).forEach(function (p) { slots[p.id + ' 전'] = slots[p.id + ' 후'] = 1; });
    var rest = list.filter(function (p) { return !p.mine || !slots[p.구역]; });
    var o = card('그 밖의 사진', rest.length ? rest.length + '장' : '');
    if (md.err) o.appendChild(btn('vd-ghost vd-err', '사진을 못 불러왔어요. 다시 받기', function () { loadPhotos(id); }));
    if (rest.length) {
      var grid = el('div', 'vd-grid');
      rest.forEach(function (p) { grid.appendChild(photoBtn(id, p, p.mine ? '그 밖의 사진' : '시공사진에서 찍은 사진')); });
      o.appendChild(grid);
    }
    if (waiting(id, ETC)) o.appendChild(el('p', 'vd-hint', '올리는 중 ' + waiting(id, ETC) + '장'));
    o.appendChild(shootRow(id, ETC, false)); m.appendChild(o);
  }

  /* ---------- 사진 (2026-12-31 사장님: 편집하려면 내려받을 수 있어야) ---------- */
  var API = 'https://primary-production-a6fa.up.railway.app/webhook/';
  var ETC = '그 밖';
  var media = {};   // 현장id → { list, at, err, loading } — 사진 주소는 두어 시간 뒤 끊겨서 저장하지 않는다
  var busy = '';   // 내려받는 중 글
  var queue = Promise.resolve(), pend = {};   // 올릴 사진 줄 세우기 — '현장id 구역' → 남은 장수
  function waiting(id, zone) { return pend[id + ' ' + zone] || 0; }
  // 사진을 받아 오는 동안 글을 적고 있으면 다시 그리지 않는다 (커서·키보드가 사라짐)
  function redrawMedia(id) {
    if (cur.id !== id || $('viewVideo').hidden || cur.step < 3) return;
    var a = document.activeElement;
    if (a && $('vdMain').contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName)) { a.addEventListener('blur', function () { setTimeout(function () { redrawMedia(id); }, 250); }, { once: true }); return; }
    var y = window.scrollY; redraw(); window.scrollTo(0, y);
  }
  function pickFiles(camera, done) {
    var i = el('input'); i.type = 'file'; i.accept = 'image/*'; i.hidden = true; i.id = 'vdFile';
    if (camera) i.setAttribute('capture', 'environment'); else i.multiple = true;
    if ($('vdFile')) $('vdFile').remove();
    i.onchange = function () { var f = Array.prototype.slice.call(i.files); i.remove(); if (f.length) done(f); };
    document.body.appendChild(i); i.click();
  }
  function newCode() {
    var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = new Uint8Array(10); crypto.getRandomValues(r);
    return Array.prototype.map.call(r, function (n) { return a[n % a.length]; }).join('');
  }
  function fetchList(code) {
    if (!code) return Promise.resolve([]);
    return fetch(API + 'photo-share?code=' + encodeURIComponent(code) + '&_t=' + Date.now())
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (x) { return (x && x.사진) || []; });
  }
  // 영상용 사진 + 이미 찍어 둔 시공사진(업체 공유용, 여기서는 받기만)
  function loadPhotos(id) {
    var s = d.Store.getSite(id); if (!s) return Promise.resolve([]);
    var m = media[id] = media[id] || {}; m.loading = true;
    return Promise.all([fetchList(get(id).photoCode), fetchList(s.photoShare)]).then(function (r) {
      m.list = r[0].map(function (p) { return Object.assign({ mine: true }, p); }).concat(r[1]); m.at = Date.now(); m.err = false;
    }).catch(function () { m.err = true; }).then(function () { m.loading = false; redrawMedia(id); return m.list || []; });
  }
  // 사진이 보이는 단계(전후·올리기)를 열었을 때만 목록을 받는다
  function opened(id) {
    var s = d.Store.getSite(id), m = media[id];
    if (!s || (m && (m.loading || (m.at && Date.now() - m.at < 600000)))) return;
    if (get(id).photoCode || s.photoShare) loadPhotos(id);
  }
  function shrink(file) {   // 긴 변 1920px — 1080p 영상에 꽉 차는 크기
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = function () { URL.revokeObjectURL(u); no(new Error('사진을 읽지 못했습니다')); };
      img.src = u;
    });
  }
  function erase(photoId) {
    return fetch(API + 'photo-share-delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: photoId }) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); });
  }
  /* shot = 앱에서 바로 찍은 사진. 웹에서 연 카메라로 찍은 사진은 갤러리에 안 남을 수 있어서 원본을 폰(다운로드 폴더)에도 저장한다.
     올리기에 실패해도 원본은 폰에 남는다 */
  function upload(id, files, zone, shot) {
    var code = get(id).photoCode, fail = 0, key = id + ' ' + zone;
    if (!code) { code = newCode(); save(id, function (x) { x.photoCode = code; }); }
    var name = d.Share.titleLine(d.Store.getSite(id)) + ' (영상용)';
    if (shot) files.forEach(function (f) { saveBlob(f, shotName(zone, get(id).spots)); });
    pend[key] = (pend[key] || 0) + files.length; redrawMedia(id);
    files.forEach(function (f) {
      queue = queue.then(function () { return shrink(f); }).then(function (data) {
        return fetch(API + 'photo-share-upload', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 코드: code, 현장명: name, 구역: zone, 순서: Date.now(), 파일명: 'video_' + Date.now() + '.jpg', 이미지: data }) });
      }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); }).catch(function () { fail++; }).then(function () { pend[key]--; });
    });
    queue = queue.then(function () {
      d.toast(!fail ? '사진을 올렸어요' : shot ? '못 올렸어요. 사진은 폰 다운로드 폴더에 있으니 [앨범]으로 다시 올려 주세요' : fail + '장은 못 올렸어요. 인터넷을 확인하고 다시 올려 주세요');
      return loadPhotos(id);
    });
  }
  function shotName(zone, spots) {
    var t = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    return fileName({ mine: true, 구역: zone }, 0, d.Share.todayIso(), spots).replace(/_01\.jpg$/, '_' + p2(t.getHours()) + p2(t.getMinutes()) + p2(t.getSeconds()) + '.jpg');
  }
  function saveBlob(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  }
  // 파일 이름은 영문 — 크롬이 한글 이름을 'download' 로 바꾼다. 핵심구역은 spot1·spot2…, 방 전체는 all
  function fileName(p, i, iso, spots) {
    var n = String(i + 1), m = /^(\S+) (전|후)$/.exec(p.구역 || ''), k = m && p.mine ? (spots || []).map(function (q) { return q.id; }).indexOf(m[1]) : -1;
    var what = !p.mine ? 'site' : p.구역 === '붙이기 전' ? 'before' : p.구역 === '작업 중' ? 'work' : p.구역 === '끝난 뒤' ? 'after'
      : m && (k >= 0 || m[1] === 'all') ? (k >= 0 ? 'spot' + (k + 1) : 'all') + (m[2] === '전' ? '_1before' : '_2after') : 'etc';
    return 'video_' + String(iso || '').replace(/-/g, '').slice(2) + '_' + what + '_' + (n.length < 2 ? '0' + n : n) + '.jpg';
  }
  function download(id, picked) {
    if (busy) return;
    busy = '내려받는 중'; redrawMedia(id);
    var ok = 0, fail = 0, iso = (d.Store.getSite(id) || {}).date || d.Share.todayIso();
    // 사진 주소는 시간이 지나면 끊기므로 받기 직전에 목록을 새로 받는다
    loadPhotos(id).then(function (list) {
      if (media[id].err) throw new Error('list');
      var want = list.map(function (p, i) { return { p: p, i: i }; }).filter(function (x) { return !picked || x.p.id === picked; });
      return want.reduce(function (pr, x, n) {
        return pr.then(function () { busy = '내려받는 중 ' + (n + 1) + '/' + want.length; redrawMedia(id); return fetch(x.p.url); })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
          .then(function (b) { saveBlob(b, fileName(x.p, x.i, iso, get(id).spots)); ok++; return new Promise(function (go) { setTimeout(go, 450); }); })   // 몰리면 크롬이 일부를 버린다
          .catch(function () { fail++; });
      }, Promise.resolve());
    }).then(function () { d.toast(ok + '장 저장했어요 (다운로드 폴더)' + (fail ? ', ' + fail + '장은 실패' : '')); }, function () { d.toast('사진 목록을 못 받았어요. 잠시 뒤 다시 눌러 주세요'); })
      .then(function () { busy = ''; redrawMedia(id); });
  }
  function removePhoto(id, p) {
    d.modalConfirm('사진 지우기', '이 사진을 앱에서 지웁니다. 되돌릴 수 없어요.', '지우기').then(function (yes) {
      if (yes) erase(p.id).then(function () { d.toast('지웠어요'); return loadPhotos(id); }).catch(function () { d.toast('지우지 못했어요'); });
    });
  }
  function render(id, step) { cur = { id: id, step: step }; openSpot = ''; redraw(); if (step >= 3) opened(id); }
  function wire() {
    $('vdBack').onclick = function () { if (cur.step) goStep(0); else d.back(); };
    $('vdPrev').onclick = function () { goStep(Math.max(0, cur.step - 1)); };
    $('vdNext').onclick = function () { goStep((cur.step + 1) % 5); };
  }

  var stageFilter = -1;
  function renderList(body) {
    body.innerHTML = '';
    var all = collect(d.Store.state.sites, -1), chips = el('div', 'chips');
    ['전체'].concat(STAGES).forEach(function (t, k) {
      var i = k - 1, n = i < 0 ? all.length : all.filter(function (x) { return x.video.stage === i; }).length;
      chips.appendChild(btn('chip pick' + (stageFilter === i ? ' on' : ''), t + ' ' + n, function () { stageFilter = i; renderList(body); }));
    });
    body.appendChild(chips);
    var list = collect(d.Store.state.sites, stageFilter);
    if (!list.length) body.appendChild(el('div', 'empty-state', all.length ? '여기에 해당하는 영상이 없습니다.' : "아직 시작한 영상이 없습니다. 현장을 열고 '영상' 을 눌러 시작하세요."));
    list.forEach(function (x) {
      var s = x.site, card = el('div', 'vd-item');
      var b = btn('vd-open', null, function () { d.openSite(s.id); });
      b.appendChild(el('b', '', d.Share.titleLine(s)));
      b.appendChild(el('span', 'vd-sub', [d.clientName(s), s.date ? d.Share.shortDate(s.date) : '날짜 미정'].filter(Boolean).join(' · ')));
      b.appendChild(el('span', 'vd-state', STAGES[x.video.stage] + ' · 찍은 것 ' + x.progress.done + '/' + x.progress.all));
      var f = filmLines(s); if (f.length) b.appendChild(el('span', 'vd-sub', f.join(', ')));
      card.appendChild(b);
      var link = linkOf(x.video.url);
      if (link) { var a = el('a', 'btn-sm vd-yt', '유튜브에서 보기'); a.href = link; a.target = '_blank'; a.rel = 'noopener'; card.appendChild(a); }
      body.appendChild(card);
    });
  }

  return {
    STAGES: STAGES, DEFAULT_INTRO: DEFAULT_INTRO, normalize: normalize, used: used, shots: shots, summary: summary, progress: progress, script: script, careLines: careLines, collect: collect, linkOf: linkOf,
    isYoutube: isYoutube, pickUrl: pickUrl, fileName: fileName,
    init: function (deps) { d = deps; wire(); },
    render: render, renderList: renderList
  };
});
