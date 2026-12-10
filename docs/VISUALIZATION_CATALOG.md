# 시각화 카탈로그 (자동 생성)

`npm run catalog`가 `src/visualization/catalog.js`와 `models.js`에서 만든다. 직접 고치지 않는다.

- 전문 유형 48종: enabled 7 · legacy 5 · planned 36
- 사용 가능(enabled + legacy): 12종 / P1 목표 24종 중 12종
- enabled = 엔진 렌더러 + 등록 모델 + 독립 단위 테스트 + E2E. legacy = 기존 data-viz를 어댑터로 연결. planned = 콘텐츠에서 사용 불가(검증기가 거부).

## 공통 기반 8개

| ID | 기반 | 역할 | 상태 | 위치 |
|---|---|---|---|---|
| C01 | FormulaSimulator | 파라미터·범위·단위·계산·출력·오류 상태 | implemented | src/visualization/runtime.js (controls, outputs, diagnostics) |
| C02 | FunctionPlotter | 축·눈금·곡선·현재 점 표시, 로그 축 | implemented | src/visualization/runtime.js (sweep plot) + legacy bigo |
| C03 | DiagramRenderer | SVG 도형·화살표·치수선·라벨 | implemented | src/visualization/svg.js |
| C04 | GeometryRenderer | 2D/3D 좌표·기하·카메라 | partial | 2D: svg.js 좌표계 / 3D: viz.js create3D(legacy, 미추출) |
| C05 | GraphRenderer | 노드·엣지·레이아웃·경로 강조 | planned | 3D 지식 지도(mountKnowledgeMap)는 2026-12-10 제거, 개념 탐색은 목록·학습 경로로 대체 |
| C06 | StepVisualizer | 결정론적 알고리즘 스텝·이전/다음 | planned | - |
| C07 | AnimationController | 타임라인·재생·속도·가시성·정리 | planned | - (시간 의존 모델이 아직 없음) |
| C08 | DataVisualizer | 표·분포·산점도·대체 표 | partial | runtime.js 출력 표 + legacy ci |

## 전문 유형 48종

| 분야 | type | 내용 | 우선 | 상태 | 모델 / 레거시 이름 |
|---|---|---|---|---|---|
| 수학 | `function-plotter` | 함수 및 매개변수, 그래프 탐색 | P1 | planned | - |
| 수학 | `vector-playground` | 벡터·내적·사영·코사인 | P1 | legacy | data-viz="vector3d" |
| 수학 | `matrix-transformer` | 기저·행렬·회전·전단 | P1 | enabled | `rotation-2d-v1` |
| 수학 | `calculus-visualizer` | 접선·차분·적분 면적 | P1 | planned | - |
| 수학 | `optimization-visualizer` | 손실, 경사하강, 제약영역 | P1 | planned | - |
| 수학 | `equation-solver` | 근과 연립방정식 | P2 | planned | - |
| 수학 | `numerical-method-visualizer` | 반복, 잔차, 수렴, 발산 | P1 | planned | - |
| 수학 | `signal-visualizer` | 파동, 주파수, 표본화 | P2 | planned | - |
| 물리 | `force-diagram` | 자유물체도, 합력, 토크 | P1 | planned | - |
| 물리 | `material-deformation` | 응력·변형률·탄성 모델 | P1 | enabled | `axial-elastic-v1` |
| 물리 | `fluid-simulator` | 이상화된 압력·유량·점도 모델 | P1 | enabled | `slit-flow-v1` |
| 물리 | `mechanism-simulator` | 힌지, 나사, 링크의 기구학 | P1 | enabled | `screw-lead-v1` |
| 물리 | `spring-mass-simulator` | 정적 스프링, 이후 질량·감쇠 | P1 | enabled | `spring-static-v1` |
| 물리 | `contact-simulator` | 끼워맞춤, 접촉 간극과 공차 | P1 | enabled | `diametral-fit-v1` |
| 물리 | `thermal-visualizer` | 열전달·온도 분포 | P2 | planned | - |
| 물리 | `fem-visualizer` | 강성 행렬·메시·변위; 결과 출처 명시 | P2 | planned | - |
| 물리 | `motion-simulator` | 속도·가속도·운동 방정식 | P2 | planned | - |
| CAD | `geometry-2d` | 점·선·다각형·곡선 | P1 | planned | - |
| CAD | `geometry-3d` | 공간 좌표·표면 | P2 | planned | - |
| CAD | `projection-visualizer` | 정투영·원근·단면 | P1 | planned | - |
| CAD | `cad-operation-visualizer` | 돌출·회전·Boolean 개념 | P1 | enabled | `revolve-profile-v1` |
| CAD | `mesh-visualizer` | 삼각분할·노멀·해상도 | P2 | planned | - |
| CAD | `intersection-visualizer` | 교차·충돌·간섭 | P2 | planned | - |
| CAD | `assembly-viewer` | 조립·분해·부품 선택 | P2 | planned | - |
| CS | `sorting-visualizer` | 정렬 단계, 비교 횟수 | P2 | planned | - |
| CS | `graph-visualizer` | 그래프, 연결성, 순회 | P1 | planned | - |
| CS | `tree-visualizer` | 트리·B-Tree 삽입·분할 | P1 | legacy | data-viz="btree3d" |
| CS | `pathfinding-visualizer` | BFS·Dijkstra·A* | P1 | planned | - |
| CS | `data-structure-visualizer` | 배열·스택·큐·해시 | P2 | planned | - |
| CS | `memory-visualizer` | 메모리·스택·힙 | P2 | planned | - |
| CS | `execution-visualizer` | 코드 실행 상태; runjs와 차이 명시 | P2 | planned | - |
| CS | `complexity-visualizer` | Big-O·시간/공간 | P1 | legacy | data-viz="bigo" |
| AI | `neural-network-visualizer` | 순전파·역전파 | P2 | planned | - |
| AI | `attention-visualizer` | Q/K/V·softmax·가중치 | P1 | planned | - |
| AI | `embedding-visualizer` | 벡터 검색, top-k | P1 | legacy | data-viz="embed3d" |
| AI | `training-visualizer` | 손실·학습률·과적합 | P2 | planned | - |
| AI | `classification-visualizer` | 결정경계·분류 지표 | P2 | planned | - |
| AI | `tokenization-visualizer` | 토큰 경계·문맥 입력 | P2 | planned | - |
| 통계 | `distribution-visualizer` | 분포·기댓값·분산 | P1 | planned | - |
| 통계 | `sampling-simulator` | 표본·신뢰구간·몬테카를로 | P1 | legacy | data-viz="ci" |
| 통계 | `regression-visualizer` | 회귀·잔차·상관 | P2 | planned | - |
| 통계 | `statistical-test-visualizer` | 검정·오류·p값 | P2 | planned | - |
| 통계 | `chart-explorer` | 데이터 비교·필터·표 | P2 | planned | - |
| 시스템 | `architecture-diagram` | 시스템 구성·의존성 | P1 | planned | - |
| 시스템 | `sequence-visualizer` | API·메시지 순서 | P2 | planned | - |
| 시스템 | `state-machine-visualizer` | 상태 전이·이벤트 | P2 | planned | - |
| 시스템 | `database-visualizer` | ERD·JOIN·인덱스 | P2 | planned | - |
| 시스템 | `network-simulator` | 요청/응답·지연 | P2 | planned | - |

