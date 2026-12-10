# 학습 노트 서버 배포 안내 (Cloudflare 무료 플랜)

이 Worker 하나가 **학습 페이지(정적 `dist/`)와 API를 함께** 제공합니다. 결정 근거는 `docs/decisions/ADR-008-learning-note-hosting.md`, AI 피드백은 `ADR-007`.

| 단계 | 내용 | 누가 |
|---|---|---|
| 1 | 학습 페이지 + `/api/feedback`(Workers AI, 키 없음)를 한 주소에서 제공 | 코드 완료 |
| 2 | GitHub에 푸시하면 자동 배포(Workers Builds) | 사용자: 대시보드에서 연결 |
| 3 | Cloudflare Access 로그인(본인만 접속) | 사용자: 대시보드에서 설정 |
| 4 | 기기 간 학습 기록 동기화(D1, `/api/state`, 로그인 계정별) | 코드 완료 |

API는 Access 로그인 없이는 401을 돌려줍니다. 3단계를 마치기 전에는 페이지는 보이지만 AI 피드백·동기화는 꺼진 상태(이 브라우저 저장)로 동작합니다. AI 사용량이 남에게 소진되지 않도록 일부러 이렇게 만들었습니다.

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

## 3. Access 로그인

1. Zero Trust가 꺼져 있으면 대시보드에서 먼저 켭니다(무료 플랜, 안내에 따라 팀 이름을 정함 → 팀 도메인 `https://<팀이름>.cloudflareaccess.com`).
2. **Workers & Pages** → `curio` → **Access** 탭 → **Protect this Worker behind Access** → **All traffic** → 정책에서 본인 이메일만 허용 → **Apply Access**.
3. **Zero Trust** → **Access controls** → **Applications** → 방금 생긴 앱 **Edit** → **Additional settings**에서 **Application Audience (AUD) Tag**를 복사합니다.
4. `worker/wrangler.jsonc`의 `vars`에 넣고 커밋·푸시합니다(둘 다 비밀값 아님, 자동 배포가 반영).

```jsonc
"ACCESS_TEAM_DOMAIN": "https://<팀이름>.cloudflareaccess.com",
"ACCESS_AUD": "<복사한 AUD 태그>"
```

- 대시보드에서 변수를 직접 넣으면 다음 자동 배포 때 `wrangler.jsonc` 값으로 덮어써집니다. 반드시 파일에 넣으세요.
- 정적 자산이 있는 Worker는 `ctx.access`를 받지 못하므로(문서 명시), Worker가 `Cf-Access-Jwt-Assertion` 토큰을 팀 공개키로 직접 검증합니다(서명·`iss`·`aud`·만료).

## 4. 기기 간 동기화 확인

1. 배포 주소에 로그인해 열면 상단 배지가 **저장: 계정(동기화)**로 바뀝니다.
2. 다른 기기에서 같은 계정으로 로그인하면 같은 기록이 보입니다(더 최근 저장이 이깁니다).
3. 기존 아티팩트·GitHub Pages 기록 옮기기: 예전 화면의 **학습 설정 → 내보내기**로 JSON을 받고, 새 주소의 **학습 설정 → 가져오기**로 넣습니다.
4. 서버 저장이 실패하면(로그인 만료 등) 배지가 **동기화 실패**로 바뀌고 이 브라우저에는 계속 저장됩니다. 새로고침해 다시 로그인하면 됩니다.

## 설정 (`wrangler.jsonc`)

| 값 | 기본 | 설명 |
|---|---|---|
| `vars.MODEL` | `@cf/google/gemma-4-26b-a4b-it` | 무료 플랜 모델 |
| `vars.MODEL_LABEL` | `Gemma 4` | 버튼에 보이는 이름 |
| `vars.MAX_TOKENS` | `3000` | 응답 최대 토큰 |
| `ratelimits[0].simple` | 60초에 5회 | 로그인 계정별 피드백 호출 제한(위치마다 대략 적용) |
| `assets.run_worker_first` | `["/api/*"]` | API만 Worker 코드가 처리, 나머지는 정적 파일 |

## 무료 한도와 운영 메모

- 요청: 하루 100,000회. 정적 파일은 무료·무제한. Workers AI: 하루 10,000 Neurons(초과 시 그날 실패, 요금 없음, UTC 0시 = 한국 오전 9시 초기화).
- D1: 하루 읽기 500만 행·쓰기 10만 행, DB당 500 MB. 학습 기록은 계정당 1행이고, 연속 편집은 2.5초 단위로 묶어 씁니다.
- 로그: **Workers & Pages** → `curio` → **Logs**(observability 켜짐). AI 사용량: **AI** → **Workers AI**.
- 로컬 검사: `npm run check`(로그인 없이 묶음·바인딩 확인). `npm run dev`는 `.dev.vars`에 `DEV_USER=본인이메일`을 넣으면 localhost에서만 로그인 없이 API를 시험할 수 있습니다(배포 주소에서는 무시).
