# ADR-007: 30초 설명 기본 피드백 엔진 — Cloudflare Worker + Workers AI(키 없음)

- 날짜: 2026-12-09 · 상태: 채택, **배포 구성은 ADR-008로 대체**(Workers AI·프롬프트·스트림 처리는 유지, 별도 Worker·출처 허용 목록·`content/feedback.json`은 폐기) · 브랜치 `feature/feedback-artifact`
- 결정자: 사용자("클라우드플레어 무료 플랜에서 제공되는 무료 LLM을 이용하는 건 어때" → "응", Cloudflare 계정 생성)
- 관련: ADR-006(Gemini BYOK)은 **선택 엔진**으로 유지

## 배경

- 사용자 요구: 사이트에서 키를 입력하지 않고 AI 피드백을 받는다.
- 키를 빌드에 넣는 방식은 공개 저장소·공개 페이지에 키가 노출되어 기각(ADR-006 C안).
- Gemini 4 Hydrogen 무료 한도는 **하루 20회·분당 5회**(사용자 AI Studio 화면). 공개 중계 서버로 열면 남이 쉽게 소진한다.

## 근거(공식 문서 원본, cloudflare/cloudflare-docs 2026-12-09 커밋에서 읽음. developers.cloudflare.com은 이 환경에서 차단)

| 항목 | 내용 | 파일 |
|---|---|---|
| Workers 무료 | 하루 100,000 요청, 요청당 CPU 10 ms(**fetch 대기는 CPU 시간 아님**), HTTP 요청 실행 시간 상한 없음(클라이언트 연결 중 스트리밍 가능), 하위 요청 50 | workers/platform/limits.mdx |
| Workers AI 무료 | **하루 10,000 Neurons**, UTC 00:00 초기화. 무료 플랜은 넘으면 실패(더 쓰려면 유료 가입) → 요금 위험 없음 | workers-ai/platform/pricing.mdx |
| 분당 한도 | 텍스트 생성 300 rpm(유료 전용 모델 제외) | workers-ai/platform/limits.mdx |
| 데이터 | Zero data retention, No training | workers-ai/platform/data-usage.mdx |
| 유료 전용 모델 | `require_workers_paid`: DeepSeek V4 계열, GLM-5.x, Kimi, Inkling | workers-ai-models/*.json |
| Gemma 4 26B A4B | 컨텍스트 256K, 추론형, `chat_template_kwargs.enable_thinking`(기본 true), 스트림은 `text/event-stream`, 응답은 OpenAI chat completions 형식 | workers-ai-models/gemma-4-26b-a4b-it.json |
| Rate Limiting 바인딩 | `ratelimits[{name, namespace_id(정수 문자열), simple{limit, period(10|60)}}]`, 위치별·대략적, Wrangler 4.36+ | workers/runtime-apis/bindings/rate-limit.mdx |

모델 선택(피드백 1회 = 입력 약 800, 출력 500~2,000토큰 가정, 추정):

| 모델 | Neurons/M(입력/출력) | 하루 횟수 |
|---|---|---|
| **gemma-4-26b-a4b-it(채택)** | 9,091 / 27,273 | 약 160~470 |
| gpt-oss-120b | 31,818 / 68,182 | 약 60~170 |
| llama-4-scout-17b-16e | 24,545 / 77,273 | 약 170 |
| qwen3.8-27b | 40,909 / 290,909 | 약 16~55 |

Gemma 4는 무료 플랜에서 쓸 수 있고 가장 싸며 다국어·추론형이다. 품질이 부족하면 `vars.MODEL`만 바꾼다.

## 결정

- `worker/`(별도 package.json, devDependency `wrangler` **4.168.0** 고정, MIT OR Apache-2.0, 2026-11-24 배포판으로 2주 이상 지남). 사이트 빌드·CI(`npm ci`)에는 영향 없음.
- Worker(`worker/src/index.js`):
  - `POST /feedback`만 받는다. 허용 출처(`ALLOWED_ORIGINS`) 외 403, OPTIONS 사전 요청 204.
  - **임의 프롬프트를 받지 않는다.** `{title, objectives, summaryText, text}`만 받아 길이 검사(제목 200, 목표 12개×300, 요약 4,000, 설명 20~2,000자) 후, 사이트와 같은 `src/feedback-prompt.js`로 Worker 안에서 프롬프트를 만든다. → 범용 무료 LLM 중계로 악용되지 않는다.
  - IP별 60초 5회(Rate Limiting 바인딩, 대략적). 본문 16 KB 초과 413.
  - 모델 스트림(구형 `response` / 신형 `choices[].delta.content`)을 `data: {"t"}`·`{"done"}`·`{"error"}` 단순 형식으로 바꾼다. 추론 조각(`reasoning_content`)은 버린다.
  - 모델 호출 오류 중 한도 소진은 429 "오늘의 무료 AI 사용량", 그 밖은 502.
- 사이트: `src/ai-worker.js`, 주소는 `content/feedback.json#worker_url`(비밀 아님, https만). 배포 확인용으로 localStorage `ekb.feedback.worker_url` 덮어쓰기.
- 엔진 순서: Claude 아티팩트 sample → (이 브라우저에 있으면) Gemini 키 → **Worker(기본)** → 설정 안내.

## 검증

- `wrangler deploy --dry-run`: 묶음 7.46 KiB, 바인딩 `env.AI`, `env.RATE_LIMITER (5 requests/60s)`, vars 3개 인식.
- 단위(`tests/worker.test.mjs` 9건): 출처, 입력 검사, 임의 프롬프트 무시, 스트림 변환·추론 제외, 403/404/405/400/429/OPTIONS, 한도 소진 429·기타 502, 빈 응답, 사이트 클라이언트.
- E2E 3건: 키 없이 피드백(전송 필드에 prompt 없음), 429·스트림 오류 문구, Gemini 키 우선.

## 미검증·위험

- **실제 배포와 실제 모델 응답(한국어 품질, 응답 시간, 1회 Neurons)은 미검증**: Cloudflare 로그인이 필요하고 이 환경은 Cloudflare 호스트가 차단되어 있다. 배포 후 기존 시험 문장(틀린 Big-O 설명, 응력·변형률)으로 Gemini 결과와 비교한다.
- 출처 확인은 브라우저가 아닌 클라이언트가 흉내 낼 수 있고 호출 제한은 대략적이다. 최악은 그날 무료 한도 소진(요금 없음). 남용이 보이면 접속 암호(사이트에 한 번 입력)나 Turnstile을 추가한다.
- Workers AI 모델 목록·가격은 바뀐다. 일부 모델은 `planned_deprecation_date`가 있다(Gemma 4는 표시 없음, 2026-12-09).
