# DOMAIN_AUTOMATION — 도메인 노트 매일 작성 절차 (GPT 예약 작업)

GPT 예약 작업이 매번 이 순서를 따른다. 원칙: **검증을 통과한 노트만 PR로 올린다. 하루 1편. 정확성이 분량보다 우선.**

- 저장소: GitHub `Navv6/engineering-knowledge-base` (공개 저장소). 기준 브랜치 `main`.
- 공통 규칙과 담당 영역: `guides/README.md`. **공학 설명집(`content/articles/`)과 `content/concepts.json`은 고치지 않는다.**

## 1. 준비

1. `main` 최신 상태에서 작업 브랜치 `gpt/domain-<YYYYMMDD>`를 만든다(KST 날짜).
2. `npm ci && npm run validate && npm run test:unit`으로 기준 상태를 확인한다. 실패하면 콘텐츠를 추가하지 말고 §7로.
3. `content/domain-runs/`에 오늘 날짜 기록이 있고 status가 success면 새 노트를 쓰지 않는다(중복 방지).

## 2. 후보 선정

```bash
node scripts/next-candidates.mjs --domain
```

1. `open_reviews`가 있으면 먼저 처리한다(도메인 노트 대상 검수 요청, `guides/REVIEWS.md` §3). 하루 최대 2건.
2. `pick`을 오늘 주제로 쓴다. `pick.has_draft`가 true면 그 초안을 이어서 완성한다.
3. 후보가 비었으면(`remaining: 0`) `content/domain-concepts.json`에 새 개념을 3~5개 추가하고 그중 하나를 쓴다.
   - 우선순위: ① 산업 도메인(`IND`)·경제·경영(`ECON`) 중 FDE(고객 현장에 파견되는 엔지니어)가 현장을 이해하는 데 필요한 것 → ② 그 외 분야를 고르게.
   - 형식: 기존 항목과 같은 키(`id`, `title_ko`, `title_en`, `aliases`, `discipline`, `tags`, `planned_article`). `id`는 소문자-하이픈, `planned_article`은 `<분야>-<주제>-<번호>`(예: `IND-MRO-001`).
   - 선행 관계(`prerequisite`)는 실제로 먼저 알아야 하는 경우만. 공학 개념과 이어지면 `related`로 연결한다.
   - `npm run validate`로 별칭 중복 경고를 확인한다. 공학 개념과 별칭이 겹치면 별칭을 고친다.

## 3. 분야 라우팅

`pick.discipline`에 해당하는 `guides/fields/<분야>.md`를 읽고 그 기준(필수로 다룰 것, 출처 기준, 금지 사항)을 따른다. 매핑은 `guides/README.md`.

## 4. 작성

```bash
npm run new -- <ID> <concept-id> domain
```

`content/domain/<ID>.md` 초안이 생긴다. 공개된 노트가 있으면 하나를 먼저 읽어 형식·문체를 맞춘다(예: `content/domain/IND-ERP-001.md`).

### 프론트매터(JSON)

| 키 | 규칙 |
|---|---|
| `track` | `"domain"` 고정 |
| `difficulty` | `입문` / `중급` / `심화` |
| `depth` | `L1`~`L4` 중 해당 단계 |
| `reading_minutes` | 8~20 |
| `objectives` | 읽고 나서 할 수 있는 것 3~5개 |
| `related_articles` | 이어서 읽을 **공개된** 공학 설명집 ID 0~4개. 억지로 채우지 않는다 |
| `tags` | 보조 분야와 키워드 |
| `sources` | 2개 이상. 형식은 아래 출처 규칙 |
| `status` | 다 쓰면 `"published"`, `verified_at`·`updated_at`은 오늘(KST) |

### 본문 절 (검증기가 확인하는 필수 절은 ★)

