# sitenote — 세션 공통 메모

- 사장님 규칙·배포 방법·12월 기능 메모는 songil 저장소 CLAUDE.md 에 모아 둔다 (같이 고칠 것).
- 답은 늘 한글로. 잔금은 자동으로 하지 않는다. API 키는 채팅에 받지 않는다. 커밋에 AI 모델 이름을 적지 않는다.
- 고친 파일의 `?v=` 는 index.html 과 sw.js FILES 둘 다, sw.js CACHE 도 올린다.
- owner-key.js 는 songil 에도 복사본 — OWNER_PATHS 를 바꾸면 둘 다.
- 앱 원본 데이터는 폰(localStorage)에 있고 Airtable 은 백업 — 서버에서 현장 칸을 바꿀 때는 n8n 우편함(site-fill)으로.
- test/store.test.js 는 리눅스 node 에서 crypto.getRandomValues 가 없어 원래 실패한다.
- 🤝 현장 넘기기(12/27 사장님): 바쁠 때 현장을 통째로(돈도 그쪽이 받음) 다른 시공자에게 줌. 현장 화면 [🤝 현장 넘기기] → 이름만 적으면 site.handover = { to, at, date, days, half, askStop } 에 원래 값을 두고 시공날짜·인원을 비움 → 달력·할 일·낮 12시 작업자 안내·업체 질문에서 저절로 빠짐(모두 날짜를 봄, n8n 은 안 고침). 정보는 그대로 남고 AS 도 그 현장에 접수. 보낼 글은 Share.handoverText(업체 담당자·메모·필름·견적서까지 전부, 우리 팀원 이름만 뺌), 카톡 복사/문자앱 — 저절로 안 보냄. [넘기기 취소]로 되돌림. 넘긴 현장인지는 꼭 Share.handoverOf 로 본다.
- 🔍 거래처 찾기(12/30 사장님): 탭 줄 [▾] 를 펼치면 초성 검색칸 → 최근 거래처 6곳 → 나머지 가나다순 두 칸 → 지난 거래처(두 달 넘게 현장 없음, 접힘). 묶음은 Share.clientGroups(현장 넣은 날·시공일 중 늦은 것, 앞으로 할 시공이 있거나 개인고객이면 안 접음). 탭 줄 순서는 그대로. 찾기 칸은 한글이 깨지지 않게 한 번만 만들고 목록(drawClientList)만 다시 그린다. 두 번 있던 목수친구들은 dropEmptyDuplicate 가 앱을 열 때 딸린 것이 없으면 지운다 — 지워진 뒤에는 이 함수를 빼도 된다.
- 📅 달력 뒤 이름(12/30 사장님): 거래처 고정값 '달력 뒤 이름'(client.calTag, 예 찬솔) → 달력 지역 보기가 '김포(찬솔)'. 글은 꼭 Share.calLabel(site, client) 로 만든다(괄호를 직접 적은 현장은 그대로, 밴드 모집 글엔 안 붙음). 폰 바탕화면 위젯은 서버(n8n 현장관리_위젯일정 4niPRRDpFdL0oW5h '위젯용으로 줄이기')가 calRegion 을 바꿔 보내서 붙는다 — 원본 n8n/widget_schedule/cal_label.js, 규칙을 바꾸면 같이 고친다(위젯 앱은 다시 안 깔아도 됨). 고정값 사진은 가로폭에 꽉 차게 원본으로.
- 🎀 현장 화면 이름띠 카드(12/30 사장님이 셋 중 '가 · 이름띠' 고름): 다섯 탭 모두 회색 바탕 위 흰 카드 + 남색 제목 띠(못 받은 정보만 주황, 옮기기·넘기기는 회색이고 맨 아래). 제목 있는 구역(.sec > .sec-title)은 그 제목이 저절로 띠가 되고, 제목 없는 칸은 app.js PART_OF_FIELD·PART_TITLE 로 묶는다(sitePart). 띠 오른쪽 요약은 paintPartSums. 카드에 overflow:hidden 을 쓰지 말 것(아래로 뜨는 고르기 목록이 잘림).
