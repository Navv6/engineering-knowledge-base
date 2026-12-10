# ADR-006: 30초 설명 피드백 — GitHub Pages는 Gemini API(BYOK), 아티팩트는 Claude sample

- 날짜: 2026-12-09 · 상태: 채택(브랜치 `feature/feedback-artifact`, main 미병합)
- **2026-12-10 폐기**: 기본 엔진이 학습 노트 서버(Workers AI, 로그인 회원)로 바뀌어 Gemini BYOK 코드(`src/gemini.js`, 설정 화면, 테스트)를 제거했다(ADR-008 변경 기록). 이 문서는 당시 판단 기록으로 남긴다.
- 결정자: 사용자("학습 내용은 공개되어도 괜찮아", "Gemini 무료 API를 이용하는 건 어때" → "그렇게 해 보자")

## 배경

- 단일 HTML이 13.9 MB이고 Claude 아티팩트 한도는 16 MB다(`docs/IKE_STATUS.md` 5절). 크기를 키우는 것은 글 본문이다(MathML 사본만 약 2.17 MB). 3D 지도 코드는 약 11 KB라 대책이 아니다.
- 아티팩트만의 기능은 "30초 설명" Claude 피드백(sample)과 계정 저장(db)이다. GitHub Pages에서는 피드백 버튼이 숨겨져 있었다.
- 사용자가 학습 내용 공개를 허용했다. 저장소는 이미 public이다.

## 검토한 선택지

| 선택지 | 판단 |
|---|---|
| A. 아티팩트 유지 + 크기 축소(MathML 정리, 본문 분리) | 보류. 비공개 유지가 필요할 때의 대안 |
| B. 학습은 Pages, 피드백만 아티팩트(전용판 155 KB) | 시안까지 구현 후 **폐기**. 기록이 두 곳(Pages localStorage / 아티팩트 db)으로 나뉘고 화면 전환이 생긴다 |
| C. Pages에서 Gemini API 호출, 키를 코드에 포함 | **기각**. 공개 사이트에 키가 노출된다 |
| D. 중계 서버(Cloudflare Workers 등)가 키 보관 | 보류. 외부 서비스·남용 방지가 늘어난다. 사용자 1명에게 과함 |
| **E. Pages에서 Gemini API 직접 호출, 사용자가 자기 키를 브라우저에 입력(BYOK)** | **채택** |

## 결정

- 피드백 엔진 선택 순서: Claude 아티팩트 안이면 `sample`(아티팩트 CSP가 외부 호출을 막음) → 그 밖에서 Gemini 키가 있으면 Gemini → 둘 다 없으면 "학습 설정에서 키 입력" 안내.
- 프롬프트는 두 엔진이 같은 문장을 쓴다(`src/feedback-prompt.js`). 핵심 요약은 빌드 때 평문으로 뽑고 수식은 TeX 원문(`$…$`)으로 둔다(`scripts/lib.mjs#summaryTextOf`). 기존에는 KaTeX의 HTML·MathML 텍스트가 섞여 들어갔다.
- 호출: SDK 없이 REST `POST /v1beta/models/{model}:streamGenerateContent?alt=sse`(`src/gemini.js`). **새 의존성·CDN 없음.**
  - 키는 `x-goog-api-key` 헤더로만 보내고 URL에 넣지 않는다. `referrerPolicy: no-referrer`.
  - 모델 기본값 `gemini-4-hydrogen`(사용자 지정, 아래 실측). 모델 이름은 자주 바뀌므로 설정에서 바꿀 수 있다. 빠른 대안은 `gemini-3.5-flash`.
  - `thought` 부분은 출력에서 제외. 안전 차단·빈 응답·HTTP 400/401/403/404/429/5xx를 한국어 안내로 바꾼다.
- 키 저장: 학습 기록과 **다른** localStorage 키 `ekb.gemini.v1`. 학습 기록 스키마(`ekb.state.v1`)는 바꾸지 않았고, 내보내기·아티팩트 db·저장소에 키가 들어가지 않는다(E2E로 확인).

## 근거(실측)

- CORS: 2026-12-09 이 컨테이너에서 `OPTIONS …/models/gemini-flash-latest:streamGenerateContent?alt=sse`에 `Origin: https://navv6.github.io`, `Access-Control-Request-Headers: content-type,x-goog-api-key`로 보냄 → **HTTP 200**, `access-control-allow-origin: https://navv6.github.io`, `access-control-allow-headers: content-type,x-goog-api-key`. 브라우저 직접 호출이 허용된다.
- 키 없는 GET은 Google이 403 `PERMISSION_DENIED`로 응답(프록시 차단이 아니라 실제 서버 응답).
- 실제 키 시험(2026-12-09, 사용자 키, 이 컨테이너에서 curl. 키는 파일·저장소에 남기지 않음):
  - 모델 목록 조회 성공(키 유효). generateContent 가능한 Flash 계열에 `gemini-flash-latest`, `gemini-2.5-flash`, `gemini-3.5-flash`, `gemini-3.5-flash-lite` 등이 있었다.
  - `gemini-flash-latest`: **503** "high demand"(일시 과부하, 두 번 연속).
  - `gemini-2.5-flash`: **404** "no longer available to new users".
  - `gemini-3.5-flash`: **200**, 12.6초. ME-SOLID-001 프롬프트로 형식(1~3번)을 지킨 피드백을 받았고, 일부러 넣은 오류("항상 비례한다")를 후크 법칙 성립 조건 근거로 지적했다. → 처음 기본값으로 채택, 503·404 안내 문구에 모델 변경을 안내.
  - `gemini-4-hydrogen`(사용자 지정으로 기본값 변경): 모델 정보상 지원 방식은 generateContent·countTokens·batchGenerateContent, `thinking: true`. 실제 `streamGenerateContent?alt=sse`는 **200, 28.9초**, 생각 토큰 4,001개(응답 토큰보다 훨씬 많음). 같은 시점 non-stream 호출은 503. 느리고 무료 한도를 더 쓰는 대신 사용자가 선택했다.

## 미검증·위험

- 실제 브라우저(Pages 출처)에서의 호출은 병합 전이라 아직 하지 않았다. 서버 호출과 CORS는 각각 확인했다. 모델 공급 상황은 바뀔 수 있으므로 첫 사용 때 "연결 시험"으로 확인한다.
- 무료 등급 약관(입력·응답의 제품 개선 이용, 사람 검토 가능)과 한도는 기억에 근거한 서술이다. ai.google.dev가 이 환경에서 열리지 않아 원문 대조를 못 했다. 설정 화면에 "개인정보를 쓰지 말 것"을 적었다.
- 키는 브라우저 저장소에 평문으로 남는다. 같은 출처(navv6.github.io)의 다른 페이지 스크립트가 읽을 수 있다. 사용자 본인의 다른 Pages 저장소가 같은 출처를 쓰므로, 그 저장소들에 신뢰할 수 없는 스크립트를 두지 않는 것이 전제다. AI Studio에서 키에 API 제한(Generative Language API만)을 걸 것을 권장한다.
- Pages의 학습 기록은 기기마다 따로다. 기존 아티팩트 기록은 아티팩트 학습 설정에서 내보낸 뒤 Pages에서 가져오기로 옮긴다.

## 이후

- 기존 아티팩트(전체판)는 기록 이전이 끝날 때까지 유지한다. 예약 작업의 아티팩트 게시 단계를 빼는 것은 사용자 확인 대상이다.
