# REVIEWS — 교차 검수 요청

두 예약 작업은 서로의 영역 파일을 고치지 않는다. 상대 영역에서 오류로 보이는 곳을 발견하면 **검수 요청 파일**을 남기고, 그 영역 담당이 직접 확인한 뒤 반영한다.

| 대상 문서 | 요청을 남기는 쪽 | 처리하는 쪽 |
|---|---|---|
| 공학 설명집 (`content/articles/`) | GPT, 사용자 | Claude 예약 작업 |
| 도메인 노트 (`content/domain/`) | Claude(주간 검수 때), 사용자 | GPT 예약 작업 |

## 1. 파일 형식

`content/reviews/RV-<YYYYMMDD>-<NN>.json` (NN은 그날 01부터). `npm run validate`가 형식을 검사한다. 아래는 형식 설명용 가상의 예시이며 실제 오류가 아니다.

```json
{
  "id": "RV-20261212-01",
  "from": "gpt",
  "target": "ME-SOLID-001",
  "location": "§6 단계별 계산, 두 번째 예제",
  "current": "σ = F / A = 1000 N / 20 mm² = 5 MPa",
  "proposed": "σ = 1000 N / 20 mm² = 50 MPa",
  "reason": "1 N/mm² = 1 MPa이므로 1000/20 = 50 MPa. 본문 값이 10배 작음",
  "evidence": "단위 환산 검산: 1000 ÷ 20 = 50, N/mm² = MPa",
  "status": "open",
  "created_at": "2026-12-12"
}
```

- `from`: `gpt` / `claude` / `user`
- `status`: `open` → `accepted`(반영) / `rejected`(기각) / `needs-human`(사용자 판단 필요)
- 처리하면 `resolution`을 덧붙인다: `{ "by": "claude", "date": "2026-12-13", "note": "직접 재계산해 확인, §6 수정·version 2" }`

## 2. 요청을 남기는 규칙

- **근거(`evidence`)가 필수**다. 단위 검산, 다시 한 계산, 출처의 해당 부분처럼 처리하는 쪽이 따라 확인할 수 있어야 한다. "이상해 보인다"는 요청하지 않는다.
- 하루 최대 2건. 링크하거나 참고하면서 본 문서에 한정하고, 전수 감사는 하지 않는다.
- 같은 대상·위치에 `open` 요청이 있으면 새로 만들지 않는다.

## 3. 처리 규칙

1. 실행 시작 시 `node scripts/next-candidates.mjs`(Claude) 또는 `--domain`(GPT)의 `open_reviews`를 확인한다. 하루 최대 2건.
2. **요청을 그대로 믿지 않는다.** 직접 다시 계산하고 정의와 출처를 대조한다.
3. 판정:
   - 맞으면 문서를 고치고 `version` +1, `updated_at` 오늘 → `accepted`
   - 틀리면 이유를 적고 → `rejected`
   - 관례가 여럿이라 둘 다 맞을 수 있거나(부호 규약, 정의 차이) 판단 근거가 부족하면 → `needs-human`
4. `resolution`을 쓰고 실행 기록(`reviews_resolved` 또는 Claude 기록의 `notes`)에 ID를 남긴다.
5. 처리된 요청 파일은 지우지 않는다. 쌓이면 지적의 적중률을 볼 수 있다.