## 등록 모델

### `axial-elastic-v1` — 균일 단면 봉의 단축 인장(선형 탄성)

| 입력 | 단위 | 유효 범위 | 기본값 |
|---|---|---|---|
| `force` 하중 F | N | 0 ~ 100000 | 10 |
| `young` 탄성계수 E | MPa | 1 ~ 400000 | 1500 |
| `lengthMm` 길이 L | mm | 1 ~ 10000 | 100 |
| `areaMm2` 단면적 A | mm² | 0.01 ~ 100000 | 10 |

| 출력 | 단위 |
|---|---|
| `stressMPa` 응력 σ = F/A | MPa |
| `strain` 변형률 ε = σ/E | - |
| `deltaMm` 늘어난 길이 ΔL = εL | mm |

가정: 균일한 단면의 단축 인장 / 선형 탄성(후크 법칙)과 작은 변형

### `spring-static-v1` — 선형 스프링의 정적 평형(후크 법칙)

| 입력 | 단위 | 유효 범위 | 기본값 |
|---|---|---|---|
| `force` 하중 F | N | 0 ~ 10000 | 20 |
| `k` 스프링 상수 k | N/mm | 0.01 ~ 10000 | 10 |
| `freeLengthMm` 자유 길이 L₀ | mm | 1 ~ 1000 | 40 |

| 출력 | 단위 |
|---|---|
| `xMm` 처짐 x = F/k | mm |
| `lengthMm` 하중 시 길이 L₀ − x | mm |
| `energyMJ` 저장 에너지 U = ½Fx | mJ |

가정: 정적 평형(가속·감쇠 없음) / 선형 스프링: 처짐 범위 안에서 k 일정 / 압축 스프링의 밀착(솔리드 높이) 이전 구간

### `slit-flow-v1` — 평행 평판 틈새의 압력 구동 층류(평면 푸아죄유)

| 입력 | 단위 | 유효 범위 | 기본값 |
|---|---|---|---|
| `widthMm` 틈새 폭 w | mm | 0.1 ~ 1000 | 10 |
| `gapUm` 틈새 높이 h | μm | 1 ~ 2000 | 20 |
| `dPkPa` 압력차 ΔP | kPa | 0 ~ 10000 | 30 |
| `viscosityPas` 점도 μ | Pa·s | 0.0001 ~ 1000 | 1 |
| `lengthMm` 흐름 길이 L | mm | 0.1 ~ 1000 | 2 |
| `densityKgM3` 밀도 ρ | kg/m³ | 1 ~ 20000 | 1000 |

