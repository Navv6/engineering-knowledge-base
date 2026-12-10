# ADR-008: 학습 노트를 Cloudflare Worker 하나로 운영 — 정적 페이지 + Access 로그인 + D1 동기화

- 날짜: 2026-12-09 · 상태: 채택(코드·테스트 완료, **배포 전**) · 브랜치 `feature/feedback-artifact`
- 결정자: 사용자("학습페이지 자체를 클라우드 무료 서버로 운영하는 건?" → "한 번 만들어 놓기만 하면 배포도 자동이니 상시 가동되는 학습 노트가 되는 거네, 4단계까지 준비해 줘")
- 대체: ADR-007의 "GitHub Pages + 별도 피드백 Worker(출처 허용 목록)" 구성. Gemini BYOK(ADR-006)는 선택 엔진으로 유지

## 배경

- GitHub Pages(정적)는 서버가 없어 기기 간 기록 동기화를 못 하고, Claude 아티팩트 저장소는 아티팩트 안에서만 쓸 수 있다.
- 별도 피드백 Worker를 공개로 열면 출처(Origin) 검사만으로는 남이 AI 무료 한도를 소진하는 것을 막지 못한다(Origin은 브라우저 밖에서 위조 가능).

## 결정

1. **한 Worker가 정적 `dist/`와 `/api/*`를 함께 제공**한다(`assets.run_worker_first: ["/api/*"]`). 같은 주소라 CORS가 필요 없고, 다른 출처의 브라우저 요청은 403.
2. **자동 배포**: Workers Builds(GitHub 연결, root `worker`, build `cd .. && npm ci && npm run build`). 매일 예약 작업의 푸시가 곧 배포.
3. **Cloudflare Access로 로그인, `/api/*`만 보호**(2026-12-10 변경, 아래 "변경 기록"). 학습 내용은 공개, AI 피드백·동기화만 로그인 회원 전용. 모든 API는 로그인 신원이 필수. 정적 자산이 있는 Worker에는 `ctx.access`가 전달되지 않으므로(공식 문서) `Cf-Access-Jwt-Assertion`을 jose로 검증한다(팀 JWKS `…/cdn-cgi/access/certs`, RS256, `iss`=팀 도메인, `aud`=AUD 태그, 만료).
4. **D1 동기화**: `state(user_id PK, email, data, saved_at, updated_at)` 한 행/계정. `GET/PUT /api/state`, 저장 전 `sanitizeState`(사이트와 같은 함수)로 정리, 512 KB 제한. 병합 규칙은 아티팩트 db와 같다(더 최근 `savedAt` 우선). 스키마는 첫 요청 때 `CREATE TABLE IF NOT EXISTS`(마이그레이션 단계 없음).
5. **사이트 동작**: 아티팩트 안이면 기존 Claude db·sample. 그 밖에서는 `api/me`를 확인해 로그인되어 있으면 서버 저장(배지 "계정(동기화)")·서버 피드백, 아니면 이 브라우저 저장·설정 안내. 피드백 우선순위: Claude → (사용자가 넣은) Gemini 키 → 서버 → 안내.

## 근거(공식 문서, cloudflare-docs 2026-12-09 기준)

- Workers Free: 하루 100,000 요청, 정적 자산 요청은 무료·무제한, 파일당 25 MiB.
- D1 Free: 하루 읽기 500만 행·쓰기 10만 행, DB당 500 MB. KV는 하루 쓰기 1,000회라 편집 저장에 부족해 D1을 택함.
- Workers Builds: 월 3,000 빌드 분. 대시보드 배포는 자동 생성된 리소스 ID를 저장소에 기록하지 않음 → 첫 배포는 PC에서(`worker/README.md`).
- Access: Worker 하나(workers.dev 포함)를 보호 가능, 정적 자산 Worker는 `ctx.access` 미전달, JWT 검증 시 `iss`·`aud`·`exp` 확인 필요.

## 검토한 대안

| 안 | 기각 이유 |
|---|---|
| Pages 유지 + 공개 피드백 Worker | AI 한도 남용을 막을 수 없음, 동기화 불가 |
| 로그인 없이 익명 ID(브라우저 생성 토큰)로 동기화 | 기기 간 공유에 토큰 수동 복사 필요, 남용 방지 안 됨 |
| KV 저장 | 무료 쓰기 하루 1,000회 |
| Workers + 자체 로그인(OAuth 직접 구현) | 비밀값·세션 관리 부담. Access가 무료로 대신함 |

## 결과·한계

- 테스트: Worker 단위 테스트(실제 SQLite로 D1 SQL, 실제 RS256 키로 Access 토큰 검증), E2E(같은 주소 `api/*` 흉내로 동기화·실패 배지·로그인 안 됨·엔진 우선순위).
- 실제 Cloudflare 위에서의 동작(Access 리디렉션, D1 자동 생성, Workers AI 응답 품질)은 배포 후 확인해야 한다.
- 정적 호스팅(GitHub Pages)에서는 `api/me`가 404를 내며 브라우저 콘솔에 한 줄 기록된다(기능 영향 없음).
- 페이지 자체도 Access 뒤에 있어 로그인해야 보인다. 학습 내용을 공개하려면 GitHub Pages를 함께 유지하면 된다(사용자 결정 사항).

## 변경 기록

### 2026-12-10: 학습 내용 공개 + API만 로그인(회원 기능), Gemini 제거

- 사용자 결정: "일반 웹처럼 관리하자. 학습 내용은 공개지만 AI 활용은 로그인이 필요하게, 회원가입처럼".
- Access는 Worker 단위가 아니라 **self-hosted 앱(`<host>/api`)** 으로 경로만 보호한다. 로그인 방법은 이메일 일회용 코드(One-time PIN), 정책은 One-time PIN 로그인 전체 허용 → 이메일만 있으면 가입.
- 사이트: `api/me`를 `redirect: 'manual'`로 물어 Access 로그인 리디렉션이면 "로그인 / 가입" 링크(`/api/login?next=…`)를 보인다. Worker의 `/api/login`은 로그인된 요청을 같은 사이트 경로(`safeNext`: `//`·외부·`/api/` 차단)로 302.
- 가입자끼리 Workers AI 무료 한도(하루 10,000 Neurons)를 나눠 쓰므로 **사용자별 하루 횟수 제한**(`DAILY_LIMIT`, 기본 30, D1 `usage` 테이블)을 더했다.
- Gemini BYOK(ADR-006)는 제거했다. 기본 엔진이 키 없는 서버 피드백이 되어 용도가 사라졌고(Pages 전용 대안·무료 하루 20회·키 관리 부담), 엔진 분기와 설정 화면이 단순해진다.
- 미확인: 대시보드가 `workers.dev` 주소에 경로 단위 앱을 받는지(문서는 hostname 기반 보호 대상으로 `workers.dev`와 경로를 함께 언급), 무료 플랜 좌석 수.

