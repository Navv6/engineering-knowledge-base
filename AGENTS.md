# AGENTS.md — 개발 에이전트 공통 규칙 (최소)

이 저장소는 정적 단일 HTML 학습 사이트다. 상세는 `README.md`, `HANDOFF.md`, `AUTOMATION.md`, `docs/`를 본다.

- 기준 브랜치는 `main`. 예약 작업(EKB daily reading)이 매일 main에 콘텐츠를 커밋한다. 개발은 별도 브랜치에서 하고, main에 합칠 때 rebase 후 다시 검증한다. **force push 금지.**
- 게이트: `npm run validate`, `npm run build`, `npm run test:unit`, `npm run test:e2e`가 모두 통과해야 커밋·게시한다. 실패한 테스트를 지우거나 완화하지 않는다.
- 콘텐츠: 경력·성과·프로젝트 사실은 `content/profile.json`의 `verified_by_user: true` 항목만 사실로 인용한다. URL을 지어내지 않는다.
- 시각화: 새 유형·모델은 `.claude/skills/ekb-visualization/SKILL.md` B절 절차(순수 모델 + 독립 테스트 + 렌더러 + 카탈로그 + E2E)를 따른다. 매일 콘텐츠는 등록된 유형의 선언형 JSON만 쓴다(`AUTOMATION.md` §3-3).
- 번들: `scripts/build.mjs`는 `src`의 로컬 단일 행 import를 지우고 한 스코프로 합친다. 최상위 이름이 겹치면 빌드가 멈춘다(ADR-001).
- 새 의존성·외부 서비스 연결·권한 확대는 사용자 확인과 ADR이 먼저다.
- 학습 기록(브라우저·아티팩트 저장소)과 저장 키 스키마는 바꾸지 않는다.