| 출력 | 단위 |
|---|---|
| `flowMlMin` 유량 Q = wh³ΔP/(12μL) | mL/min |
| `meanVelocityMmS` 평균 유속 Q/(wh) | mm/s |
| `reynolds` 레이놀즈 수 ρ·u·2h/μ | - |

가정: 뉴턴 유체, 비압축성, 정상 층류 / 평행한 두 평판 사이의 좁은 틈새(w ≫ h, L ≫ h) / 벽면 미끄럼 없음, 젖음·표면장력·벽 변형 무시

### `diametral-fit-v1` — 동심 원통 끼워맞춤의 틈새(명목 강체 치수)

| 입력 | 단위 | 유효 범위 | 기본값 |
|---|---|---|---|
| `holeMm` 구멍 최소 지름 D | mm | 0.1 ~ 2000 | 15 |
| `shaftMm` 축 최대 지름 d | mm | 0.1 ~ 2000 | 15.05 |
| `holeTolUm` 구멍 공차 폭 | μm | 0 ~ 1000 | 0 |
| `shaftTolUm` 축 공차 폭 | μm | 0 ~ 1000 | 0 |

| 출력 | 단위 |
|---|---|
| `diametralMm` 지름 틈새 D − d | mm |
| `radialMm` 반경 틈새 (D − d)/2 | mm |
| `maxClearanceUm` 최대 틈새 (D+T_h) − (d−T_s) | μm |
| `minClearanceUm` 최소 틈새 D − d | μm |
| `fitCode` 판정 코드(1 헐거움, 0 중간, −1 억지) | - |

가정: 동심으로 놓인 강체 원통(편심·진원도·변형 무시) / 구멍은 D에서 D+T_h 사이, 축은 d−T_s에서 d 사이 치수 / 밀폐·조립력 판정이 아니라 치수 관계만 계산

### `screw-lead-v1` — 나사의 피치·줄 수·리드와 축 방향 이동

| 입력 | 단위 | 유효 범위 | 기본값 |
|---|---|---|---|
| `pitchMm` 피치 P | mm | 0.05 ~ 50 | 1.5 |
| `starts` 줄 수 n | 줄 | 1 ~ 8 (정수) | 2 |
| `turns` 회전 수 | 회전 | -20 ~ 20 | 2 |

| 출력 | 단위 |
|---|---|
| `leadMm` 리드 l = nP | mm/rev |
| `travelMm` 축 방향 이동 z = l·θ/(2π) | mm |
| `angleDeg` 회전각 θ | ° |

가정: 이상적 나사 운동(백래시·탄성 변형·미끄럼 없음) / 피치는 인접한 나사산 사이 거리, 리드는 한 바퀴당 전진 거리

### `rotation-2d-v1` — 2차원 회전 변환 p′ = R(θ)p

| 입력 | 단위 | 유효 범위 | 기본값 |
|---|---|---|---|
| `x` 점 p의 x | - | -100 ~ 100 | 10 |
| `y` 점 p의 y | - | -100 ~ 100 | 0 |
| `angleDeg` 회전각 θ(반시계 +) | ° | -360 ~ 360 | 90 |

| 출력 | 단위 |
|---|---|
| `xr` x′ = x cosθ − y sinθ | - |
| `yr` y′ = x sinθ + y cosθ | - |
| `norm` |p′| (= |p|, 회전은 길이 보존) | - |
| `det` det R(θ) | - |

가정: 원점 기준 회전, 오른손 좌표계(x 오른쪽, y 위쪽) / 각도는 도(°) 입력을 라디안으로 바꿔 계산

### `revolve-profile-v1` — 직사각형 반단면을 축 둘레로 회전한 회전체(파푸스 정리)

| 입력 | 단위 | 유효 범위 | 기본값 |
|---|---|---|---|
| `outerMm` 바깥 반지름 R | mm | 0.1 ~ 1000 | 10 |
| `innerMm` 안쪽 반지름 r | mm | 0 ~ 999 | 0 |
| `heightMm` 높이 h | mm | 0.1 ~ 1000 | 20 |
| `sweepDeg` 회전 각도 | ° | 1 ~ 360 | 360 |

| 출력 | 단위 |
|---|---|
| `areaMm2` 반단면 넓이 A = (R − r)h | mm² |
| `centroidMm` 도심 반지름 r̄ = (R + r)/2 | mm |
| `volumePappusMm3` 부피(파푸스) V = A·r̄·φ | mm³ |
| `volumeDirectMm3` 부피(직접) V = ½φ(R² − r²)h | mm³ |

가정: 반단면은 회전축과 겹치지 않는 직사각형(r ≥ 0) / 교육용 부피 계산이며 B-rep 형상 생성이 아님

