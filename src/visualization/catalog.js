// Interactive Knowledge Engine — 공통 기반 8개와 전문 시각화 유형 48개 카탈로그.
// status
//   enabled : 엔진 렌더러 + 등록 모델 + 독립 단위 테스트 + E2E가 있는 유형(콘텐츠에서 사용 가능)
//   legacy  : 기존 data-viz 시각화를 어댑터로 연결한 유형(기존 UI·결과 보존, viz 블록에서도 사용 가능)
//   planned : 장기 목표. 콘텐츠에서 사용 불가(검증기가 거부). 빈 구현을 만들지 않는다.
// 진척은 등록 수가 아니라 enabled/legacy(실제 동작·검증) 수로 센다.

export const FOUNDATIONS = [
  { id: 'C01', name: 'FormulaSimulator', role: '파라미터·범위·단위·계산·출력·오류 상태', status: 'implemented', where: 'src/visualization/runtime.js (controls, outputs, diagnostics)' },
  { id: 'C02', name: 'FunctionPlotter', role: '축·눈금·곡선·현재 점 표시, 로그 축', status: 'implemented', where: 'src/visualization/runtime.js (sweep plot) + legacy bigo' },
  { id: 'C03', name: 'DiagramRenderer', role: 'SVG 도형·화살표·치수선·라벨', status: 'implemented', where: 'src/visualization/svg.js' },
  { id: 'C04', name: 'GeometryRenderer', role: '2D/3D 좌표·기하·카메라', status: 'partial', where: '2D: svg.js 좌표계 / 3D: viz.js create3D(legacy, 미추출)' },
  { id: 'C05', name: 'GraphRenderer', role: '노드·엣지·레이아웃·경로 강조', status: 'planned', where: '3D 지식 지도(mountKnowledgeMap)는 2026-12-10 제거, 개념 탐색은 목록·학습 경로로 대체' },
  { id: 'C06', name: 'StepVisualizer', role: '결정론적 알고리즘 스텝·이전/다음', status: 'planned', where: '-' },
  { id: 'C07', name: 'AnimationController', role: '타임라인·재생·속도·가시성·정리', status: 'planned', where: '- (시간 의존 모델이 아직 없음)' },
  { id: 'C08', name: 'DataVisualizer', role: '표·분포·산점도·대체 표', status: 'partial', where: 'runtime.js 출력 표 + legacy ci' },
];

const vizType = (id, field, title, priority, status = 'planned', extra = {}) => ({ id, field, title, priority, status, models: [], ...extra });