```
## 0. 한눈에 보기 (입문)          ★  한 줄 요약 · 쉬운 설명(비유 1개 이상) · 쉬운 확인 질문 2개
## 1. 핵심 요약                   ★  3~5문장
## 2. 배경과 맥락                 ★  왜 생겼나, 언제·어디서, 누가
## 3. 자세히 보기                     본론. 구조·과정·사례
## 4. 확실한 것과 논쟁 중인 것     ★  합의된 사실 / 해석이 갈리는 부분을 나눠서
## 5. 흔한 오해
## 6. 다른 지식과의 연결           ★  관련 공학 설명집·도메인 노트(ID로), FDE 현장에서 어떻게 쓰이는지
## 7. 이해 확인 질문               ★  2~4문항
## 8. 참고 자료
```

- 쉬운 확인 질문: `<details class="qa" data-type="easy"><summary>질문</summary>` + 빈 줄 + `**정답.** …` + `**해설.** …` + 빈 줄 + `</details>`. 2개 이상.
- 이해 확인 질문: 같은 형식에 `data-type="concept|judgment|applied"`. 2개 이상.
- 다른 문서를 ID로 언급할 때는 존재하거나 `planned_article`로 계획된 ID만 쓴다(검증기가 확인).
- 수식은 꼭 필요할 때만 `$…$`. 시각화(`viz`)·실행 블록(`runjs`)은 쓰지 않는다.
- 사용자 프로젝트와 연결할 때는 `content/profile.json`의 `verified_by_user: true` 사실만 인용하고, 근거가 없으면 쓰지 않는다.

### 출처 규칙

- 책·논문: `저자. 제목. 출판사/학술지, 권(호), 쪽, 연도` 형식의 `title`. URL을 만들지 않는다.
- URL은 이번 실행에서 직접 열어 내용을 확인한 공식 문서(정부·국제기구·표준기관·학회)만. 확인 못 하면 넣지 않는다.
- `source_type`: `textbook` / `paper` / `standard` / `official` / `encyclopedia` 중 하나.
- 수치(통계·연도·금액)는 출처와 기준 시점을 본문에 함께 쓴다.

## 5. 공학 설명집 교차 확인 (선택, 하루 최대 2건)

노트를 쓰며 **링크하거나 참고한 공학 설명집**에서 수식·정의·사실 오류로 보이는 곳을 발견하면, 그 파일을 고치지 말고 `content/reviews/`에 검수 요청을 남긴다(`guides/REVIEWS.md` §2). 공학 설명집 전체를 훑는 감사는 하지 않는다.

## 6. 검증과 PR

```bash
npm run validate && npm run build && npm run test:unit
```

1. 오류는 최대 2회 고친다. 그래도 실패하면 노트를 `status: "draft"`로 두고 기록에 남긴다.
2. 마지막 사실 점검: 연도·인물·수치·정의를 다시 확인하고, 의심스러운 서술은 삭제하거나 "확인 필요"로 표시한다.
3. 실행 기록 `content/domain-runs/<YYYY-MM-DD>T<HHMM>.json`을 쓴다(§8).
4. 커밋 `domain: <ID>` → 브랜치 푸시 → `main` 대상 **PR**을 연다. PR 본문에 노트 ID, 분야, 출처 목록, 검수 요청 여부를 적는다.
   - 처음 몇 주는 사용자가 PR을 읽고 병합한다. 직접 `main`에 푸시하지 않는다. force push 금지.
5. PR 확인(GitHub Actions `check`)이 실패하면 고쳐서 같은 브랜치에 다시 푸시한다.

## 7. 실패 처리

- 기준 상태가 실패하면 노트를 쓰지 않고, `status: "failed"` 기록만 PR로 올린다. 그것도 안 되면 아무것도 푸시하지 않고 결과로만 보고한다.
- 같은 날 이미 success 기록이 있으면 아무것도 만들지 않는다.

## 8. 실행 기록 형식

```json
{
  "run_id": "2026-12-11T1344",
  "agent": "gpt",
  "started_at": "2026-12-11T04:44:00Z",
  "finished_at": "2026-12-11T05:05:00Z",
  "status": "success | partial | failed | skipped",
  "created": ["IND-ERP-001"],
  "drafts": [],
  "concepts_added": [],
  "reviews_opened": [],
  "reviews_resolved": [],
  "errors": [],
  "notes": "선택: 다음 실행에 남길 메모"
}
```
