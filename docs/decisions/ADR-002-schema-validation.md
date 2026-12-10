# ADR-002: viz 블록 검증 — JSON Schema(Ajv, 빌드 전용) + 자체 의미 검증

- 날짜: 2026-12-07 · 상태: 채택
- 목표: 매일 생성되는 선언형 `viz` JSON을 게시 전에 막는다. 알 수 없는 유형·모델, 잘못된 범위·단위, 위험 문자열, 틀린 검산값은 게시 차단.

## 후보

| 후보 | 버전·라이선스 | 판단 |
|---|---|---|
| Ajv | 8.20.0 (2026-04-24 배포), MIT, 의존성 4개(fast-deep-equal, fast-uri, json-schema-traverse, require-from-string) | **채택(devDependency)**. 구조 규칙(필수 키, 추가 키 거부, 패턴, 길이·개수 제한)을 `schemas/visualization.schema.json` 한 곳에 선언하고 그대로 실행 |
| 기존 validator 확장만 | — | 구조 규칙을 손코드로 두면 스키마 문서와 코드가 어긋나기 쉬움 |

## 결정

두 단계로 검사한다(`src/visualization/schema.js#validateVizBlock`).
1. **구조**: Ajv 2020-12, `strict: true`, `allErrors: true`. 추가 키 거부(→ `"__proto__"` 같은 키도 거부), 문자열 길이, 매개변수 8개·검산 16개 제한.
2. **의미**(Ajv로 표현하기 어려운 것): 유형이 enabled/legacy인지, 유형-모델 허용 조합, 매개변수 키·단위가 모델과 일치하는지, `min ≤ default ≤ max`, **슬라이더 범위가 모델 유효 범위를 넘지 않는지**, 상수 범위, 출력·그래프 키, 위험 문자열(`<`, `>`, `javascript:`, `://`, `on…=`, 제어 문자), 블록 32 KiB, 눈금 수 10,000개, **checks 전부 재계산 + 기본값 상태 검산 1개 이상 필수**.

## 보안·배포

- Ajv는 빌드(Node)에서만 실행하고 브라우저 번들에 들어가지 않는다(번들 크기 영향 0).
- 브라우저는 빌드가 검증한 JSON만 받는다. 런타임은 모델 평가 시 다시 범위·유한성을 확인하고, 실패하면 그 블록에만 안내를 띄운다.
- `npm audit`: 새 경고 없음. 기존 경고는 katex 0.16.9(moderate)로 이번 작업과 무관하며 별도 업데이트 PR 대상(빌드 타임 사용, 신뢰된 저장소 콘텐츠만 렌더링).

## 검증

`tests/visualization.test.mjs`의 스키마 거부 사례 17종 + 보안 입력 7종 + 레거시 규칙, 마크다운 연결 테스트.
