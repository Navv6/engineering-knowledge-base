# guides — 콘텐츠 작성 규칙의 단일 기준

이 저장소에는 두 예약 작업이 콘텐츠를 쓴다. 규칙은 이 폴더 한 곳에서 관리하고, `AGENTS.md`(Codex·GPT)와 `AUTOMATION.md`(Claude)는 여기를 가리키기만 한다.

## 담당 영역 (2026-12-10 사용자 결정)

| 담당 | 쓰는 것 | 고칠 수 있는 파일 | 절차서 |
|---|---|---|---|
| **Claude** 예약 작업 (매일 05:44 KST) | 공학 설명집: 기초·실무·기술 동향. 보안까지 포함 | `content/articles/`, `content/concepts.json`, `content/runs/`, 공학 문서 대상 검수 요청 처리 | `AUTOMATION.md` |
| **GPT** 예약 작업 (매일 13:44 KST 권장) | 도메인 노트: 산업·경제·심리·역사·교양·생활 | `content/domain/`, `content/domain-concepts.json`, `content/domain-runs/`, `content/reviews/`(요청 작성), 도메인 노트 대상 검수 요청 처리 | `guides/DOMAIN_AUTOMATION.md` |
| 사용자 | 방향 결정, GPT PR 병합, `needs-human` 판단 | 전부 | — |

- 서로 상대 영역의 파일을 고치지 않는다. 상대 영역에서 오류를 발견하면 **검수 요청**을 남긴다(`guides/REVIEWS.md`).
- 화면·빌드·검증 코드(`src/`, `scripts/`, `tests/`)는 예약 작업이 고치지 않는다(별도 개발 작업).

## 문서 목록

| 파일 | 내용 |
|---|---|
| `DOMAIN_AUTOMATION.md` | GPT 예약 작업 절차: 후보 선정 → 작성 → 검증 → PR |
| `REVIEWS.md` | 교차 검수 요청 형식과 처리 규칙 |
| `fields/*.md` | 분야별 작성·검수 기준(분야 라우팅). 노트를 쓰기 전에 해당 분야 파일을 읽는다 |

## 분야 라우팅

도메인 개념의 `discipline`이 분야를 정한다. 쓰기 전에 아래 파일을 읽고 그 기준을 따른다.

| discipline | 분야 | 가이드 |
|---|---|---|
| `IND` | 산업 도메인(제조·물류·기업 시스템) | `fields/industry.md` |
| `ECON` | 경제·경영 | `fields/economics-business.md` |
| `PSY` | 심리·사회 | `fields/psychology-society.md` |
| `HIST` | 역사 | `fields/history.md` |
| `GEN` | 교양·기타(과학 교양·문화 등) | `fields/general.md` |
| `LIFE` | 생활·건강 | `fields/life-health.md` |

여러 분야에 걸치면 **주 분야 하나**를 `discipline`으로 정하고, 보조 분야는 `tags`와 본문 `다른 지식과의 연결` 절에 적는다. 분야를 새로 만들지 말고 가장 가까운 분야에 넣는다. 질문이 계속 쌓이는 분야만 나중에 사용자와 상의해 세분화한다.

## 공통 원칙(모든 콘텐츠)

1. **정확성이 분량보다 우선**이다. 확인하지 못한 사실은 쓰지 않거나 "확인 필요"로 표시한다.
2. URL·저자·연도·수치를 지어내지 않는다. 책·논문은 서지 정보로 쓴다.
3. 사용자의 경력·프로젝트 사실은 `content/profile.json`에서 `verified_by_user: true`인 항목만 인용한다.
4. 민감 분야(건강·법률·투자)는 일반 정보만 다루고 개인 상황 판단을 하지 않는다.
5. 독자는 비전공자다. 처음 나오는 용어는 그 자리에서 풀이한다.
