# Codex / Claude Code 추가 작업 지시서

기존 Navv6/engineering-knowledge-base 프로젝트를 **Interactive Knowledge Engine**으로 증분 확장한다. 기존 사이트를 재구축하지 않는다. 첨부한 `INTERACTIVE_KNOWLEDGE_ENGINE_PLAN.md`, `TOOLS_AND_REFERENCES.md`, `skills/ekb-visualization/SKILL.md`를 먼저 읽는다.

## 반드시 지켜야 할 규칙

- 실제 저장소 최신 HEAD, README, HANDOFF, AUTOMATION, package.json, src/viz.js, src/play.js, scripts/lib.mjs, scripts/build.mjs, tests, workflow를 확인한다. 기존 로컬 변경을 보존한다.
- 이미 구현된 시각화 5종과 runjs를 재사용한다. UI/UX·라우팅·학습 상태·복습·읽기 단계·일일 콘텐츠 생성·Pages 및 Artifact 배포 계약을 유지한다. 새 작업은 별도 브랜치에서 진행한다.
- 설치된 skill/plugin/MCP를 먼저 점검하고 적극 활용한다. GitHub에서 검증 가능한 오픈소스와 해당 버전 API를 조사하고 Playwright를 사용해 실제 브라우저에서 조작한다. Context7·공식 Playwright skill·GitHub 도구를 사용할 수 있으면 활용하되, 사용자 승인 없는 새 외부 연결, 토큰 등록, 설치, 결제, 권한 확대는 하지 않는다.
- 라이브러리의 라이선스, 출처, 버전, 보안, 호환성, 번들 비용을 비교하고 ADR에 기록한다. 기존 구현보다 유리할 때만 추가한다.
- 모델 수치의 정확성은 검산과 독립 단위 테스트로 검증한다. 단순 시각 효과를 실제 물리 해석으로 보고하지 않는다.
- 매일 새 코드 대신 등록된 타입·모델의 선언형 JSON을 생성하도록 설계한다. 미등록 유형은 제안으로 남기고 배포된 서비스는 유지한다.

## 수행 순서

1. M0: `git status`, HEAD, baseline `npm ci`, `npm run validate`, `npm run build`, `npm run test` 및 실제 스크립트 조사. 실패/제약을 기록하고 새로운 개발과 분리한다. 제안 문서와 현 코드의 차이를 정리한다.
2. M1: 기존 5종 호환, Registry, schema, 순수 모델, 공통 상태·컨트롤, static fallback, 다중 인스턴스, 수치/보안 테스트를 구현한다. 기존 기능을 동일하게 유지한다.
3. M2: EDIE 교육 모델(인장, 스프링, 평행 틈새 유량, 끼워맞춤, 나사 리드, 회전/형상)을 우선 구현하고 실제 관련 설명집에 적용한다. 수학적 가정 및 결과 단위를 표시한다. 모바일/다크 모드 포함 실제 동작을 검증한다.
4. M3 이후: 초기 24종 → 장기 48종을 필요에 따라 증분 개발한다. 컴포넌트 수를 위해 빈 구현을 만들지 않는다. 자동 생성 규칙은 Registry가 배포 가능하고 검증된 이후에 반영하며 실제 예약 작업 설정 변경은 별도로 확인한다.
5. 계획 작성으로 멈추지 말고 M0~M2를 실제 구현하고 테스트한다. 선행 단계에 치명적인 결함이 있으면 우회 가능한 작업과 불가한 작업을 분리한다.

## 종료 시 산출물

- 실제 변경 코드와 테스트, 시각화 카탈로그, JSON 예제, 검산 결과, 브라우저 스크린샷.
- 현재 main/작업 브랜치 HEAD, 변경 파일, 테스트 명령 및 실제 결과, 신규 의존성 및 외부 레퍼런스 ADR, 미검증 사항과 다음 과제.
- `HANDOFF.md` 갱신. `AGENTS.md`가 있다면 기존 내용과 병합하고 없다면 최소 규칙 추가. 실제 예약 작업 프롬프트나 main을 임의 변경/병합하지 않는다.

목표는 **매일 축적되는 설명집이 기존 공통 엔진을 이용해 정확하고 탐구 가능한 인터랙티브 시각화를 제공하는 것**이다. 최종 보고에서는 구현됨/부분 구현/미구현/미검증을 구분한다.
