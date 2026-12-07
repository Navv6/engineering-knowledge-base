---
name: ekb-visualization
description: Engineering Knowledge Base 설명집에 검증된 선언형 공학 시각화(```viz) 블록을 추가하거나 고칠 때, 또는 새 시각화 유형·모델을 엔진에 등록할 때 사용한다. 등록 유형 선택, 모델 가정, 수치 검산, 콘텐츠 검증, 브라우저 테스트를 포함한다.
---

# EKB Visualization Authoring

Interactive Knowledge Engine(2026-12-07 M0~M2)이 설치된 뒤의 프로젝트 로컬 스킬이다. 원본 초안은 `docs/ike/`의 패키지에 있으며, 실제 Registry 경로에 맞게 고쳤다.

## A. 콘텐츠에 블록 추가(매일 작성·검수)

1. `AUTOMATION.md` §3-3, `docs/VISUALIZATION_CATALOG.md`(자동 생성), `docs/decisions/ADR-005-data-contract.md`, 예시 글(`content/articles/ME-SOLID-001.md` 등)을 읽는다.
2. 학습 목표를 한 문장으로 정리한다. 조작에 따른 관계를 설명할 수 없다면 정적 설명을 선택한다.
3. 카탈로그에서 `enabled`(모델 사용) 또는 `legacy`(기존 data-viz 연결)인 type/model만 고른다. 없으면 본문은 정상 작성하고 `content/runs/*.json`의 notes에 신규 유형 제안을 남긴다.
4. 모델의 입력 키·단위·유효 범위는 `src/visualization/models.js`에서 확인한다. 슬라이더 범위는 그 안쪽이어야 한다. raw HTML·URL·`<`·`>`·실행 코드는 쓰지 않는다.
5. `checks`: 기본값 상태 1개 이상 + 경계·대표 사례. 기대값은 공식으로 독립 계산한다(모델 출력을 베끼지 않는다). 본문 예제·`fallback`·checks의 숫자를 맞춘다.
6. 읽기 단계, 설명집 ID, 링크, 이해 확인, 출처, 복습 흐름을 유지한다. 프로젝트 사례는 `content/profile.json`의 확인된 사실만 쓴다.
7. `npm run validate` → `npm run build` → `npm run test:unit` → `npm run test:e2e`. 실패하면 게시하지 않는다. 미확인 결과를 PASS로 적지 않는다.

## B. 엔진에 유형·모델 등록(개발 작업, 매일 실행에서는 하지 않음)

1. 모델: `src/visualization/models.js`의 `MODELS`에 순수 함수 추가(vars 단위·범위·기본값, outputs, assumptions, 필요 시 validate). NaN·범위 밖 결과를 정상값으로 내보내지 않는다.
2. 독립 기준값 테스트를 `tests/visualization.test.mjs`에 추가(손계산·표준값, 경계, 무효 입력).
3. 렌더러: `src/visualization/types.js`의 `RENDERERS`에 `setup(ctx)`(배율 고정)과 `draw(g, {values, outputs, s, heads, uid})`(모델 출력만 사용, textContent만 사용, 색은 CSS 변수).
4. 카탈로그: `src/visualization/catalog.js`에서 해당 유형을 `enabled`로, `models`에 모델 ID. `npm run catalog`로 문서 갱신.
5. 실제 글 1편 이상에 적용하고 E2E에 슬라이더→값·도형 변화→reset, 모바일 390/320px, axe 검사를 추가한다. 번들 최상위 이름이 겹치면 빌드가 멈춘다(ADR-001).
6. 새 외부 라이브러리는 ADR(버전·라이선스·번들 크기·Artifact 호환·fallback) 없이 추가하지 않는다(ADR-003).
