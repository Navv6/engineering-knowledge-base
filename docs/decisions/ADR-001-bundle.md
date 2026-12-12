# ADR-001: 번들 방식 — 기존 "import 제거 + 단일 모듈 결합" 유지, 이름 충돌 검사 추가

> 2026-12-12: ADR-009(React + Vite)로 대체됨. 아래는 기록으로 남긴다.

- 날짜: 2026-12-07 · 상태: 채택
- 목표: `src/visualization/` 아래 새 모듈(models, catalog, svg, types, runtime)을 기존 단일 HTML 두 결과물(`dist/index.html`, `dist/artifact.html`)에 넣는다.
- 기존 방식: `scripts/build.mjs`가 로컬 `import { … } from './x.js'` 줄을 지우고 `export` 키워드를 떼어 파일들을 한 `<script type="module">`로 이어 붙인다.

## 검토한 대안

| 후보 | 확인한 버전·라이선스 | 장점 | 단점 |
|---|---|---|---|
| 현 방식 유지 + 검사 보강 | — | 새 의존성 0, 두 출력물·Worker(Blob)·three 동적 import·importmap 동작이 그대로 | 모든 파일이 한 스코프 → 최상위 이름 충돌 위험, 단일 행 로컬 import만 지원 |
| esbuild | 0.28.2, MIT (`npm view esbuild`) | 정식 ESM 번들, 트리 셰이킹 | 빌드 체인 변경, three 동적 import·importmap 외부화 설정 필요, 출력물 회귀 위험 |

## 결정

현 방식을 유지하고 두 가지를 보강했다.
1. import 제거 정규식이 `../`·하위 폴더 경로(`'./visualization/runtime.js'`)를 지원.
2. 결합 전에 파일별 최상위 `function/const/let/class` 이름을 모아 **충돌하면 빌드를 멈춘다**. 남은 `import` 문이 있어도 멈춘다.

결합 순서: `core → store → viz → play → visualization/(models, catalog, svg, types, runtime) → app`.

## 근거

- 새 모듈은 순수 함수와 DOM 생성만 쓰고 외부 패키지를 import하지 않는다. 지금은 번들러가 해결할 문제가 없다.
- 검증 결과: 빌드 통과, 두 출력물 생성, 기존 E2E 43건 + 신규 13건 통과(three CDN 대체, Worker 실행 포함).
- 모델·스키마는 Node(빌드·검증)와 브라우저가 **같은 파일**을 쓴다(`scripts/lib.mjs`가 `src/visualization/*.js`를 직접 import).

## 재검토 조건

- 외부 npm 패키지를 런타임에 번들해야 할 때(예: D3 일부 모듈 채택), 여러 줄 import가 필요할 때, 파일 수가 늘어 이름 충돌 관리가 부담이 될 때 → esbuild PoC(두 출력물·Worker·three importmap·CSP 보존을 완료 조건으로).
