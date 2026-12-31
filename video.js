/* 🎬 현장 영상 (2026-12-31 사장님: 현장별로 영상을 한곳에서 관리) — 현장 화면 '영상' 탭과 #videos 모아보기.
   영상 순서는 사장님이 정한 그대로: 1 섬세한손길 소개 → 2 현장 소개·주의사항 → 3 핵심구역 전후, 전체 전후.
   값은 site.video 한 칸(현장과 함께 백업됨), 소개 글은 모든 현장이 같이 쓰는 settings.videoIntro.
   사진은 시공사진과 같은 서버(n8n photo-share → 에어테이블)에 올린다. 다만 코드는 따로(site.video.photoCode) —
   업체에 보내는 시공사진 링크에 영상용 사진이 섞이지 않게. 영상 파일은 사장님이 PC 에 따로 저장한다 (12/31).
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

  // 찍을 것 — 현장에서 찍는 시간 순서
  function shots(raw) {
    var v = normalize(raw), fs = finishesOf(v), before = [], during = [], after = [];
    before.push({ id: 'all:before', label: '전체 모습' });
    v.spots.forEach(function (p, i) {
      before.push({ id: p.id + ':before', label: spotName(p, i) + ' 가까이' });
      during.push({ id: p.id + ':work', label: spotName(p, i) + ' 마감하는 모습' });
    });
    before.push({ id: 'film', label: '필름 넘버 (롤 라벨)' });
    if (fs.length) before.push({ id: 'finished', label: '이미 마감된 곳 (' + fs.map(function (f) { return f.key; }).join('·') + ')' });
    fs.forEach(function (f) {
      before.push(f.before);
      if (f.after) after.push(f.after);
    });
    v.spots.forEach(function (p, i) { after.push({ id: p.id + ':after', label: spotName(p, i) + ' 가까이' }); });
    after.push({ id: 'all:after', label: '전체 모습' });
    return [
      { key: 'before', title: '필름 붙이기 전', hint: '지나면 다시 못 찍어요', list: before },
      { key: 'during', title: '작업 중', hint: '', list: during },
      { key: 'after', title: '끝난 뒤', hint: '처음과 같은 자리에서', list: after },
      { key: 'any', title: '아무 때나', hint: '한 번 찍어 두면 다음 현장에도 써요', list: [{ id: 'intro', label: '섬세한손길 소개' }] }
    ];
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
  var d = null;   // app.js 가 넣어 주는 것: Store, Share, toast, copyText, modalConfirm, go, openTab, clientName
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function get(id) { return normalize((d.Store.getSite(id) || {}).video); }
  function save(id, fn) { var v = get(id); fn(v); d.Store.updateSite(id, { video: v }); return v; }
  function title(box, text, sum) {
    box.innerHTML = '';
    var h = el('h3', 'sec-title', text); h.appendChild(el('span', 'part-sum', sum || '')); box.appendChild(h);
  }
  function area(label, value, ph, rows, onInput) {
    var w = el('label', 'vd-field'); w.appendChild(el('span', 'vd-label', label));
    var t = el('textarea'); t.rows = rows; t.value = value; t.placeholder = ph; t.setAttribute('data-no-stamp', '');
    t.addEventListener('input', function () { onInput(t.value); });
    w.appendChild(t); return w;
  }
  function introText() { var t = d.Store.state.settings.videoIntro; return typeof t === 'string' ? t : DEFAULT_INTRO; }

  function drawShots(box, id) {
    var v = get(id), p = progress(v);
    title(box, '찍을 것', p.done + '/' + p.all);
    box.appendChild(el('div', 'vd-label vd-pad', '이미 마감된 곳'));
    var chips = el('div', 'vd-chips');
    FINISHES.forEach(function (f) {
      var on = v.finishes.indexOf(f.key) !== -1;
      var b = btn('chip pick' + (on ? ' on' : ''), f.key, function () {
        save(id, function (x) { x.finishes = on ? x.finishes.filter(function (k) { return k !== f.key; }) : x.finishes.concat([f.key]); });
        drawShots(box, id); drawSite(document.getElementById('vdSite'), id);
      });
      b.setAttribute('aria-pressed', on); chips.appendChild(b);
    });
    box.appendChild(chips);
    shots(v).forEach(function (g) {
      var left = g.list.filter(function (x) { return !v.done[x.id]; }).length;
      var head = el('div', 'vd-group' + (g.key === 'before' && left ? ' now' : ''));
      head.appendChild(el('b', '', g.title));
      head.appendChild(el('span', '', left ? g.hint : '다 찍음'));
      box.appendChild(head);
      g.list.forEach(function (x) {
        var row = el('label', 'vd-shot'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!v.done[x.id];
        cb.onchange = function () {
          save(id, function (y) {
            if (cb.checked) y.done[x.id] = 1; else delete y.done[x.id];
            if (cb.checked && y.stage === 0) y.stage = 1;
          });
          drawShots(box, id); drawEnd(document.getElementById('vdEnd'), id);
        };
        row.appendChild(cb); row.appendChild(el('span', '', x.label)); box.appendChild(row);
      });
    });
  }
  function drawIntro(box) {
    title(box, '1. 섬세한손길 소개', '모든 현장 공통');
    box.appendChild(area('소개 글', introText(), '작업 방향, 목표, 철학', 7, function (t) { d.Store.setSettings({ videoIntro: t }); }));
  }
  function drawSite(box, id) {
    var s = d.Store.getSite(id), v = get(id), films = filmLines(s);
    title(box, '2. 현장 소개 · 주의사항');
    box.appendChild(area('작업내역', v.work, '예: MDF 벽선반 4단과 뒷판 필름', 2, function (t) { save(id, function (x) { x.work = t; }); }));
    var f = el('div', 'vd-field'); f.appendChild(el('span', 'vd-label', '필름 넘버'));
    if (films.length) films.forEach(function (t) { f.appendChild(el('div', 'vd-film', t)); });
    f.appendChild(btn('btn-sm', films.length ? '필름 탭에서 고치기' : '필름 탭에서 적기', function () { d.openTab('film'); }));
    box.appendChild(f);
    var auto = []; finishesOf(v).forEach(function (x) { auto = auto.concat(x.care); });
    var c = el('div', 'vd-field'); c.appendChild(el('span', 'vd-label', '조심할 것'));
    if (auto.length) { var ul = el('ul', 'vd-care'); auto.forEach(function (t) { ul.appendChild(el('li', '', t)); }); c.appendChild(ul); }
    else c.appendChild(el('div', 'vd-none', "위 '이미 마감된 곳'을 누르면 저절로 들어가요"));
    box.appendChild(c);
    box.appendChild(area('더 조심할 것', v.care, '한 줄에 하나씩', 2, function (t) { save(id, function (x) { x.care = t; }); }));
  }
  function drawSpots(box, id) {
    var v = get(id);
    title(box, '3. 핵심구역 전후', v.spots.length + '곳');
    var set = function (pid, k, t) {
      save(id, function (x) { x.spots.forEach(function (p) { if (p.id === pid) p[k] = t; }); });
      if (k === 'place') drawShots(document.getElementById('vdShots'), id);
    };
    v.spots.forEach(function (p, i) {
      var w = el('div', 'vd-spot'), top = el('div', 'vd-spot-top');
      var inp = el('input'); inp.type = 'text'; inp.value = p.place; inp.placeholder = '핵심구역 ' + (i + 1) + ' (예: 뒷판 끝과 벽지)'; inp.setAttribute('aria-label', '핵심구역 ' + (i + 1));
      inp.addEventListener('input', function () { set(p.id, 'place', inp.value); });
      top.appendChild(inp);
      if (v.spots.length > 1) top.appendChild(btn('btn-sm', '빼기', function () {
        var now = get(id).spots.filter(function (x) { return x.id === p.id; })[0] || p, done = get(id).done;
        var has = str(now.place) || str(now.how) || Object.keys(done).some(function (k) { return k.indexOf(p.id + ':') === 0; });
        var go = function () {
          save(id, function (x) {
            x.spots = x.spots.filter(function (y) { return y.id !== p.id; });
            Object.keys(x.done).forEach(function (k) { if (k.indexOf(p.id + ':') === 0) delete x.done[k]; });
          });
          drawSpots(box, id); drawShots(document.getElementById('vdShots'), id);
        };
        if (!has) { go(); return; }
        d.modalConfirm('핵심구역 빼기', spotName(now, i) + '에 적은 글과 촬영 체크가 지워집니다.', '빼기').then(function (ok) { if (ok) go(); });
      }));
      w.appendChild(top);
      w.appendChild(area('여기는 이렇게 마감했어요', p.how, '예: 벽지 위로 넘기지 않고 옆면까지 감은 뒤 틈만 실리콘', 2, function (t) { set(p.id, 'how', t); }));
      box.appendChild(w);
    });
    if (v.spots.length < SPOT_MAX) box.appendChild(btn('btn-sm vd-add', '＋ 핵심구역 추가', function () {
      save(id, function (x) { x.spots.push({ id: 'p' + Date.now().toString(36), place: '', how: '' }); });
      drawSpots(box, id); drawShots(document.getElementById('vdShots'), id);
    }));
  }
  /* ---------- 사진 (2026-12-31 사장님: 편집하려면 내려받을 수 있어야) ---------- */
  var API = 'https://primary-production-a6fa.up.railway.app/webhook/';
  var PHASES = ['붙이기 전', '작업 중', '끝난 뒤'];
  var media = {};   // 현장id → { list, at, err, loading } — 사진 주소는 두어 시간 뒤 끊겨서 저장하지 않는다
  var phase = 0, busy = '';
  function mediaBox(id) { var b = document.getElementById('vdMedia'); return b && b.dataset.site === id ? b : null; }
  function redrawMedia(id) { var b = mediaBox(id); if (b) drawMedia(b, id); }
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
    var m = media[id] = media[id] || {}; m.loading = true; redrawMedia(id);
    return Promise.all([fetchList(get(id).photoCode), fetchList(s.photoShare)]).then(function (r) {
      m.list = r[0].map(function (p) { return Object.assign({ mine: true }, p); }).concat(r[1]); m.at = Date.now(); m.err = false;
    }).catch(function () { m.err = true; }).then(function () { m.loading = false; redrawMedia(id); return m.list || []; });
  }
  // 영상 탭을 열었을 때만 사진 목록을 받는다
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
  function upload(id, files) {
    files = Array.prototype.slice.call(files || []); if (!files.length || busy) return;
    var zone = PHASES[phase], code = get(id).photoCode, fail = 0;
    if (!code) { code = newCode(); save(id, function (x) { x.photoCode = code; }); }
    var name = d.Share.titleLine(d.Store.getSite(id)) + ' (영상용)';
    files.reduce(function (p, f, i) {
      return p.then(function () { busy = '올리는 중 ' + (i + 1) + '/' + files.length; redrawMedia(id); return shrink(f); }).then(function (data) {
        return fetch(API + 'photo-share-upload', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 코드: code, 현장명: name, 구역: zone, 순서: Date.now(), 파일명: 'video_' + Date.now() + '.jpg', 이미지: data }) });
      }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); }).catch(function () { fail++; });
    }, Promise.resolve()).then(function () {
      busy = ''; d.toast(fail ? fail + '장은 못 올렸어요. 인터넷을 확인하고 다시 올려 주세요' : zone + ' 사진 ' + files.length + '장 올렸어요'); return loadPhotos(id);
    });
  }
  function saveBlob(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  }
  // 파일 이름은 영문 — 크롬이 한글 이름을 'download' 로 바꾼다. 1 붙이기 전, 2 작업 중, 3 끝난 뒤, 0 시공사진
  function fileName(p, i, iso) {
    var k = p.mine ? PHASES.indexOf(p.구역) + 1 : 0, n = String(i + 1);
    return 'video_' + String(iso || '').replace(/-/g, '').slice(2) + '_' + (['site', '1before', '2work', '3after'][k]) + '_' + (n.length < 2 ? '0' + n : n) + '.jpg';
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
          .then(function (b) { saveBlob(b, fileName(x.p, x.i, iso)); ok++; return new Promise(function (go) { setTimeout(go, 450); }); })   // 몰리면 크롬이 일부를 버린다
          .catch(function () { fail++; });
      }, Promise.resolve());
    }).then(function () { d.toast(ok + '장 저장했어요 (다운로드 폴더)' + (fail ? ', ' + fail + '장은 실패' : '')); }, function () { d.toast('사진 목록을 못 받았어요. 잠시 뒤 다시 눌러 주세요'); })
      .then(function () { busy = ''; redrawMedia(id); });
  }
  function removePhoto(id, p) {
    d.modalConfirm('사진 지우기', '이 사진을 앱에서 지웁니다. 되돌릴 수 없어요.', '지우기').then(function (yes) {
      if (!yes) return;
      fetch(API + 'photo-share-delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id }) })
        .then(function (r) { if (!r.ok) throw new Error(); d.toast('지웠어요'); return loadPhotos(id); }).catch(function () { d.toast('지우지 못했어요'); });
    });
  }
  function drawMedia(box, id) {
    box.dataset.site = id;
    var v = get(id), m = media[id] || {}, list = m.list || [];
    title(box, '사진', list.length ? list.length + '장' : '');
    var chips = el('div', 'vd-chips');
    PHASES.forEach(function (t, i) {
      var b = btn('chip pick' + (phase === i ? ' on' : ''), t, function () { phase = i; drawMedia(box, id); }); b.setAttribute('aria-pressed', phase === i); chips.appendChild(b);
    });
    box.appendChild(chips);
    var inp = el('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.hidden = true;
    inp.onchange = function () { upload(id, inp.files); };
    var row = el('div', 'vd-two'), up = btn('btn-sm', busy || '사진 올리기', function () { inp.click(); });
    var dn = btn('btn-sm', '모두 내려받기', function () { download(id); });
    up.disabled = !!busy; dn.disabled = !!busy || !list.length;
    row.appendChild(up); row.appendChild(dn); box.appendChild(row); box.appendChild(inp);
    if (m.err) box.appendChild(btn('btn-sm vd-add', '사진을 못 불러왔어요. 다시 받기', function () { loadPhotos(id); }));
    else if (m.loading && !list.length) box.appendChild(el('div', 'vd-none vd-pad', '사진 불러오는 중'));
    var groups = PHASES.map(function (t) { return [t, list.filter(function (p) { return p.mine && p.구역 === t; })]; });
    groups.push(['시공사진에서 찍은 것', list.filter(function (p) { return !p.mine; })]);
    groups.forEach(function (g) {
      if (!g[1].length) return;
      box.appendChild(el('div', 'vd-sub2', g[0] + ' ' + g[1].length + '장'));
      var grid = el('div', 'vd-grid');
      g[1].forEach(function (p, i) {
        var b = btn('', null, function () {
          var items = [{ label: '이 사진 내려받기', value: 'get' }]; if (p.mine) items.push({ label: '지우기', cls: 'danger', value: 'del' });
          d.modalSheet(g[0] + ' 사진', items).then(function (a) { if (a === 'get') download(id, p.id); else if (a === 'del') removePhoto(id, p); });
        });
        b.setAttribute('aria-label', g[0] + ' 사진 ' + (i + 1));
        var img = el('img'); img.src = p.작은 || p.url; img.alt = ''; img.loading = 'lazy'; b.appendChild(img); grid.appendChild(b);
      });
      box.appendChild(grid);
    });
  }
  function drawEnd(box, id) {
    var v = get(id);
    title(box, '대본 · 진행');
    box.appendChild(btn('btn-sm vd-copy', '대본 복사', function () { d.copyText(script(d.Store.getSite(id), introText()), '대본을 복사했어요'); }));
    box.appendChild(el('div', 'vd-label vd-pad', '진행'));
    var chips = el('div', 'vd-chips');
    STAGES.forEach(function (t, i) {
      var b = btn('chip pick' + (v.stage === i ? ' on' : ''), t, function () { save(id, function (x) { x.stage = i; }); drawEnd(box, id); });
      b.setAttribute('aria-pressed', v.stage === i); chips.appendChild(b);
    });
    box.appendChild(chips);
    var w = el('label', 'vd-field'); w.appendChild(el('span', 'vd-label', '유튜브 주소'));
    var u = el('input'); u.type = 'url'; u.value = v.url; u.placeholder = 'https://'; u.setAttribute('data-no-voice', '');
    u.addEventListener('input', function () { save(id, function (x) { x.url = pickUrl(u.value); if (isYoutube(x.url)) x.stage = 3; }); });
    u.addEventListener('change', function () { drawEnd(box, id); });   // 유튜브 주소를 넣으면 '올림'
    w.appendChild(u); box.appendChild(w);
    if (linkOf(v.url)) { var a = el('a', 'btn-sm vd-yt2', '유튜브에서 보기'); a.href = linkOf(v.url); a.target = '_blank'; a.rel = 'noopener'; box.appendChild(a); }
    box.appendChild(btn('btn-sm vd-add', '모든 현장 영상 보기', function () { d.go('#videos'); }));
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
    if (!list.length) body.appendChild(el('div', 'empty-state', all.length ? '여기에 해당하는 영상이 없습니다.' : "아직 시작한 영상이 없습니다. 현장을 열고 '영상' 탭에서 시작하세요."));
    list.forEach(function (x) {
      var s = x.site, card = el('div', 'vd-card');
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
    STAGES: STAGES, DEFAULT_INTRO: DEFAULT_INTRO, normalize: normalize, used: used, shots: shots, progress: progress, script: script, careLines: careLines, collect: collect, linkOf: linkOf,
    init: function (deps) { d = deps; },
    sections: [['vdShots', drawShots], ['vdIntro', drawIntro], ['vdSite', drawSite], ['vdSpots', drawSpots], ['vdMedia', drawMedia], ['vdEnd', drawEnd]],
    opened: opened, isYoutube: isYoutube, pickUrl: pickUrl, fileName: fileName,
    renderList: renderList
  };
});
