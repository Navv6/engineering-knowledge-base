# 피드백 Worker 배포 안내 (Cloudflare Workers AI)

학습 페이지(GitHub Pages)의 "30초 설명"을 **키 입력 없이** AI가 평가하도록, 이 Worker를 Cloudflare 무료 플랜에 한 번 배포합니다. Workers AI를 바인딩으로 부르므로 **API 키나 비밀값이 필요 없습니다.** 결정 근거는 `docs/decisions/ADR-007-workers-ai-feedback.md`.

## 준비물

- Cloudflare 계정(무료 플랜). Workers AI 무료 한도(하루 10,000 Neurons) 안에서 쓴다.
- PC에 Node.js 22.12 이상, 이 저장소 clone

## 배포 (PC에서, 처음 한 번)

```bash
cd worker
```

```bash
npm ci
```

```bash
npx wrangler login
```

브라우저가 열리면 Cloudflare에 로그인하고 권한을 허용합니다.

```bash
npm run deploy
```

처음 배포하면 `workers.dev` 하위 도메인을 정하라고 물을 수 있습니다. 끝나면 `https://ekb-feedback.<하위도메인>.workers.dev` 주소가 출력됩니다.

## 사이트에 연결

1. 저장소의 `content/feedback.json`에서 `worker_url`에 위 주소를 넣습니다(비밀값이 아니므로 커밋해도 됩니다).
2. 커밋·푸시하면 GitHub Pages가 다시 빌드되고, 설명집의 "30초 설명"에 **AI 피드백 받기 (Gemma 4)** 버튼이 나타납니다.
3. 커밋 전에 먼저 확인하려면, 배포된 학습 페이지에서 브라우저 개발자 도구 콘솔에 아래를 입력하고 새로고침합니다(이 브라우저에만 적용).

```js
localStorage.setItem('ekb.feedback.worker_url', 'https://ekb-feedback.<하위도메인>.workers.dev')
```

## 설정 바꾸기 (`wrangler.jsonc`)

| 값 | 기본 | 설명 |
|---|---|---|
| `vars.MODEL` | `@cf/google/gemma-4-26b-a4b-it` | 무료 플랜 모델. 품질이 부족하면 `@cf/openai/gpt-oss-120b` 등으로 바꾸고 다시 `npm run deploy` |
| `vars.ALLOWED_ORIGINS` | `https://navv6.github.io` | 호출을 허용할 사이트 출처(쉼표 구분) |
| `vars.MAX_TOKENS` | `3000` | 응답 최대 토큰(추론 토큰 포함) |
| `ratelimits[0].simple` | 60초에 5회 | IP별 호출 제한(Cloudflare 위치마다 대략적으로 적용) |

`content/feedback.json`의 `model_label`은 버튼에 보이는 이름입니다.

## 운영 메모

- 무료 플랜에서 하루 10,000 Neurons를 넘으면 그날은 요청이 실패하고 사이트에 "오늘의 무료 AI 사용량을 다 썼습니다"가 보입니다. 요금은 생기지 않습니다(UTC 0시 = 한국 시간 오전 9시 초기화).
- 사용량은 Cloudflare 대시보드 → AI → Workers AI에서 봅니다. 로그는 Workers & Pages → ekb-feedback → Logs(observability 켜짐).
- Workers AI는 입력·출력을 저장하지 않고 모델 학습에 쓰지 않는다고 문서에 적혀 있습니다(data-usage).
- 로컬 검사: `npm run check`(로그인 없이 묶음·바인딩 확인). 실제 모델 호출은 계정이 필요합니다.
