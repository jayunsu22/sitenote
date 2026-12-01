/* 🌐 카톡 안에서 열리면 크롬으로 넘긴다 (2026-12-01 사장님: 카톡 알림의 [결재함 열기]·[현장 열기] 를 누르면
   카톡 안 브라우저로 열려서 현장이 하나도 안 보였다 — 카톡 브라우저는 크롬과 저장 공간이 따로라 앱 데이터가 없다).
   - 안드로이드: intent 주소로 크롬을 바로 연다. intent 주소는 '#' 뒤를 못 실어서 #site/… 은 ?_h= 로 옮겨 보내고, 크롬에서 다시 # 로 되돌린다
   - 아이폰: 카톡의 '기본 브라우저로 열기'(kakaotalk://web/openExternal)
   카톡 창에는 '크롬에서 열었어요 — 이 창은 닫으세요' 만 남긴다. <head> 맨 위에서 동기로 읽는다 (앱이 빈 화면을 그리기 전에) */
(function () {
  var q = location.search.match(/[?&]_h=([^&]*)/);
  if (q) {   // 크롬으로 넘어온 뒤 — 옮겨 둔 # 을 되돌린다
    var rest = location.search.replace(/([?&])_h=[^&]*&?/, '$1').replace(/[?&]$/, '');
    history.replaceState(null, '', location.pathname + rest + '#' + decodeURIComponent(q[1]));
    return;
  }
  var ua = navigator.userAgent || '';
  if (!/KAKAOTALK/i.test(ua)) return;
  var href = location.href, go;
  if (/Android/i.test(ua)) {
    var h = location.hash ? location.hash.slice(1) : '';
    var noHash = href.split('#')[0];
    var withH = h ? noHash + (noHash.indexOf('?') >= 0 ? '&' : '?') + '_h=' + encodeURIComponent(h) : noHash;
    go = 'intent://' + withH.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end';
  } else {
    go = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(href);
  }
  location.href = go;
  document.addEventListener('DOMContentLoaded', function () {
    var d = document.createElement('div');
    d.setAttribute('style', 'position:fixed;inset:0;z-index:99999;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;font:16px/1.6 -apple-system,sans-serif;color:#111827;text-align:center');
    d.innerHTML = '<div style="font-size:44px">🌐</div><b style="font-size:19px">크롬에서 열었어요</b><div style="color:#6b7280">이 카톡 창은 닫으셔도 돼요.<br>안 열렸으면 아래를 눌러 주세요.</div>' +
      '<a id="koGo" style="margin-top:6px;padding:12px 22px;border-radius:12px;background:#2563eb;color:#fff;text-decoration:none;font-weight:700">크롬으로 열기</a>';
    document.body.appendChild(d);
    document.getElementById('koGo').href = go;
  });
})();
