/* n8n '현장관리_위젯일정'(webhook sitenote-schedule) 응답을 만드는 Code 노드에 넣는 조각 (2026-12-30).
   폰 위젯은 site.calRegion 이 있으면 그대로 보여 주므로, 서버가 '김포(찬솔)' 로 바꿔 보내면 위젯 앱을 새로 깔지 않아도 된다.
   칸을 추리기 전의 원본(calTag 가 든 거래처)으로 부른다: sites = withCalTag(sites, clients)
   지역 뽑기는 share.js autoRegion·calLabel 과 같다 — 한쪽을 바꾸면 같이 바꾼다 (test/widget_cal.test.js 가 견준다).
   위젯에만 쓰는 응답이다. 백업·복원(sitenote-restore)에는 넣지 않는다 — 폰의 달력지역 칸이 바뀌어 버린다 */
function withCalTag(sites, clients) {
  const str = (v) => (v == null ? '' : String(v));
  const tags = {};
  (clients || []).forEach((c) => { if (c) tags[c.id] = str(c.calTag).replace(/[()（）]/g, '').trim(); });
  const auto = (s) => {
    const ts = (str(s.address) || str(s.name)).split(/\s+/).filter(Boolean);
    return ts.find((t) => /^[가-힣]{1,5}(동|읍|면|리)$/.test(t)) || ts.find((t) => /^[가-힣]{1,5}(시|군|구)$/.test(t))
      || (ts.length >= 2 && /^[가-힣]{2,4}$/.test(ts[0]) ? ts[0] : '');
  };
  return (sites || []).map((s) => {
    const tag = s && tags[s.clientId];
    if (!tag) return s;
    const r = str(s.calRegion).trim() || auto(s) || str(s.name).trim().split(/\s+/)[0].slice(0, 6);
    return !r || r === tag || /[(（]/.test(r) ? s : Object.assign({}, s, { calRegion: r + '(' + tag + ')' });
  });
}
