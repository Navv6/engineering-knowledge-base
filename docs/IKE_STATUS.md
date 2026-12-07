# Interactive Knowledge Engine — 구현 현황 보고 (M0~M2)

- 작성: 2026-12-07 (KST) · 브랜치 `feature/interactive-knowledge-engine` · 기준 main HEAD `08693ae` (daily: CS-DIST-001)
- 근거 문서: `docs/ike/`(기획안·도구 가이드·작업 지시서 원본, 수정 없이 보관), ADR은 `docs/decisions/`
- 표기: **구현됨**(코드+테스트 통과) / **부분 구현** / **미구현** / **미검증**(실행 환경에서 확인 못 함)

## 1. M0 — 현황과 기준선

| 항목 | 결과 |
|---|---|
| 기준 HEAD | `08693ae369663f5099a9ee6d02ab93b466a9bcef`, 미커밋 변경 없음 |
| baseline `npm test` | **통과**: 검증 통과(설명집 87, 공개 87) → 빌드 13,354,017 B → 단위 18/18 → E2E 43/43, 23.7초 |
| 스크립트 | `validate`, `build`(validate 포함), `test:unit`, `test:e2e`, `test`, `new` |
| CI | `.github/workflows/pages.yml`: `npm ci → build → test:unit → Pages 배포`. **E2E는 배포 게이트가 아님** |
| `npm audit` | 기존 경고 1건: katex 0.16.9(moderate, GHSA 6건). 이번 작업과 무관, 별도 업데이트 대상 |

### 기획안과 실제 코드의 차이

| 기획안 서술 | 실제 | 조치 |
|---|---|---|
| 저장소 메타데이터 public | `gh api`로 확인: **public**. 반면 HANDOFF·예약 작업 프롬프트는 "비공개"로 적혀 있음 | 기록만 함. 공개 여부는 사용자 결정 사항(설명집 10절에 포트폴리오 사실이 들어 있음) |
| EDIE 우선 모델 | `content/profile.json`에 EDIE 프로젝트·확인된 사실 없음 | 모델은 구현하되 글에는 EDIE 사실을 인용하지 않음. 사실 등록 시 연결 가능 |
| Playwright 명시 의존성 없음 | 맞음(컨테이너 사전 설치본 사용) | 유지(ADR-004) |
| 빌드의 수동 import 제거가 중첩 모듈에 취약할 수 있음 | 하위 폴더 import 미지원이었음 | 정규식 확장 + 최상위 이름 충돌 검사(ADR-001) |

## 2. M1 — Registry·Schema·모델·공통 컨트롤 (구현됨)

| 구성 | 파일 | 상태 |
|---|---|---|
| 카탈로그(공통 기반 8 + 유형 48) | `src/visualization/catalog.js` → `docs/VISUALIZATION_CATALOG.md`(자동 생성, 불일치 시 테스트 실패) | 구현됨 |
| 순수 모델 Registry + 안전 평가(`evaluateModel`) + 훑기(`sweepModel`) | `src/visualization/models.js` | 구현됨(모델 7개) |
| 구조 스키마(JSON Schema 2020-12, Ajv) | `schemas/visualization.schema.json` | 구현됨 |
| 의미 검증 + 검산 | `src/visualization/schema.js` | 구현됨 |
| Markdown ```` ```viz ```` → 정적 대체 HTML + `data-ivz` | `scripts/lib.mjs#renderVizBlock` | 구현됨 |
| 게시 차단(검증 오류) | `scripts/lib.mjs#validateAll` | 구현됨 |
| 런타임: C01 컨트롤·출력·진단, C02 그래프, 블록 독립 상태, reset, 실패 격리 | `src/visualization/runtime.js` | 구현됨 |
| C03 SVG 도우미(화살표·치수선·눈금) | `src/visualization/svg.js` | 구현됨 |
| 레거시 5종 호환 | catalog `legacyAlias` + 빌드가 legacy 유형 viz 블록을 기존 `data-viz`로 변환. 기존 `data-viz` 글 7편은 무변경 | 구현됨 |
| 앱 연결(지연 마운트, 라우트 전환 시 dispose) | `src/app.js` | 구현됨 |

