# sitenote — 세션 공통 메모

- 사장님 규칙·배포 방법·12월 기능 메모는 songil 저장소 CLAUDE.md 에 모아 둔다 (같이 고칠 것).
- 답은 늘 한글로. 잔금은 자동으로 하지 않는다. API 키는 채팅에 받지 않는다. 커밋에 AI 모델 이름을 적지 않는다.
- 고친 파일의 `?v=` 는 index.html 과 sw.js FILES 둘 다, sw.js CACHE 도 올린다.
- owner-key.js 는 songil 에도 복사본 — OWNER_PATHS 를 바꾸면 둘 다.
- 앱 원본 데이터는 폰(localStorage)에 있고 Airtable 은 백업 — 서버에서 현장 칸을 바꿀 때는 n8n 우편함(site-fill)으로.
- test/store.test.js 는 리눅스 node 에서 crypto.getRandomValues 가 없어 원래 실패한다.
