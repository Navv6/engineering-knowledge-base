# Interactive Knowledge Engine — 기획 및 기술 설계 v1.0

- 대상: [Engineering Knowledge Base](https://navv6.github.io/engineering-knowledge-base/#today)
- 저장소: [Navv6/engineering-knowledge-base](https://github.com/Navv6/engineering-knowledge-base), main
- 작성일: 2026-12-07 (KST)
- 성격: 기존 서비스 증분 확장 제안 및 구현 지침. 구현 완료 보고서가 아니다.
- 독자: 경우(제품 책임자), Codex/Claude Code(구현 에이전트)

## 0. 목표와 핵심 원칙

매일 읽는 공학 설명집을 독자가 변수와 조건을 직접 바꿔보며 이해하는 **Explorable Explanations** 기반의 개인 학습 플랫폼으로 발전시킨다. 개념 설명이 중심이며 시각화는 이해를 돕는 수단이다. 코딩 과제를 강요하지 않는다. 컴퓨터공학, AI, 데이터, 수학·통계, CAD/CAE, 기계·재료·유체역학을 연결한다. EDIE의 개발 원리를 익힐 수 있는 콘텐츠도 포함하되, EKB 자체를 CAD/CAE 제품으로 바꾸지 않는다.

- 콘텐츠가 늘어날 때 동일 비주얼을 매일 코딩하지 않고 선언형 인스턴스를 추가한다.
- 범용 모델과 렌더러, 분야별 프리셋을 구분한다. 목표 48종은 독립 엔진 48개가 아니라 사용자 관점의 유형 카탈로그다.
- 현재 글, ID, 링크, 읽기 단계, 이해 확인, 복습 일정, 북마크, 메모, 학습 상태, 지식 지도, 자동 생성 및 배포를 보존한다.
- 3D나 애니메이션을 무조건 사용하지 않는다. 정적 그림 또는 2D 그래프가 정확하고 명료하면 우선한다.
- 모델의 계산 결과와 그래픽이 동일 상태에서 도출되어야 한다. 물리 예측을 가장한 장식용 애니메이션을 금지한다.
- 외부 GitHub 프로젝트, 공식 문서, 스킬, MCP 및 플러그인을 적극 조사하고 재사용한다. 도입은 필요성·호환성·보안·라이선스 검토 후 결정한다.

## 1. 현재 저장소 확인 결과 (읽기 전용)

2026-12-07에 GitHub 연결로 main의 README.md, package.json, HANDOFF.md, AUTOMATION.md, scripts/build.mjs, scripts/lib.mjs, scripts/validate.mjs, src/viz.js, src/play.js, tests/e2e.mjs 및 Pages workflow를 읽었다. 저장소 메타데이터는 public이다. HANDOFF의 과거 private 표기는 최신 메타데이터와 일치하지 않으므로 비공개라고 가정하지 않는다. 전체 checkout·빌드·브라우저 테스트는 이번 기획 작성 시 수행하지 않았다. 기존 HANDOFF의 테스트 결과는 당시 기록이며 현재 실행 결과가 아니다.

| 관찰된 사실 | 설계 영향 |
|---|---|
| Node ESM, 바닐라 JS, React 미사용 | 프레임워크 전환을 기본 요구에서 제외 |
| package.json: marked 12.0.2, katex 0.16.9, three 0.160.0 | 우선 현 버전과 lockfile 유지, 보안 업데이트는 별도 PR |
| scripts/build.mjs: core/store/viz/play/app의 로컬 import·export 제거 후 단일 모듈 결합 | 신규 모듈 추가 시 번들 방식과 이름 충돌 검사; 필요하면 빌드 타임 번들러 도입 ADR |
| dist/index.html 및 dist/artifact.html 두 결과물 | GitHub Pages와 Claude Artifact 양쪽 회귀 검증 |
| scripts/lib.mjs: VIZ_NAMES = bigo, vector3d, ci, btree3d, embed3d | 기존 이름을 호환 어댑터로 유지, 새 카탈로그와 중복 관리 제거 |
| src/viz.js: mountViz, loadThree, onThemeChange, mountKnowledgeMap | 기존 마운트/테마/3D 리소스 해제 구조 재사용 |
| src/play.js: runjs, Worker 1.5초 제한(문서 기준), 빌드 Node vm, @expect | 별도 실행 경로 유지. 신뢰 경계 재검토; vm/Worker는 보안 샌드박스 보장 아님 |
| AUTOMATION.md §3: 기존 5종만 허용, 신규 유형은 notes 제안 | 새 Registry 기반 자동 생성 규칙으로 단계적으로 변경 |
| HANDOFF: 라우팅 경쟁 상태, WebGL 메모리 및 CPU 결함을 수정한 이력 | mount/dispose 및 가시성 제어를 핵심 완료 조건으로 지정 |
| GitHub Actions pages.yml: npm ci, build, test:unit 후 배포 | E2E가 배포 전 게이트에 포함되도록 별도 검증 워크플로 도입 검토 |
| GitHub Pages localStorage, Artifact db 등 학습 상태 저장 경로 | 저장 키/스키마 보존, 외부 분석 전송 기본 금지 |

소스: 아래 링크의 main은 변경될 수 있다. 구현 시작 시 HEAD SHA와 최신 파일을 다시 기록한다.
- https://github.com/Navv6/engineering-knowledge-base/blob/main/README.md
- https://github.com/Navv6/engineering-knowledge-base/blob/main/HANDOFF.md
- https://github.com/Navv6/engineering-knowledge-base/blob/main/AUTOMATION.md
- https://github.com/Navv6/engineering-knowledge-base/blob/main/package.json
- https://github.com/Navv6/engineering-knowledge-base/blob/main/scripts/build.mjs
- https://github.com/Navv6/engineering-knowledge-base/blob/main/scripts/lib.mjs
- https://github.com/Navv6/engineering-knowledge-base/blob/main/src/viz.js
- https://github.com/Navv6/engineering-knowledge-base/blob/main/src/play.js
- https://github.com/Navv6/engineering-knowledge-base/blob/main/tests/e2e.mjs
- https://github.com/Navv6/engineering-knowledge-base/blob/main/.github/workflows/pages.yml

## 2. 사용 경험 및 콘텐츠 규격

### 2.1 화면 원칙

기존 본문·목차 레이아웃 안에 시각화를 인라인으로 삽입한다. 별도의 전체 화면 학습 앱으로 이동시키지 않는다. 입문/기본/심화 단계와 기존 타이포그래피(IBM Plex Sans KR, Noto Serif KR, JetBrains Mono 등 실제 CSS 확인)를 유지한다. 다크/라이트 모드, 모바일 터치, 키보드 접근성을 적용한다.

각 블록은 제목, 무엇을 관찰해야 하는지 한 문장, 그래픽/그래프, 변수 컨트롤, 수치/단위, 원래 상태 복원, 가정과 한계, 정적 대체 설명을 갖는다. 시간 의존 모델에만 재생·일시정지·단계 이동을 노출한다. 입문 단계에서는 기본 상태와 핵심 관찰, 기본 단계에서는 변수 및 결과, 심화 단계에서는 수식/검증/추가 변수를 제공한다. 기존 sectionLevel 규칙과 충돌하지 않도록 테스트한다. 별도의 갤러리는 개발/QA 및 사용자 검색용 부가 화면으로, 학습 본문보다 우선하지 않는다.

### 2.2 설명집 구성

기존 필수 절을 제거하지 말고 아래 요소를 관련 절에 추가한다.

1. 한눈에 보기: 비전공자도 이해할 수 있는 직관과 비유
2. 개념과 등장 배경: 무엇을 해결하는가
3. 수학적 원리: 식의 의미, 기호, 단위, 가정
4. 시각적 탐구: 해당 개념에 맞는 검증된 컴포넌트(필요할 때만)
5. 결과 해석: 변수 변화 → 결과 → 원인, 탐구 질문 1~2개
6. 실무/프로젝트 연결: EDIE·Preflight·DeepVi 등 확인된 사실만 인용, 나머지는 적용 아이디어로 구분
7. 가정·한계 및 흔한 오해: 교육용 모델과 현실의 차이
8. 이해 확인, 선행·후속, 출처: 기존 학습 체계 유지

시각화 상태는 기본적으로 임시 상태다. 학습 완료/복습 채점은 기존 명시적 사용자 행동만 반영한다. 슬라이더 조작으로 이해 완료를 자동 기록하지 않는다.

## 3. 아키텍처

```mermaid
flowchart TD
  A[Daily Knowledge Generator] --> B[Markdown + declarative viz JSON]
  B --> C[Build-time validator + reference cases]
  C --> D[Published HTML + safe data]
  D --> E[Visualization Registry]
  E --> F[Model registry: pure deterministic calculation]
  F --> G[Shared state and controls]
  G --> H[SVG / Canvas / Three.js / chart adapters]
  G --> I[Accessible values / fallback / explanation]
  J[Legacy data-viz / runjs] --> E
  K[CI: unit / E2E / a11y / regression] --> C
```

runjs는 기존 별도 경로를 유지하며 공통 컨트롤·결과 UI를 공유할 수 있지만 신규 선언형 JSON을 실행 코드로 변환하지 않는다. 상태와 모델은 DOM에서 독립적으로 테스트한다. 무거운 수치 계산은 별도 신뢰된 Worker 모듈과 요청 취소·타임아웃을 사용한다. 3D는 기존 지연 로딩을 유지한다. 모델·렌더러는 라이브러리별 어댑터 뒤에 둔다.

### 3.1 공통 기반 8개 (Foundation primitives)

| ID | 기반 | 역할 |
|---|---|---|
| C01 | FormulaSimulator | 파라미터, 범위, 단위, 계산·출력, 오류 상태 |
| C02 | FunctionPlotter | 축·눈금·범례·곡선·좌표 탐색, 로그 축 |
| C03 | DiagramRenderer | SVG 기본 도형, 화살표·치수·라벨·주석 |
| C04 | GeometryRenderer | 2D/3D 좌표·기하·카메라·선택 |
| C05 | GraphRenderer | 노드·엣지·레이아웃·경로 강조 |
| C06 | StepVisualizer | 결정론적 알고리즘 스텝·현재 상태·이전/다음 |
| C07 | AnimationController | 타임라인, 재생·일시정지, 속도, 가시성, 정리 |
| C08 | DataVisualizer | 표/분포/산점도/통계 지표, 접근 가능한 대체 표 |

이 8개는 내부 기반이며 48종 카탈로그에 별도로 더해 56개를 만들어야 한다는 뜻이 아니다. 가능한 기존 코드부터 추출한다.

### 3.2 컴포넌트 카탈로그 (48종, 장기 목표)

P1 = 첫 제품 릴리스 후보 24종(기존 5종을 포함한 유형 매핑), P2 = 이후 확장 24종. 모든 유형은 예제와 검증을 갖춘 후에만 enabled 처리한다. Phase 1의 24종을 한 PR에 완료할 필요는 없다.

| 분야 | type ID | 시각화 및 동작 | 우선 |
|---|---|---|---|
| 수학 | function-plotter | 함수 및 매개변수, 그래프 탐색 | P1 |
| 수학 | vector-playground | 벡터·내적·사영·코사인; vector3d 호환 | P1 |
| 수학 | matrix-transformer | 기저·행렬·회전·전단 | P1 |
| 수학 | calculus-visualizer | 접선·차분·적분 면적 | P1 |
| 수학 | optimization-visualizer | 손실, 경사하강, 제약영역 | P1 |
| 수학 | equation-solver | 근과 연립방정식 | P2 |
| 수학 | numerical-method-visualizer | 반복, 잔차, 수렴, 발산 | P1 |
| 수학 | signal-visualizer | 파동, 주파수, 표본화 | P2 |
| 물리 | force-diagram | 자유물체도, 합력, 토크 | P1 |
| 물리 | material-deformation | 응력·변형률·탄성 모델 | P1 |
| 물리 | fluid-simulator | 이상화된 압력·유량·점도 모델 | P1 |
| 물리 | mechanism-simulator | 힌지, 나사, 링크의 기구학 | P1 |
| 물리 | spring-mass-simulator | 정적 스프링, 이후 질량·감쇠 | P1 |
| 물리 | contact-simulator | 끼워맞춤, 접촉 간극과 공차 | P1 |
| 물리 | thermal-visualizer | 열전달·온도 분포 | P2 |
| 물리 | fem-visualizer | 강성 행렬·메시·변위; 결과 출처 명시 | P2 |
| 물리 | motion-simulator | 속도·가속도·운동 방정식 | P2 |
| CAD | geometry-2d | 점·선·다각형·곡선 | P1 |
| CAD | geometry-3d | 공간 좌표·표면 | P2 |
| CAD | projection-visualizer | 정투영·원근·단면 | P1 |
| CAD | cad-operation-visualizer | 돌출·회전·Boolean 개념 | P1 |
| CAD | mesh-visualizer | 삼각분할·노멀·해상도 | P2 |
| CAD | intersection-visualizer | 교차·충돌·간섭 | P2 |
| CAD | assembly-viewer | 조립·분해·부품 선택 | P2 |
| CS | sorting-visualizer | 정렬 단계, 비교 횟수 | P2 |
| CS | graph-visualizer | 그래프, 연결성, 순회 | P1 |
| CS | tree-visualizer | 트리·B-Tree 삽입·분할; btree3d 호환 | P1 |
| CS | pathfinding-visualizer | BFS·Dijkstra·A* | P1 |
| CS | data-structure-visualizer | 배열·스택·큐·해시 | P2 |
| CS | memory-visualizer | 메모리·스택·힙 | P2 |
| CS | execution-visualizer | 코드 실행 상태; runjs와 차이 명시 | P2 |
| CS | complexity-visualizer | Big-O·시간/공간; bigo 호환 | P1 |
| AI | neural-network-visualizer | 순전파·역전파 | P2 |
| AI | attention-visualizer | Q/K/V·softmax·가중치 | P1 |
| AI | embedding-visualizer | 벡터 검색, top-k; embed3d 호환 | P1 |
| AI | training-visualizer | 손실·학습률·과적합 | P2 |
| AI | classification-visualizer | 결정경계·분류 지표 | P2 |
| AI | tokenization-visualizer | 토큰 경계·문맥 입력 | P2 |
| 통계 | distribution-visualizer | 분포·기댓값·분산 | P1 |
| 통계 | sampling-simulator | 표본·신뢰구간·몬테카를로; ci 호환 | P1 |
| 통계 | regression-visualizer | 회귀·잔차·상관 | P2 |
| 통계 | statistical-test-visualizer | 검정·오류·p값 | P2 |
| 통계 | chart-explorer | 데이터 비교·필터·표 | P2 |
| 시스템 | architecture-diagram | 시스템 구성·의존성 | P1 |
| 시스템 | sequence-visualizer | API·메시지 순서 | P2 |
| 시스템 | state-machine-visualizer | 상태 전이·이벤트 | P2 |
| 시스템 | database-visualizer | ERD·JOIN·인덱스 | P2 |
| 시스템 | network-simulator | 요청/응답·지연 | P2 |

범용 formula model은 위 48종 전체에서 공유한다. EDIE 우선 모델: 회전행렬, 스프링, 인장, 동심원 공차, 평행 틈새 유량, 스틱 나사 리드, 단면 회전. 초기 구현은 5개 legacy + 이 모델을 소비하는 4~6개 유형으로 제한한다. 48종의 진척은 단순 등록이 아닌 실제 동작·검증 기준을 충족했을 때 카운트한다.

## 4. 선언형 데이터 계약

### 4.1 작성 형식 (제안)

기존 Markdown 파서를 확장해 `viz` fenced block을 지원한다. 기존 `data-viz`는 보존한다. JSON은 데이터만 포함하며 실행할 JS, HTML, URL, 임의 함수 문자열을 받지 않는다. `model`은 코드로 사전 등록된 계산 ID이며 `type`과 허용 가능한 조합만 사용한다. `schemaVersion`과 model revision으로 구버전 해석을 보존한다. 아래 예시는 구현해야 할 계약이며 현재 파서가 인식하는 문법은 아니다.

~~~~markdown
### 직접 해보기 — 선형 탄성
```viz
{
  "schemaVersion": 1,
  "id": "tension-01",
  "type": "material-deformation",
  "model": "axial-elastic-v1",
  "title": "하중에 따른 인장 변형",
  "objective": "하중과 탄성계수가 변위에 미치는 영향을 관찰한다.",
  "parameters": [
    {"key":"force", "label":"하중", "unit":"N", "min":0, "max":20, "step":1, "default":10},
    {"key":"young", "label":"탄성계수", "unit":"MPa", "min":500, "max":3000, "step":100, "default":1500}
  ],
  "constants": {"lengthMm":100, "areaMm2":10},
  "outputs": ["stressMPa", "strain", "deltaMm"],
  "assumptions": ["균일한 단면의 단축 인장", "선형 탄성 및 작은 변형", "그래픽 변위는 과장 표시"],
  "fallback": "하중 10 N, 탄성계수 1500 MPa에서 응력은 1 MPa, 변위는 약 0.06667 mm이다.",
  "checks": [
    {"inputs":{"force":10,"young":1500},"expected":{"stressMPa":1,"deltaMm":0.0666666667},"absTol":1e-7},
    {"inputs":{"force":0,"young":1500},"expected":{"stressMPa":0,"deltaMm":0},"absTol":1e-9}
  ]
}
```
~~~~

계산식: 응력 = F/A [MPa], 변형률 = 응력/E [무차원], 변위 = 변형률 × L [mm]. 실제 특정 플라스틱의 물성이 아니라 교육용 변수다. checks는 콘텐츠 검산용이며 모델의 독립 단위 테스트를 대체하지 않는다.

### 4.2 Registry 계약

```js
// 인터페이스 제안: 기존 ESM 방식 유지
registerType({
  id: 'material-deformation', version: 1,
  models: ['axial-elastic-v1'],
  validateConfig, mount, capabilities: ['svg', 'controls'],
});
registerModel({ id: 'axial-elastic-v1', evaluate, validateInputs });
// mount(host, { config, state, onChange, signal }) -> {update, dispose}
// evaluate(inputs, constants) -> { outputs, diagnostics }
```

`evaluate`는 순수 함수이고 NaN/Infinity나 범위 밖 결과를 정상값으로 내보내지 않는다. 모델별 단위·범위·입력 키·상수 키·출력 키·경계 조건을 registry에 고정한다. 콘텐츠가 범위를 지정하더라도 모델의 안전/유효 범위를 넓힐 수 없다. JSON Schema(Ajv 또는 기존 validator 확장)로 구조를 검사하고 의미 검증을 추가한다. 추가 키 거부, 크기 제한(초기 제안: 블록 32 KiB, 변수 8개, 그래프 샘플 2000개, 노드 200개), id 유일성, 유한 숫자, min≤default≤max, step>0, 0 나눗셈 방지. 단위 변환은 모델 내부에서 SI 또는 명시적 일관 단위로 수행한다. 정확한 제한은 실제 성능 측정 후 ADR에 기록한다.

- Legacy alias: bigo → complexity-visualizer, vector3d → vector-playground, ci → sampling-simulator, btree3d → tree-visualizer, embed3d → embedding-visualizer. 기존 UI/결과는 보존하고 어댑터를 먼저 적용한다.
- 빌드 타임 검증 및 렌더 결과: 기존 `renderArticleBody`, `validateAll`, `vizUsed`와 연결. 게시 콘텐츠에 알 수 없는 ID·모델·잘못된 계산이 있으면 게시 차단. 초안에는 오류 보고.
- 앱 실행 시 데이터 오류·WebGL 미지원은 해당 블록만 실패 처리하고 본문/복습/라우팅은 유지. fallback 값은 기본 입력값 기준임을 표시한다.
- 다중 인스턴스: DOM ID, 상태, 그래프, 애니메이션이 서로 독립적으로 작동. articleId+vizId 기반 키, 글로벌 단일 슬라이더 상태 금지.

## 5. 계산과 시각화의 검증: 대표 모델

| 모델 | 계산/동작 | 독립 기준 사례 | 한계 |
|---|---|---|---|
| axial-elastic-v1 | ΔL=FL/(AE) | 위 JSON 사례, F=0 | 작은 변형, 선형 탄성 |
| spring-static-v1 | x=F/k | F=20 N, k=10 N/mm → 2 mm | 정적 평형, 비선형·동역학 아님 |
| slit-flow-v1 | Q=wh³ΔP/(12μL) | w=10 mm, h=20 μm, ΔP=30 kPa, μ=1 Pa·s, L=2 mm → 0.006 mL/min | 뉴턴·정상층류·평행 좁은 틈새, 젖음·변형 생략 |
| diametral-fit-v1 | gap=hole-shaft | 15.00−15.05=−0.05 mm; 반경 간극 −0.025 mm | 동심 원통의 명목 강체 치수, 밀폐 판정 아님 |
| screw-lead-v1 | z=lead×θ/(2π) | 2 회전, lead=3 mm/rev → 6 mm | 이상적 운동, 피치와 리드 구분 |
| rotation-2d-v1 | Rθ·p | (10,0) 90° → (0,10) | 좌표계와 각도 단위 명시 |
| revolve-profile-v1 | 반단면 회전의 교육용 3D | 원통 V=πr²h | 정밀 B-rep 생성 기능으로 오인 금지 |

슬릿 유량은 입력 단위를 m, Pa, Pa·s로 변환한 뒤 m³/s → mL/min로 변환. 틈새가 2배면 유량은 8배(다른 조건 고정). 탄성 및 유동의 가정에서 벗어난 입력은 경고 또는 제한한다. 단순 모델이 CT 합격/불합격을 예측한다고 표기하지 않는다. FEA/CFD 결과 시각화는 실제 계산 결과 파일·솔버·버전·경계조건·메시 정보가 제공되는 경우에만 전문 해석 결과로 표시한다. 학습용 toy model과 구분한다.

## 6. Git, 오픈소스, 스킬·MCP·플러그인 적극 활용 전략

상세 후보와 검증 규칙은 `TOOLS_AND_REFERENCES.md` 참고. 구현 시작 전 기존 코드 → 공식 문서/소스 → 검증된 라이브러리 → 직접 구현 순으로 검토한다. D3, JSXGraph, Plotly 등을 전부 설치하라는 뜻이 아니다. 작은 SVG 모델은 기존 코드로 구현하고, 반복 비용을 실제 줄일 수 있는 도구만 도입한다. GitHub의 인기나 별점은 정확성·안전성·유지보수의 보증이 아니다.

외부 저장소는 고정 태그/커밋, LICENSE와 NOTICE, 전이 의존성, 릴리스·이슈·보안, 실제 EKB 호환성을 조사한다. 코드를 복사할 경우 출처와 변경·저작권 고지를 남긴다. 소스의 명시적 라이선스가 없으면 재배포하지 않는다. URL 목록만 검토한 것을 코드 검증 완료로 보고하지 않는다. 공식 소스의 예제라도 수식/경계조건을 별도 검산한다.

Codex/Claude의 설치된 skill, MCP, plugin 목록을 먼저 확인하고 이미 있는 것을 활용한다. 필요하면 공식 Playwright skill/CLI/MCP로 화면을 검증하고 Context7로 버전별 문서를 찾는다. GitHub 도구는 소스·이슈·PR 검토에 사용하고 접근은 최소 권한으로 제한한다. 외부 서비스로 사내 도면, 학습 메모, 토큰, 비공개 프로젝트 자료를 전송하지 않는다. 사용자 승인 없이 플러그인 설치, 자격 증명 등록, 광범위한 권한 허용, 외부 서비스 유료 결제 금지. 도구가 없으면 로컬 테스트/공식 문서로 대체하고 제한을 기록한다.

## 7. 자동 콘텐츠 생성 및 운영

현재 예약 작업(문서상 EKB daily reading)의 실행 프롬프트와 실제 스케줄, 배포 권한을 확인한다. 이번 기획은 예약 시각·분량·기존 글 선정 규칙을 변경하지 않는다. 새 기능 출시 전에는 기존 `AUTOMATION.md` 계약을 유지한다. 새 Registry가 통과한 뒤 아래 순서로 전환한다.

1. main 최신 상태 및 registry 카탈로그 조회, 현재 후보 선정 로직 유지.
2. 기존 기사·canonical_key·선행 지식·출처 검증.
3. 이번 개념이 실제 상호작용을 필요로 하는지 선택: 정적 그림 / 등록 유형 / 없음.
4. 등록 유형이면 모델 허용 조합·변수·한계·fallback·검산 케이스 작성. 모델을 새로 코딩하거나 외부 script를 끌어오지 않는다.
5. 미지원 유형이면 글은 텍스트/정적 예제로 정상 작성하고 `content/runs` notes에 제안 남김. 별도 개발 PR에서 등록된 후 backfill.
6. `npm run validate`, `npm run build`, `npm run test` 또는 실제 분리된 검증 게이트 실행. 실패하면 기존 게시물 보존, 초안/실패 로그로 기록.
7. 최신 main과 충돌 시 rebase 후 재검증. force-push 금지. 배포 권한·동시 실행·실제 예약 작업 지침 업데이트는 사용자 승인/지원되는 실행 환경에서 수행.

매일 콘텐츠 생성 경로와 컴포넌트 개발 경로를 분리한다. 콘텐츠 작성자는 JSON만 작성하고 코드 변경은 리뷰 가능한 개발 작업으로 수행한다. 기존 글을 전부 한꺼번에 마이그레이션하지 않는다. 우선 EDIE 관련 기초 지식, 사용 빈도 높은 글, 학습 가치가 명확한 글에 신규 유형을 점진 연결한다. 기존 문서 ID·별칭·버전·복습 상태는 보존한다.

주간 검수에서 시각화 수식, 예상값, 출처, 오래된 의존성, 시각화 실패율(로컬 검증 로그 또는 CI 결과; 개인정보 수집 없음)을 점검한다. 단순 위젯 수보다 기존 유형 재사용률과 개념 이해 기여도를 본다.

## 8. 보안 및 배포 설계

- `viz` 블록은 허용된 JSON 스키마만 수용. 임의 코드·HTML·SVG·script·원격 URL·동적 import 금지. 텍스트는 textContent 등 안전한 API, SVG는 허용된 속성과 DOM 생성으로 렌더링. JSON 인라인 시 `<` 이스케이프 유지. Markdown의 raw HTML도 점검.
- 기존 runjs는 독립 감사 대상으로 둔다. Node vm은 보안 경계가 아니며 Worker도 네트워크/저장 접근을 자동 차단하지 않는다. 신뢰하지 못한 외부 콘텐츠는 실행하지 않는다. 승인된 소스, 제한된 실행 환경, 네트워크 차단, 자원 제한, 위험 API 금지, 실행 격리 및 회귀 테스트를 설계한다. 외부 입력의 임의 코드 실행을 새 기능으로 늘리지 않는다. 제한을 충족할 수 없다면 사용자 승인 하에 사전 계산 fallback으로 축소한다.
- 필요 시 식 표현식을 허용하더라도 화이트리스트 파서/AST, 함수·심볼·깊이·길이 제한, prototype 접근 금지, 독립 보안 검토 후 별도 milestone. 초기에는 등록된 순수 함수만 사용한다.
- GitHub Pages는 정적 호스팅 유지. API 키·백엔드·비공개 입력을 프론트에 포함하지 않는다. CDN 가용성 의존을 줄이되 Artifact의 단일 파일/CSP 호환을 실제 확인한다. 신규 라이브러리는 빌드 타임 검증 우선, 런타임 지연 로딩/번들 크기 실측, 로컬 fallback 제공.
- WebGL 자원 dispose, RAF 중단, ResizeObserver 해제, 이벤트 구독 해제, Worker terminate, Object URL revoke, 라우트 전환 race 방지. 화면 밖/숨김 탭 정지, prefers-reduced-motion 지원.
- 접근성: 라벨과 키보드 입력, 눈에 보이는 포커스, 단위와 수치 텍스트, 색만으로 상태를 구분하지 않음, 차트 대체 표, 3D 대체 설명. 390px 모바일에서 좌우 잘림 금지.

## 9. 테스트 및 완료 조건

| 검사 | 통과 기준 (초기 제안) |
|---|---|
| 기존 기능 | baseline 테스트 전부 통과, 레거시 5종 값·상태·동작 보존 |
| Schema | 미등록 유형, 키, 역전 범위, 잘못된 단위/모델, 악성 문자열, oversized 데이터 거절 |
| 계산 | 모델별 정상/경계/무효 입력 및 독립 기준 테스트, 허용 오차 문서화 |
| E2E | 슬라이더 조작 → 결과 값 및 도형 변화 → reset, 여러 블록 독립, 라우팅·테마 전환 |
| 모바일 | 390px 및 좁은 320px, 주요 입력 가시성·터치, 수식/범례 겹침 없음 |
| 접근성 | 키보드 탐색, 이름 있는 입력, axe 검사 신규 critical/serious 0 목표 + 수동 검토 |
| 성능 | baseline 대비 HTML 크기/초기 로딩/프레임/메모리 측정; 2D 조작 p95 100ms 미만 초기 목표(측정 환경 기록), 초과 시 근거/수정 |
| 리소스 | 20회 라우트 왕복 시 남은 renderer/RAF/worker 없음, CPU·메모리 지속 증가 재현 여부 기록 |
| 장애 | CDN 차단, WebGL 미지원, 저장소 제한, 입력 오류에서도 글·복습 정상 동작 |
| 배포 | dist/index.html, dist/artifact.html 생성, Pages 실제 배포 확인; Artifact 환경 직접 검증 불가 시 미검증 표기 |
| 생성 운영 | 테스트 초안 1편으로 기존 validator→빌드→E2E→게시 전 검증 흐름 입증; 실제 예약 설정 변경은 별도 확인 |

테스트는 Node `node --test` 및 기존 Playwright를 중심으로 확장한다. 가능한 경우 Playwright skill/MCP로 실제 UI 스크린샷을 찍고 에러/상호작용을 확인한다. 스크린샷은 보조 근거이며 수치 검증을 대체하지 않는다. CI에 필요한 Playwright 버전과 브라우저 설치를 명시하고 npm ci로 재현 가능하게 한다(현재 package.json에는 Playwright 명시 의존성이 없음). 기존 Pages workflow에서 E2E를 직접 실행하거나 필수 별도 CI gate와 결합할 수 있다. 구현 환경에서 확인하지 못한 테스트는 PASS라고 적지 않는다.

## 10. 파일 구조 제안 (기존 파일 존중)

```text
engineering-knowledge-base/
  src/
    viz.js                    # 기존 호환 진입점
    play.js                   # 기존 실행 체험(별도 경로)
    visualization/            # 신규: 빌드 방식 확인 후 결정
      registry.js
      models/                 # 순수 계산
      primitives/             # 8개 공통 기반
      types/                  # 분야별 렌더러/프리셋
      adapters/               # 레거시 / three / 차트
  scripts/
    lib.mjs                   # 기존 콘텐츠 검증 확장
    build.mjs                 # 기존 단일 HTML 빌드 확장
  schemas/visualization.schema.json
  tests/visualization/        # model fixtures, regression, a11y
  docs/
    INTERACTIVE_KNOWLEDGE_ENGINE_PLAN.md
    TOOLS_AND_REFERENCES.md
    decisions/                # ADR
  .agents/skills/             # 필요 시 Codex가 지원하는 경로 재확인
  AUTOMATION.md               # 호환 릴리스 뒤 규칙 증분 수정
  AGENTS.md                   # 기존 파일이 있으면 병합, 없으면 생성
  HANDOFF.md                  # 구현·미검증·다음 작업 기록
```

기존 build.mjs의 수동 import 제거 방식은 중첩 모듈과 외부 import에 취약할 수 있으므로 M0에서 실제 검증한다. 필요한 경우 esbuild 등 빌드 전용 번들러를 비교하되 두 출력물·Worker·동적 Three import·CSP 보존을 완료 조건으로 한다. React/Next.js 전환은 별도 의사결정 없이는 금지.

## 11. 단계별 작업 계획

| Milestone | 범위 | 종료 증거 |
|---|---|---|
| M0 | 현재 main HEAD, 코드·문서·예약 작업 계약, baseline build/test, 외부 후보 조사 | 현황/ADR, 실제 테스트 로그, 실패/미확인 사항 |
| M1 | registry, schema, 순수 model, 공통 controls, legacy 호환 어댑터, fallback | 기존 5종 회귀 + 신규 JSON 단위/빌드/E2E |
| M2 | EDIE 핵심 프리셋(인장·스프링·틈새 유동·끼워맞춤·나사 리드·회전/형상), 4~6개 전문 유형 | 실제 글에 인라인 적용, 검산값·조작/리셋 검증 |
| M3 | P1 24종까지 증분 확대, 나머지 공통 기반·갤러리, 접근성/성능 | 유형별 fixture/테스트 및 카탈로그 enabled 상태 |
| M4 | DAILY 자동 생성 규격 전환, 기존 글 점진 backfill, Pages/Artifact 배포 게이트 | 새 콘텐츠 1편 이상의 재현 가능한 dry run 및 실제 환경 확인 |
| M5 | P2 나머지 24종, 필요 시 플러그인형 렌더러/외부 해석 결과 | 사용 필요성과 유지보수 근거, 동일 검증 게이트 |

24/48은 기획 목표다. 초기 구현 완료 기준은 M0~M2의 실제 작동이며 기능 수를 맞추기 위한 빈 컴포넌트 금지. 이후 우선순위는 실제 글 목록, 재사용 효과, 이해 가치에 따라 조정 가능하다. 개발 기간은 코드 현황과 가용 시간·도구 확인 전 확정하지 않는다.

## 12. Git 작업 규칙 및 산출물

- 작업 전 `git status`, `git rev-parse HEAD`, branch 확인. 기존 미커밋 변경을 건드리지 않는다. 원격 main 기준 `feature/interactive-knowledge-engine` 또는 사용자 지정 브랜치. 새 PR에 작은 논리 단위 커밋, 외부 소스는 라이선스/출처 기록.
- `npm ci`, `npm run validate`, `npm run build`, `npm run test`로 baseline을 기록하고 새 단계마다 재검증. 실패한 기존 테스트는 분리 기록하고 임의로 삭제/완화하지 않는다.
- 실제 예약 작업과 동시 수정 시 자동 생성 글을 보존. diff/rebase/충돌 검토, main 강제 푸시 금지. 배포나 main 병합은 승인된 범위 안에서만 수행.
- 산출물: 코드, schema, Registry 카탈로그, 예제 콘텐츠, 독립 fixture, 테스트 및 스크린샷, 의존성 ADR·라이선스, 최신 HANDOFF, 자동화 규칙 변경안.
- 보고 형식: 구현/부분 구현/미구현/미검증 구분, HEAD 및 브랜치, 명령·통과/실패 수, 실측 성능·환경, 변경 파일, 남은 위험, 다음 단계. 테스트하지 않은 내용을 완료로 표시 금지.

## 13. 성공 판단

콘텐츠 작성자가 새 코드를 쓰지 않고 이미 등록된 시각화를 선택해 검산 가능한 학습 블록을 생성할 수 있어야 한다. 읽는 사람은 변수를 변경하여 원리를 이해하고, 본문 설명과 실제 수치가 일치하는지 확인할 수 있어야 한다. 기존 자동화와 학습 기록이 유지되고, 하나의 시각화 실패가 학습 전체를 중단하지 않아야 한다.

향후 EDIE의 CAD/CAE 지식과 일반 CS·AI 지식을 동일한 학습 경험에 통합한다. 사용자에게 중요한 것은 컴포넌트 개수가 아니라 설명의 정확성, 탐구 가치, 지속 가능한 운영이다.
