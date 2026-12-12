# ADR-009: Curio 재디자인 — React + Vite, 데이터 분할, 아티팩트 판 제거, 역할별 글꼴

- 날짜: 2026-12-12 · 상태: 채택(브랜치 `claude/redesign`, main 병합 전 사용자 확인)
- 결정자: 사용자("이번주말엔 전부 바꿔 보려 해, 일단 아티팩트 기능 삭제하고 프레임워크는 추가해도 괜찮아", "사이트 이름은 Curio — 호기심 저장소", "글꼴은 시스템 기본, 설정에서 Pretendard·산세리프를 고르게, 제목·설명·부가 등 자리별로")
- 이름 변경(2026-12-12): 부제 "호기심 저장소" → **"탐구의 서재"**, 슬로건 "호기심에서 이해로, 이해에서 통찰로." 추가(사용자 결정). 위 인용은 당시 원문 그대로 둔다.
- 대체: ADR-001(단일 HTML 번들). ADR-005(데이터 계약)의 학습 기록 스키마·저장 키는 **그대로**

## 배경

- 아티팩트 판(`dist/artifact.html`)은 외부 요청이 막혀 콘텐츠 전체(약 15 MB)를 한 HTML에 넣어야 했다. 첫 화면이 무겁고, 화면 코드도 문자열 템플릿 한 파일(841줄)이라 새 화면(서재 책장·명령 팔레트·노선도)을 넣기 어려웠다.
- 데스크톱에서 왼쪽 레일 + 최대 1100px 본문이라 넓은 화면의 오른쪽이 비었다(사용자 지적: "여백이 너무 많고 전부 왼쪽으로 치우쳐").
- 아티팩트를 더는 쓰지 않으므로 "외부 요청 없음·단일 파일" 제약이 사라졌다.

## 결정

1. **화면: React 19 + Vite 8**(JSX, TypeScript 없음). 고정 버전: react·react-dom 19.3.1, vite 8.4.0, @vitejs/plugin-react 6.3.0. 상태 관리 라이브러리·라우터 라이브러리는 넣지 않는다(`useSyncExternalStore`로 기존 `src/store.js`에 연결, 해시 라우터 직접 구현).
2. **순수 모듈 유지**: `core.js`, `store.js`, `server.js`, `viz.js`, `play.js`, `visualization/*`, `feedback-prompt.js`, `ai-worker.js`는 그대로 import한다. 단위 테스트(62개)가 그대로 돈다. `store.js`에서는 아티팩트 저장소(window.claude) 분기만 지웠다.
3. **해시 라우터 + 상대 경로**(`base: './'`): GitHub Pages 하위 경로와 Worker 정적 파일 모두에서 SPA 대체 규칙 없이 동작. 예전 주소(`#a-ID`, `#today`, `#foundations` …)는 새 주소(`#/a/ID`, `#/`, `#/library/foundations` …)로 바꿔 준다(북마크·공유 링크 유지).
4. **데이터 분할**(`scripts/build-data.mjs` → `public/data/`, 빌드 산출물이라 커밋하지 않음):
   - `index.json`(약 1 MB): 개념·관계·글 메타·요약·목차
   - `a/<ID>.json`: 글 본문 HTML(열 때 한 편씩)
   - `questions.json`: 문항(복습 화면에서), `search.json`: 본문 검색 평문(검색을 열 때)
5. **three.js는 번들에 포함**(동적 import로 별도 파일, 3D 시각화가 보일 때만 받음). CDN 의존 제거.
6. **글꼴: 자체 호스팅 + 고른 것만 로드**. 기본은 시스템 글꼴. 설정 → 화면에서 제목·본문 설명·메뉴/부가·코드/수치 4자리별로 시스템·Pretendard·Noto Sans KR·IBM Plex Sans KR·나눔고딕·Noto Serif KR(코드는 시스템·JetBrains Mono) 중 고른다. 패키지: pretendard 1.3.9, @fontsource 5.3.x. 화면 설정은 `localStorage['curio.ui.v1']`에 따로 저장(학습 기록 스키마 불변).
7. **아티팩트 판 삭제**: `dist/artifact.html`, `scripts/pack-source.mjs`, 아티팩트 피드백(Claude sample)·저장(db) 경로. AI 피드백은 학습 노트 서버(ADR-007·008)만.
8. **dist/는 커밋하지 않는다**: Workers Builds와 GitHub Pages 모두 `npm ci && npm run build`로 만든다.

## 결과·대가

- 빌드: `validate → build-data → vite build → scripts/build.mjs(.nojekyll, .assetsignore)`. JS 약 410 KB(gzip 135 KB) + three.js 별도 660 KB(필요할 때만).
- dist 파일 수 약 2,000개·50 MB: 한글 글꼴이 유니코드 범위별로 잘게 나뉘어 있어서다(woff2·woff). 브라우저는 고른 글꼴의 필요한 조각만 받는다. Cloudflare Workers 정적 파일 한도(파일 2만 개, 개당 25 MiB) 안.
- E2E는 새 화면 기준으로 다시 썼다(기존 검사 항목 유지 + 서재 꺼내기·팔레트·예전 주소·화면 설정·주요 화면 axe·외부 요청 0건 추가). 아티팩트 피드백 검사 1건은 기능 삭제로 제거.
- 매일 예약 작업의 "아티팩트 게시" 단계는 없어진다(AUTOMATION.md §5 수정). 예약 작업 프롬프트 자체 수정은 사용자 승인 후.
