# ADR-011: 질문 게시판(일상의 호기심 → 짧은 답 → 상세 학습 → 설명집)

- 날짜: 2026-12-13 · 상태: **승인**(2026-12-13, 아래 "결정" 표 그대로. 예약 작업 프롬프트 변경은 변경할 때마다 따로 승인)
- 결정 요청자: 사용자("질문게시판>예약작업시질문에대한간략한답>상세 학습내용>답변에 설명집바로가기", "우리가 다루는건 일상의 호기심이라구", 시안 검토 후 "좋아", 결정 표 검토 후 "그렇게하자")

## 배경
- 오늘(홈)은 "무엇을 다루는 곳이고 무엇을 할 수 있는지"를 보여 줘야 한다(NN/g 홈페이지 가이드라인). 서재 점 격자·학습 요약·상자 네 개는 그 역할을 못 했다.
- 사용자가 일상에서 궁금한 것을 물으면, 답이 설명집으로 이어지는 흐름이 곧 이 사이트가 하는 일을 보여 준다. 설명집이 없는 주제는 다음에 쓸 글의 후보가 되어, 콘텐츠 순서를 실제 수요로 정할 수 있다.

## 결정
| 항목 | 결정 |
|---|---|
| 질문 저장 위치 | 기존 Worker + D1(`ekb-state`)에 `questions` 표 추가. GitHub Issues는 질문자에게 GitHub 계정이 필요해 제외 |
| 질문 권한 | 로그인 사용자만(Cloudflare Access, `/api/*`). 한 사람 하루 5개(`QUESTION_DAILY_LIMIT`), 8~300자, 60초 호출 제한 |
| 하루 답변 수 | 3건(설명집 1편과 같은 실행), 들어온 순서대로 |
| 공개 범위 | 답한 질문과 답만 공개, 질문자는 표시하지 않음. 답변 대기·거절한 질문은 본인에게만 보임 |
| 예약 작업 프롬프트 | 질문 답변 단계 추가(`AUTOMATION.md` §3-5). 프롬프트를 바꿀 때마다 사용자 승인 |
| 예약 작업의 질문 읽기 토큰 | Worker Secret `QUESTIONS_TOKEN` + 예약 작업 환경 자격 증명(같은 값, 저장소에 커밋하지 않음) |

## 구현
1. **흐름**: 질문 접수(D1) → 예약 작업이 `/feed/questions`로 대기 질문을 읽음 → 하루 3건 답 → `content/answers/*.json` 커밋 → 검증·빌드 → 배포. 배포되면 그 질문은 자동으로 대기 목록에서 빠진다.
2. **API**(`worker/src/index.js`)
   - `POST /api/questions` `{text}` → `201 {id, text, created_at}`. 로그인 필요, 공백 정리 후 8~300자, 하루 한도 초과 429(`reason: daily_limit`).
   - `GET /api/questions` → 내 질문 최근 50개(`id, text, created_at`). 다른 사람의 질문은 보이지 않는다.
   - `GET /feed/questions`(Access 밖 경로, `run_worker_first`에 `/feed/*`) → `Authorization: Bearer <QUESTIONS_TOKEN>` 필요. 응답은 `{count, questions: [{id, text, created_at}]}`(오래된 순 20개, 질문자 정보 없음). 토큰 미설정 503, 틀린 토큰 401(길이와 무관한 시간 비교).
   - 이미 답했거나 거절한 질문은 배포된 `/data/index.json`의 `answeredRefs`로 걸러 낸다. 그래서 상태를 바꾸는 쓰기 API(초안의 `PATCH`)가 필요 없다. 배포 데이터를 못 읽으면 전부를 대기로 내보내지 않고 503.
3. **답 저장**(`content/answers/<답한 날짜>-<슬러그>.json`, `scripts/lib.mjs` `validateAnswers`)
   - `status: answered` — `question`(8~120자), `asked_at`, `answered_at`, `short`(짧은 답 40~300자), `sections` 2~4절(`label`: 원리|예시|흔한 오해|더 알아보기, 절마다 `points` 1~4줄 160자 이하, `caution` 선택), `article`(공개된 설명집 ID) 또는 `null` + `next_topic`(다음에 쓸 글 주제), `also`(공개된 ID 3개 이하).
   - `status: declined` — `question_ref`·`decline_reason`(off_topic|duplicate|unclear|inappropriate)·`answered_at`만. **질문 원문은 저장소에 남기지 않는다.**
   - `origin: reader`(독자 질문, `question_ref` 필수) | `curio`(Curio가 고른 질문, `question_ref` 없음). 한 질문에 답은 하나.
   - 빌드: `index.json`의 `answers`(답한 것만, `question_ref` 제외)와 `answeredRefs`(질문 ID → 답 ID | `declined`).
4. **화면**: 홈 질문 영역(입력 + 최근 답변 3줄), `#/ask`(질문 남기기 · 내 질문 · 답변 완료), `#/ask/ID`(짧은 답 → 절 → 설명집 바로가기), 상단 메뉴 "질문". 서버가 없거나 로그인 전이면 접수하지 않고 안내한다.
5. **거절 기준**: 일상의 호기심과 무관한 것(광고·개인 상담·의료·법률·투자 판단 요청 등), 이미 답한 질문과 같은 것, 뜻을 알 수 없는 것, 개인정보·혐오 표현이 담긴 것.
6. **견본 정리**: 시안의 견본 6건 중 답이 있던 4건은 사실관계를 다시 계산해 확인한 뒤 `origin: curio`(Curio가 고른 질문)로 옮겼고, 답이 없던 2건은 지웠다.

## 사용자가 할 일(코드 밖)
1. Cloudflare Access 설정(`worker/README.md` §3) — 끝나기 전에는 질문 접수 화면이 "로그인 설정이 끝나면 열립니다"라고 안내한다.
2. Worker Secret `QUESTIONS_TOKEN` 등록(`worker/README.md` §5).
3. 예약 작업 환경에 같은 토큰을 자격 증명으로 등록하고, `content/automation.json`의 `questions_feed`에 사이트 주소를 적는다.
4. 예약 작업 프롬프트 변경 승인(§3-5 단계 추가).

## 새 의존성
없음(기존 Worker·D1 사용). 새 외부 연결: 예약 작업 → Worker `/feed/questions`(토큰).

## 한계·위험
- 예약 작업이 하루 한 번 돌아 답이 최대 하루(대기 질문이 많으면 더) 늦다.
- 질문 남용(스팸) 대응은 로그인·하루 제한·길이 제한·호출 제한으로 시작하고, 부족하면 다시 정한다.
- 답은 예약 작업이 쓰므로 설명집과 같은 검증(계산 검산·출처 규칙)을 거친다. 의료·법률처럼 판단이 필요한 질문은 답하지 않는다.
- D1의 질문 원문은 지우는 기능이 아직 없다(필요하면 다음 ADR).
