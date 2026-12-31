# AGENTS.md — 개발·콘텐츠 에이전트 공통 규칙

이 저장소는 정적 학습 사이트 Curio(React + Vite, ADR-009)다. 상세는 `README.md`, `HANDOFF.md`, `AUTOMATION.md`, `guides/`, `docs/`를 본다.

## 예약 작업으로 실행 중이라면 (콘텐츠)

- **GPT·Codex 예약 작업**: 도메인 노트 담당이다. `guides/DOMAIN_AUTOMATION.md`의 절차를 그대로 따른다. 쓸 수 있는 파일은 `content/domain/`, `content/domain-concepts.json`, `content/domain-runs/`, `content/reviews/`뿐이다. 결과는 `gpt/domain-<YYYYMMDD>` 브랜치의 PR로 올리고 `main`에 직접 푸시하지 않는다. 병합은 Claude 일일 예약 작업이 검토 후 한다(`AUTOMATION.md` §3-6).
- **Claude 예약 작업**: 공학 설명집 담당이다. `AUTOMATION.md`를 따른다. 주제가 부족하면 공학과 도메인 개념 목록(`content/concepts.json`, `content/domain-concepts.json`)을 모두 보충한다(§3-8). 도메인 쪽은 끝에 덧붙이기만 한다.
- 상대 영역의 파일에서 오류를 발견하면 고치지 말고 검수 요청을 남긴다(`guides/REVIEWS.md`).
- 분야별 작성 기준은 `guides/fields/`에 있다. 쓰기 전에 해당 분야 파일을 읽는다(`guides/README.md`의 라우팅 표).

## 공통

- 기준 브랜치는 `main`. 개발은 별도 브랜치에서 하고, main에 합칠 때 rebase 후 다시 검증한다. **force push 금지.**
- 게이트: `npm run validate`, `npm run build`, `npm run test:unit`(가능하면 `npm run test:e2e`)이 모두 통과해야 커밋·게시한다. 실패한 테스트를 지우거나 완화하지 않는다.
- 콘텐츠: 경력·성과·프로젝트 사실은 `content/profile.json`의 `verified_by_user: true` 항목만 사실로 인용한다. URL·저자·연도·수치를 지어내지 않는다.
- 시각화: 새 유형·모델은 `.claude/skills/ekb-visualization/SKILL.md` B절 절차(순수 모델 + 독립 테스트 + 렌더러 + 카탈로그 + E2E)를 따른다. 매일 콘텐츠는 등록된 유형의 선언형 JSON만 쓴다(`AUTOMATION.md` §3-3). 도메인 노트에는 시각화를 넣지 않는다.
- 빌드: `npm run build` = 검증 → `scripts/build-data.mjs`(public/data/*.json) → `vite build` → `scripts/build.mjs`(dist 표시 파일). 화면은 `src/ui/`(React), 계산·저장·시각화는 `src/*.js` 순수 모듈(ADR-009). `dist/`, `public/data/`는 커밋하지 않는다.
- 새 의존성·외부 서비스 연결·권한 확대는 사용자 확인과 ADR이 먼저다.
- 학습 기록(브라우저·서버 저장소)과 저장 키 스키마는 바꾸지 않는다.
- 비밀 값(API 키, 토큰)을 커밋하지 않는다.