export const TYPES = [
  // 수학
  vizType('function-plotter', '수학', '함수 및 매개변수, 그래프 탐색', 'P1'),
  vizType('vector-playground', '수학', '벡터·내적·사영·코사인', 'P1', 'legacy', { legacyAlias: 'vector3d' }),
  vizType('matrix-transformer', '수학', '기저·행렬·회전·전단', 'P1', 'enabled', { models: ['rotation-2d-v1'] }),
  vizType('calculus-visualizer', '수학', '접선·차분·적분 면적', 'P1'),
  vizType('optimization-visualizer', '수학', '손실, 경사하강, 제약영역', 'P1'),
  vizType('equation-solver', '수학', '근과 연립방정식', 'P2'),
  vizType('numerical-method-visualizer', '수학', '반복, 잔차, 수렴, 발산', 'P1'),
  vizType('signal-visualizer', '수학', '파동, 주파수, 표본화', 'P2'),
  // 물리
  vizType('force-diagram', '물리', '자유물체도, 합력, 토크', 'P1'),
  vizType('material-deformation', '물리', '응력·변형률·탄성 모델', 'P1', 'enabled', { models: ['axial-elastic-v1'] }),
  vizType('fluid-simulator', '물리', '이상화된 압력·유량·점도 모델', 'P1', 'enabled', { models: ['slit-flow-v1'] }),
  vizType('mechanism-simulator', '물리', '힌지, 나사, 링크의 기구학', 'P1', 'enabled', { models: ['screw-lead-v1'] }),
  vizType('spring-mass-simulator', '물리', '정적 스프링, 이후 질량·감쇠', 'P1', 'enabled', { models: ['spring-static-v1'] }),
  vizType('contact-simulator', '물리', '끼워맞춤, 접촉 간극과 공차', 'P1', 'enabled', { models: ['diametral-fit-v1'] }),
  vizType('thermal-visualizer', '물리', '열전달·온도 분포', 'P2'),
  vizType('fem-visualizer', '물리', '강성 행렬·메시·변위; 결과 출처 명시', 'P2'),
  vizType('motion-simulator', '물리', '속도·가속도·운동 방정식', 'P2'),
  // CAD
  vizType('geometry-2d', 'CAD', '점·선·다각형·곡선', 'P1'),
  vizType('geometry-3d', 'CAD', '공간 좌표·표면', 'P2'),
  vizType('projection-visualizer', 'CAD', '정투영·원근·단면', 'P1'),
  vizType('cad-operation-visualizer', 'CAD', '돌출·회전·Boolean 개념', 'P1', 'enabled', { models: ['revolve-profile-v1'] }),
  vizType('mesh-visualizer', 'CAD', '삼각분할·노멀·해상도', 'P2'),
  vizType('intersection-visualizer', 'CAD', '교차·충돌·간섭', 'P2'),
  vizType('assembly-viewer', 'CAD', '조립·분해·부품 선택', 'P2'),
  // CS
  vizType('sorting-visualizer', 'CS', '정렬 단계, 비교 횟수', 'P2'),
  vizType('graph-visualizer', 'CS', '그래프, 연결성, 순회', 'P1'),
  vizType('tree-visualizer', 'CS', '트리·B-Tree 삽입·분할', 'P1', 'legacy', { legacyAlias: 'btree3d' }),
  vizType('pathfinding-visualizer', 'CS', 'BFS·Dijkstra·A*', 'P1'),
  vizType('data-structure-visualizer', 'CS', '배열·스택·큐·해시', 'P2'),
  vizType('memory-visualizer', 'CS', '메모리·스택·힙', 'P2'),
  vizType('execution-visualizer', 'CS', '코드 실행 상태; runjs와 차이 명시', 'P2'),
  vizType('complexity-visualizer', 'CS', 'Big-O·시간/공간', 'P1', 'legacy', { legacyAlias: 'bigo' }),
  // AI
  vizType('neural-network-visualizer', 'AI', '순전파·역전파', 'P2'),
  vizType('attention-visualizer', 'AI', 'Q/K/V·softmax·가중치', 'P1'),
  vizType('embedding-visualizer', 'AI', '벡터 검색, top-k', 'P1', 'legacy', { legacyAlias: 'embed3d' }),
  vizType('training-visualizer', 'AI', '손실·학습률·과적합', 'P2'),
  vizType('classification-visualizer', 'AI', '결정경계·분류 지표', 'P2'),
  vizType('tokenization-visualizer', 'AI', '토큰 경계·문맥 입력', 'P2'),
  // 통계
  vizType('distribution-visualizer', '통계', '분포·기댓값·분산', 'P1'),
  vizType('sampling-simulator', '통계', '표본·신뢰구간·몬테카를로', 'P1', 'legacy', { legacyAlias: 'ci' }),
  vizType('regression-visualizer', '통계', '회귀·잔차·상관', 'P2'),
  vizType('statistical-test-visualizer', '통계', '검정·오류·p값', 'P2'),
  vizType('chart-explorer', '통계', '데이터 비교·필터·표', 'P2'),
  // 시스템
  vizType('architecture-diagram', '시스템', '시스템 구성·의존성', 'P1'),
  vizType('sequence-visualizer', '시스템', 'API·메시지 순서', 'P2'),
  vizType('state-machine-visualizer', '시스템', '상태 전이·이벤트', 'P2'),
  vizType('database-visualizer', '시스템', 'ERD·JOIN·인덱스', 'P2'),
  vizType('network-simulator', '시스템', '요청/응답·지연', 'P2'),
];

export const TYPE_BY_ID = Object.fromEntries(TYPES.map((t) => [t.id, t]));
/** 기존 data-viz 이름 → 카탈로그 유형 */
export const LEGACY_ALIAS = Object.fromEntries(TYPES.filter((t) => t.legacyAlias).map((t) => [t.legacyAlias, t.id]));
export const usableType = (id) => ['enabled', 'legacy'].includes(TYPE_BY_ID[id]?.status);
