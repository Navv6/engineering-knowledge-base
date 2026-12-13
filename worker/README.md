# 학습 노트 서버 배포 안내 (Cloudflare 무료 플랜)

이 Worker 하나가 **학습 페이지(정적 `dist/`)와 API를 함께** 제공합니다. 결정 근거는 `docs/decisions/ADR-008-learning-note-hosting.md`, AI 피드백은 `ADR-007`.

| 단계 | 내용 | 누가 |
|---|---|---|
| 1 | 학습 페이지 + `/api/feedback`(Workers AI, 키 없음)를 한 주소에서 제공 | 코드 완료 |
| 2 | GitHub에 푸시하면 자동 배포(Workers Builds) | 사용자: 대시보드에서 연결 |
| 3 | Cloudflare Access 로그인(`/api/*`만, 이메일 일회용 코드로 가입·로그인) | 사용자: 대시보드에서 설정 |
| 4 | 기기 간 학습 기록 동기화(D1, `/api/state`, 로그인 계정별) | 코드 완료 |

**학습 내용(페이지)은 누구나 읽을 수 있고, AI 피드백과 기기 간 동기화는 로그인한 회원만** 쓸 수 있습니다(일반 웹사이트의 회원 기능과 같은 구조). API는 로그인 없이는 응답하지 않으므로, 3단계 전에는 페이지만 보이고 AI·동기화는 꺼져 있습니다. 한 사람의 AI 피드백은 하루 `DAILY_LIMIT`회(기본 30)로 제한해 가입자끼리 무료 한도를 나눠 씁니다.

## 준비물

- Cloudflare 계정(무료 플랜), GitHub 저장소 접근 권한
- PC에 Node.js 22.12 이상, 이 저장소 clone

## 1. 첫 배포 (PC에서 한 번)

첫 배포는 PC에서 합니다. D1 데이터베이스가 자동으로 만들어지고 그 ID가 `wrangler.jsonc`에 기록되기 때문입니다(대시보드·GitHub 배포에서는 ID가 저장소에 기록되지 않는다고 문서에 적혀 있음).

```bash
npm ci && npm run build
```

```bash
cd worker && npm ci
```

```bash
npx wrangler login
```

```bash
npm run deploy
```

- 처음이면 `workers.dev` 하위 도메인을 정하라고 물을 수 있습니다. 끝나면 `https://curio.<하위도메인>.workers.dev`가 출력됩니다.
- `wrangler.jsonc`의 `d1_databases`에 `database_id`가 추가됐는지 확인하고 **커밋·푸시**합니다(비밀값 아님).

## 2. 자동 배포 연결 (Workers Builds)

Cloudflare 대시보드 → **Workers & Pages** → `curio` → **Settings** → **Build**에서 GitHub 저장소를 연결하고 아래처럼 지정합니다.

| 항목 | 값 |
|---|---|
| Production branch | `main` (병합 전 시험은 작업 브랜치) |
| Root directory | `worker` |
| Build command | `cd .. && npm ci && npm run build` |
| Deploy command | `npx wrangler deploy` (기본값) |
| 미리보기 빌드 | 끔(`preview_urls: false`) |
| API 토큰 | 비워 두면 빌드용 토큰을 새로 만듦 |

- 루트 디렉터리(`worker/`)의 의존성은 Workers Builds가 자동 설치하고, 빌드 명령이 상위 폴더에서 학습 페이지를 만듭니다.
- 무료 플랜 빌드 시간은 월 3,000분입니다. 매일 설명집 1편이 추가되어도 충분합니다.
- 이후 매일 예약 작업이 `main`에 푸시하면 자동으로 다시 배포되어 **상시 가동 학습 노트**가 됩니다.

## 3. 로그인(Cloudflare Access, `/api/*`만 보호)

페이지 전체가 아니라 **`/api` 경로만** 로그인으로 보호합니다. Worker 단위 보호(Worker의 **Access** 탭)를 쓰면 페이지까지 잠기므로 쓰지 않습니다.

