# ADR-003: 렌더링 라이브러리 — M1~M2는 자체 SVG, 외부 차트·기하 라이브러리는 보류

- 날짜: 2026-12-07 · 상태: 채택(재검토 조건 있음)
- 목표: C02 FunctionPlotter, C03 DiagramRenderer, C04(2D) GeometryRenderer를 구현해 7개 enabled 유형을 그린다.

## 후보 조사 (npm 레지스트리 메타데이터로 확인, 2026-12-07)

| 후보 | 버전·라이선스 | 크기(unpacked) | 판단 |
|---|---|---|---|
| 자체 SVG (`src/visualization/svg.js`) | — | 약 3 KB 소스 | **채택**. 화살표·치수선·축·눈금·곡선이면 충분. CSS 변수로 다크/라이트 자동 대응, textContent만 사용 |
| D3 | 7.9.2, ISC | 0.9 MB(+ d3-* 하위 패키지 30여 개) | 보류. 지금 필요한 것은 선형 스케일과 눈금 정도라 `linScale`·`niceTicks` 몇 줄로 대체. 그래프 레이아웃(C05)이나 데이터 조인이 많은 유형(chart-explorer)에서 `d3-scale`·`d3-force` 개별 모듈 재검토 |
| JSXGraph | 1.14.4, MIT 또는 LGPL-3.0-or-later | 75 MB(배포물 전체) | 보류. 드래그 가능한 기하(geometry-2d, projection)에 강점이 있으나 지금 유형은 슬라이더 입력만 필요. 도입 시 MIT 선택 고지, 번들·Artifact CSP PoC 필요 |
| Plotly.js (dist-min) | 4.3.1, MIT | 6.2 MB | 기각(현 단계). 단일 HTML이 이미 13 MB대이고 Artifact 크기 한도(16 MB)를 고려하면 3 MB급 추가는 위험 |
| Mermaid | 12.4.1, MIT | 131 MB(의존성에 d3·katex 0.18·marked 16 등) | 기각(런타임). architecture/sequence/state 유형 구현 시 **빌드 타임 정적 SVG 생성**만 재검토(보안 모드 strict) |

## 근거

- 단일 파일 제약: 빌드 결과가 약 13.5 MB이고 Artifact 페이지 한도는 16 MB. 대형 런타임 라이브러리를 넣을 여유가 작다.
- 계산과 그림이 같은 상태에서 나와야 한다(기획안 0장). 자체 렌더러는 모델 출력만 받아 그린다(`types.js` 주석 규칙).
- 성능: 슬릿 유동 블록(그래프 96점)의 입력 처리 p95 0.5~1.4 ms(헤드리스 Chromium, E2E 실측 3회).
- 디자인 레퍼런스(Explorable Explanations, Red Blob Games, PhET 등)는 원리만 참고했고 코드·그림을 복제하지 않았다.

## 재검토 조건

드래그 기하가 필요한 유형(geometry-2d, projection-visualizer), 그래프 레이아웃(graph-visualizer, pathfinding), 다이어그램 유형(architecture/sequence/state)을 enabled로 올릴 때 각각 PoC + 번들 크기 측정 + Artifact 확인 후 별도 ADR.