## 3. M2 — EDIE 교육 모델과 전문 유형 (구현됨)

| 모델 | 유형(enabled) | 독립 기준 사례(단위 테스트) | 적용 글 |
|---|---|---|---|
| `axial-elastic-v1` | material-deformation | 기획안 사례 σ=1 MPa, ΔL=1/15 mm; F=0; 강봉 5 kN → 0.5 mm; 큰 변형률 경고 | ME-SOLID-001 |
| `spring-static-v1` | spring-mass-simulator | F=20 N, k=10 N/mm → 2 mm, U=20 mJ; 과도 처짐 경고 | ME-SOLID-001 |
| `slit-flow-v1` | fluid-simulator | 0.006 mL/min(단위 변환), ū=0.5 mm/s, Re=2e-5; h 2배 → 8배, ΔP 2배 → 2배, μ 2배 → ½; 로그 기울기 3 | ME-FLUID-001 |
| `diametral-fit-v1` | contact-simulator | 15.00−15.05 = −0.05 mm, 반경 −0.025; Ø15 H7/g6 6~35 μm 헐거움, H7/k6 −12~+17 μm 중간 | ME-PART-001 |
| `screw-lead-v1` | mechanism-simulator | 1.5 mm × 2줄 → 리드 3, 2회전 → 6 mm; 역회전 −3; 줄 수 정수 | ME-PART-001 |
| `rotation-2d-v1` | matrix-transformer | (10,0) 90° → (0,10); (1,2) 30°; 길이 보존·det=1; 360° 항등 | MATH-LA-002(기존 글, 7절 앞에 추가) |
| `revolve-profile-v1` | cad-operation-visualizer | 원통 πR²h, 중공 π(R²−r²)h, 90° = ¼, 파푸스 = 직접 계산, r ≥ R 거부 | ME-PART-001 |

새 글 3편(학문 분류 `ME` 기계공학 신설, 개념 3개·관계 6개 추가): ME-SOLID-001, ME-FLUID-001, ME-PART-001. 모든 viz 블록의 checks(총 26개)는 빌드 때 재계산되어 통과했다.

## 4. 테스트 결과 (2026-12-07, 이 컨테이너에서 실제 실행)

| 명령 | 결과 |
|---|---|
| `npm run validate` | 통과(설명집 90, 공개 90) |
| `npm run build` | 통과, `dist/index.html` 13,868,199 B, `dist/artifact.html` 13,868,016 B |
| `npm run test:unit` | **38/38 통과**(기존 18 + 엔진 20: 모델 10, 카탈로그 3, 스키마 4, 마크다운 1, 배율 1, 카탈로그 문서 1) |
| `npm run test:e2e` | **56/56 통과**(기존 43 + 엔진 13) |
| `npm test` 전체 | 통과, 28.2초 |

E2E 엔진 검사 항목: 정적 대체→인터랙티브 전환, 슬라이더→값·막대·그래프 점 변화→reset, 키보드(→) 조작, 블록 간 상태 독립, 유량 8배, 끼워맞춤 판정 전환, 무효 조합 안내(블록만), 기존 글(MATH-LA-002) 값, 응답 시간, 라우트 20회 왕복 후 중복 마운트 없음, axe-core critical/serious 0(7개 블록), 다크 테마 토큰, 모바일 390px(새 글 3편) 및 320px 가로 넘침 없음·슬라이더 표시, 콘솔 오류 없음.

### 성능·크기 실측