1. **Zero Trust**를 처음 쓰면 안내에 따라 켭니다(무료 플랜, 팀 이름을 정함 → 팀 도메인 `https://<팀이름>.cloudflareaccess.com`).
2. **Zero Trust** → **Access controls** → **Applications** → **Add an application** → **Self-hosted**.
3. 애플리케이션 도메인: 서브도메인·도메인에 `curio.<하위도메인>.workers.dev`, 경로(Path)에 `api`.
4. 로그인 방법: **One-time PIN**(이메일로 받은 일회용 코드). 별도 회원 DB 없이 이메일이 곧 계정입니다.
5. 정책(Policy): **Allow** · Include **Login Methods = One-time PIN** → 이메일을 가진 누구나 가입할 수 있습니다. 본인만 쓰려면 Include **Emails = 본인 이메일**로 둡니다.
6. 저장한 뒤 그 앱의 **Edit** → **Additional settings**에서 **Application Audience (AUD) Tag**를 복사합니다.
7. 팀 도메인과 AUD 태그를 `worker/wrangler.jsonc`의 `vars`에 넣고 커밋·푸시합니다(둘 다 비밀값 아님, 자동 배포가 반영).

```jsonc
"ACCESS_TEAM_DOMAIN": "https://<팀이름>.cloudflareaccess.com",
"ACCESS_AUD": "<복사한 AUD 태그>"
```

동작 방식
- 로그인 전: 사이트가 `api/me`를 물으면 Access가 로그인 페이지로 돌려보냅니다 → 사이트는 **로그인 / 가입** 링크를 보입니다.
- 링크(`/api/login?next=…`)를 누르면 Access 로그인 화면 → 코드 입력 → Worker가 원래 보던 화면으로 돌려보냅니다.
- 로그아웃: 학습 설정의 **로그아웃**(`/cdn-cgi/access/logout`).
- 정적 자산이 있는 Worker는 `ctx.access`를 받지 못하므로(문서 명시), Worker가 `Cf-Access-Jwt-Assertion` 토큰을 팀 공개키로 직접 검증합니다(서명·`iss`·`aud`·만료).

주의
- 대시보드에서 변수를 직접 넣으면 다음 자동 배포 때 `wrangler.jsonc` 값으로 덮어써집니다. 반드시 파일에 넣으세요.
- Access 문서상 hostname 기반 보호는 `workers.dev` 주소와 경로를 대상으로 할 수 있습니다. 대시보드가 `workers.dev`에 경로를 받지 않으면, 연결된 내 도메인(Custom Domain)으로 옮기거나 Worker 단위 보호(페이지까지 잠김)로 바꿔야 합니다.
- Access는 로그인한 사용자마다 좌석(seat)을 씁니다. 무료 플랜의 좌석 수는 **Zero Trust → Cloudflare One overview**에서 확인하세요. 다 차면 새 사용자는 로그인이 막힙니다(문서 명시). 안 쓰는 사용자는 **Team & Resources → Users**에서 제거할 수 있습니다.

## 4. 기기 간 동기화 확인

1. 배포 주소에서 **로그인 / 가입**으로 로그인하면 배지가 **저장: 계정(동기화)**로 바뀝니다. 로그인 전 이 브라우저 기록은 서버에 기록이 없으면 그대로 계정으로 올라갑니다.
2. 다른 기기에서 같은 계정으로 로그인하면 같은 기록이 보입니다(더 최근 저장이 이깁니다).
3. 기존 아티팩트·GitHub Pages 기록 옮기기: 예전 화면의 **학습 설정 → 내보내기**로 JSON을 받고, 새 주소의 **학습 설정 → 가져오기**로 넣습니다.
4. 서버 저장이 실패하면(로그인 만료 등) 배지가 **동기화 실패**로 바뀌고 이 브라우저에는 계속 저장됩니다. 다시 로그인하면 됩니다.

## 5. 질문 게시판(ADR-011)

질문 접수(`/api/questions`)는 3단계(로그인)가 끝나면 바로 동작합니다. D1 표는 첫 요청 때 자동으로 만들어집니다. 매일 예약 작업이 대기 질문을 읽으려면 **읽기 토큰**을 두 곳에 같은 값으로 넣습니다. 토큰은 저장소에 커밋하지 않습니다.

1. PC에서 토큰을 만듭니다(64자리 무작위 값).

```bash
openssl rand -hex 32
```

2. Worker에 Secret으로 등록합니다: 대시보드 **Workers & Pages** → `curio` → **Settings** → **Variables and Secrets** → **Add** → Type **Secret**, 이름 `QUESTIONS_TOKEN`, 값은 1의 토큰. (또는 `worker` 폴더에서 아래 명령)

```bash
npx wrangler secret put QUESTIONS_TOKEN
```

3. Claude 예약 작업 환경에 같은 토큰을 네트워크 자격 증명으로 등록합니다(호스트: `curio.<하위도메인>.workers.dev`, 헤더 `Authorization: Bearer`). 예약 작업이 요청할 때 자동으로 붙습니다.
4. `content/automation.json`의 `questions_feed`에 `https://curio.<하위도메인>.workers.dev`를 적어 커밋합니다(비밀값 아님).
5. 확인: 아래 명령이 `{"count":…}`를 돌려주면 됩니다. 토큰이 틀리면 401, 등록 전이면 503입니다.

```bash
curl -s -H "Authorization: Bearer <토큰>" https://curio.<하위도메인>.workers.dev/feed/questions
```

`/feed/*`는 Access 보호 경로(`/api`) 밖이라 로그인 없이 토큰으로만 열립니다. 응답에는 질문자 정보가 없습니다.

## 설정 (`wrangler.jsonc`)

| 값 | 기본 | 설명 |
|---|---|---|
| `vars.MODEL` | `@cf/google/gemma-4-26b-a4b-it` | 무료 플랜 모델 |
| `vars.MODEL_LABEL` | `Gemma 4` | 버튼에 보이는 이름 |
| `vars.MAX_TOKENS` | `3000` | 응답 최대 토큰 |
| `vars.DAILY_LIMIT` | `30` | 한 사람의 하루 AI 피드백 횟수(UTC 기준, 한국 오전 9시 초기화). `0`이면 제한 없음 |
| `vars.QUESTION_DAILY_LIMIT` | `5` | 한 사람이 하루에 남길 수 있는 질문 수(UTC 기준). `0`이면 제한 없음 |
| Secret `QUESTIONS_TOKEN` | 없음 | 예약 작업이 `/feed/questions`를 읽는 토큰(§5). 없으면 그 경로는 503 |
| `ratelimits[0].simple` | 60초에 5회 | 로그인 계정별 피드백·질문 호출 제한(위치마다 대략 적용) |
| `assets.run_worker_first` | `["/api/*", "/feed/*"]` | API와 예약 작업 피드만 Worker 코드가 처리, 나머지는 정적 파일 |

## 무료 한도와 운영 메모

- 요청: 하루 100,000회. 정적 파일은 무료·무제한. Workers AI: 하루 10,000 Neurons(초과 시 그날 실패, 요금 없음, UTC 0시 = 한국 오전 9시 초기화).
- D1: 하루 읽기 500만 행·쓰기 10만 행, DB당 500 MB. 학습 기록은 계정당 1행이고, 연속 편집은 2.5초 단위로 묶어 씁니다.
- 로그: **Workers & Pages** → `curio` → **Logs**(observability 켜짐). AI 사용량: **AI** → **Workers AI**.
- 로컬 검사: `npm run check`(로그인 없이 묶음·바인딩 확인). `npm run dev`는 `.dev.vars`에 `DEV_USER=본인이메일`을 넣으면 localhost에서만 로그인 없이 API를 시험할 수 있습니다(배포 주소에서는 무시).