- 2D 조작 p95: **0.5~1.4 ms**(세 번 실행)(슬릿 유동 블록, 그래프 96점, 60회 입력, 헤드리스 Chromium, 이 컨테이너). 목표 100 ms 대비 충분.
- 엔진 런타임 소스(번들 포함분 models·catalog·svg·types·runtime): 약 53 KB(압축 전). `schema.js`·Ajv는 빌드 전용이라 번들에 없음.
- 빌드 크기 +514 KB 중 대부분은 새 글 3편의 본문(KaTeX HTML+MathML)과 정적 대체 HTML이다.

### 스크린샷(보조 근거)

데스크톱 1360px 라이트, 모바일 390px 다크로 7개 블록을 촬영해 검토했다. 검토로 찾아 고친 문제: 나사산이 그려지지 않음(축척 공유 → 별도 축척), 유속 화살표가 기본값에서 보이지 않음(범위 10⁵배 → 분포 모양 정규화 + 그림에 명시), 모바일 SVG 글자 작음(글자 크기 상향), 공차 그림 라벨 겹침.

## 5. 미구현·미검증·위험

| 구분 | 내용 |
|---|---|
| 미구현 | P1 나머지 12종(function-plotter, calculus, optimization, numerical-method, force-diagram, geometry-2d, projection, graph, pathfinding, attention, distribution, architecture-diagram), P2 24종. 공통 기반 C06 StepVisualizer·C07 AnimationController(시간 의존 모델 없음). C04 3D·C05 그래프는 기존 코드에만 있고 엔진으로 추출하지 않음 |
| 미구현 | 레거시 5종의 내부를 엔진 모델로 옮기는 작업(현재는 어댑터 연결만) |
| 미검증 | **Claude Artifact 환경에서의 실제 동작**(이 브랜치는 아직 게시하지 않음), GitHub Pages 실제 배포(브랜치 미병합), 실기기 터치·스크린리더 수동 검토 |
| 미검증 | ISO 286 표 값(IT6·IT7·g·k 치수차)의 표준 원문 대조: iso.org 접속이 차단됨. 교과서 일반 값으로 작성하고 글에 "일요일 검수에서 확인 필요" 명시 |
| 위험(중요) | **단일 HTML 크기**: 13.87 MB. Artifact 페이지 한도는 16 MB이고 공개 글 1편당 대략 120~170 KB씩 늘어 **약 12~15편 뒤 한도에 닿을 수 있다**. 엔진과 별개인 기존 구조 문제이며, KaTeX `htmlAndMathml` 출력(이중 표현) 축소, 글 본문 지연 로딩, 압축 등의 대책을 별도 작업으로 권장 |
| 위험 | 예약 작업 프롬프트는 아직 "시각화는 기존 이름만"으로 되어 있어(프롬프트가 AUTOMATION.md보다 우선) main 병합 후에도 매일 글은 viz 블록을 쓰지 않는다. 프롬프트 변경은 사용자 확인 대상(작업 지시서) |
| 위험 | CI가 E2E를 돌리지 않음. 예약 작업은 로컬에서 E2E를 돌리고 푸시하므로 현재 운영은 유지됨 |

## 6. 다음 단계 제안

1. 사용자 확인 후 main 병합(rebase·재검증) → Artifact 게시 → Artifact에서 블록 동작 직접 확인.
2. 예약 작업 프롬프트의 시각화 문장을 AUTOMATION.md §3-3을 따르도록 바꾸기(사용자 확인).
3. 단일 HTML 크기 대책(위험 항목).
4. M3: 기존 글 재사용 효과가 큰 순서로 enabled 확대 — function-plotter(MATH-BASE-001·002), distribution-visualizer(STAT-PROB-001·STAT-BASE-001), optimization-visualizer(MATH-CALC-001 경사하강), calculus-visualizer, numerical-method(CS-NUM-001). 각 유형은 모델 독립 테스트 + 실제 글 적용 + E2E가 있어야 enabled.
5. CI에 E2E 게이트 추가(Playwright 버전 고정, 브라우저 설치 단계).
