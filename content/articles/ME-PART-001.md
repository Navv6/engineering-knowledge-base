---json
{
  "id": "ME-PART-001",
  "concept": "me-part-dimensions",
  "track": "engineering",
  "title": "기계 부품의 치수: 끼워맞춤 공차·나사 리드·회전체 부피",
  "title_en": "Fits, Screw Lead and Solids of Revolution",
  "difficulty": "입문",
  "depth": ["L1", "L2", "L3"],
  "reading_minutes": 15,
  "objectives": [
    "구멍과 축의 치수 범위로 최소·최대 틈새를 계산하고 헐거움·중간·억지 끼워맞춤을 판정할 수 있다.",
    "나사의 피치와 리드를 구분하고, 회전 수로 축 방향 이동 거리를 계산할 수 있다.",
    "반단면을 축 둘레로 돌린 회전체의 부피를 파푸스 정리로 계산하고 직접 적분 결과와 비교할 수 있다.",
    "이 세 계산이 CAD에서 치수·나사·회전(Revolve) 기능의 바탕이 되는 방식과 한계를 설명할 수 있다."
  ],
  "prerequisites": ["행렬과 선형변환(MATH-LA-002)", "응력·변형률과 선형 탄성(ME-SOLID-001)"],
  "roles": ["FDE"],
  "tags": ["기계공학", "CAD", "공차", "끼워맞춤", "나사", "회전체", "인터랙티브"],
  "status": "published",
  "version": 1,
  "created_at": "2026-12-07",
  "updated_at": "2026-12-07",
  "verified_at": "2026-12-07",
  "sources": [
    { "title": "ISO 286-1:2010 Geometrical product specifications (GPS) — ISO code system for tolerances on linear sizes — Part 1: Basis of tolerances, deviations and fits", "source_type": "standard" },
    { "title": "Budynas, R. G., Nisbett, J. K. Shigley's Mechanical Engineering Design, 11th ed. McGraw-Hill, 2020 (끼워맞춤 공차, 나사·체결 장)", "source_type": "textbook" },
    { "title": "Stewart, J. Calculus: Early Transcendentals, 9th ed. Cengage, 2020 (회전체의 부피, 질량중심과 파푸스 정리)", "source_type": "textbook" },
    { "title": "MIT OpenCourseWare 2.007 Design and Manufacturing I (Spring 2009)", "url": "https://ocw.mit.edu/courses/2-007-design-and-manufacturing-i-spring-2009/", "source_type": "lecture" }
  ]
}
---

## 0. 한눈에 보기 (입문)

### 한 줄 요약
부품은 도면 치수와 **정확히 같게** 만들 수 없다. 그래서 "이 범위 안이면 합격"이라는 **공차**를 정하고, 구멍과 축의 범위가 겹치는 방식으로 **끼워맞춤**(헐겁게 돌아가는지, 꽉 끼는지)을 정한다. 나사는 한 바퀴 돌릴 때 **리드**만큼 전진하고, 단면을 축 둘레로 돌린 **회전체**의 부피는 "단면 넓이 × 단면 중심이 지나간 거리"다.

### 쉬운 설명
병뚜껑을 생각해 보자. 뚜껑 안쪽(구멍)이 병 입구(축)보다 너무 크면 헐렁하고, 작으면 안 닫힌다. 공장에서 만드는 치수는 조금씩 다르므로 "구멍은 15.000~15.018 mm, 축은 14.983~14.994 mm"처럼 범위를 정한다. 이 경우 가장 꽉 낄 때도 6 μm(0.006 mm) 틈이 남아 항상 돌아간다.

뚜껑을 한 바퀴 돌리면 뚜껑이 일정 거리만큼 내려온다. 그 거리가 리드다. 나사산이 두 줄이면 한 바퀴에 두 칸씩 간다.

### 내 프로젝트에서는
- 확인된 프로젝트 사실 중 공차·나사·형상 계산을 다룬 기록은 없다. Preflight는 제조 현장(샘플조달·시사출·CT 테스트·샘플 출고) 현황을 다루는 시스템이다(포트폴리오 기재). 이 글은 그 현장의 도면·부품 용어를 이해하는 배경으로 읽는다(10절은 적용 아이디어).

### 먼저 알면 좋은 것
- 행렬과 선형변환(MATH-LA-002): 회전 변환(회전체는 단면을 회전시켜 만든다)
- 응력·변형률과 선형 탄성(ME-SOLID-001): 억지 끼워맞춤이 왜 부품을 누르는지

### 쉬운 확인 질문

<details class="qa" data-type="easy"><summary>Q1. 구멍 지름이 15.00 mm, 축 지름이 15.05 mm면 이 둘은 헐겁게 들어가는가?</summary>

**정답.** 아니다. 축이 0.05 mm 더 크다(틈새 −0.05 mm). 힘을 주어 끼워야 하는 억지 끼워맞춤이다. 반지름으로는 0.025 mm씩 겹친다.

**해설.** 틈새 = 구멍 − 축. 음수면 죔새(겹침)다.

</details>

<details class="qa" data-type="easy"><summary>Q2. 피치 1.5 mm인 한 줄 나사를 2바퀴 돌리면 얼마나 전진하는가?</summary>

**정답.** 3 mm. 한 줄 나사는 리드 = 피치다.

**해설.** 이동 거리 = 리드 × 회전 수.

</details>

## 1. 핵심 요약

- **틈새** = 구멍 치수 − 축 치수. **최소 틈새** = 구멍 최소 − 축 최대, **최대 틈새** = 구멍 최대 − 축 최소.
- **판정:** 최소 틈새 > 0이면 **헐거움**(항상 틈), 최대 틈새 < 0이면 **억지**(항상 겹침), 그 사이면 **중간**(조합에 따라 틈 또는 겹침).
- **ISO 286 표기:** 예 Ø15 H7/g6. 대문자 = 구멍, 소문자 = 축, 숫자 = 공차 등급(IT). H 구멍은 아래 치수차가 0.
- **나사:** 피치 $P$ = 이웃 나사산 사이 거리, 리드 $l = nP$($n$ 줄 수), 축 방향 이동 $z = l\,\theta/(2\pi)$.
- **회전체 부피(파푸스 정리):** $V = A \cdot \bar{r} \cdot \varphi$. $A$ 단면 넓이, $\bar{r}$ 단면 도심의 회전 반지름, $\varphi$ 회전각(라디안). 직사각형 단면이면 $V = \tfrac12\varphi(R^2 - r^2)h$와 같다.

## 2. 개념과 등장 배경

19세기 산업화로 부품을 여러 공장에서 따로 만들어 조립하게 되자(호환성 생산), "아무 축이나 아무 구멍에 맞아야 한다"는 요구가 생겼다. 치수를 한 값이 아니라 범위로 지정하고 범위끼리의 관계로 끼워맞춤을 정하는 체계가 각국 표준을 거쳐 ISO 286으로 정리되었다. 오늘날 도면의 "Ø15 H7/g6" 한 줄이 구멍과 축의 허용 범위 전체를 뜻한다.

나사는 회전을 직선 이동으로 바꾸는 가장 오래된 기계 요소 중 하나다. 회전체의 부피를 단면과 도심으로 구하는 정리는 고대 그리스의 파푸스(Pappus of Alexandria)의 이름으로 불린다. CAD의 회전(Revolve) 기능과 질량 특성 계산은 같은 기하를 쓴다.

## 3. 직관적 설명 및 기초 이론

### 공차역 그림
기준 치수 선(0) 위아래에 구멍과 축의 허용 범위를 막대로 그린다(5절의 그림). 구멍 막대가 축 막대보다 완전히 위에 있으면 항상 틈이 있고(헐거움), 완전히 아래면 항상 겹친다(억지), 겹쳐 있으면 중간이다.

### 피치와 리드
나사산을 옆에서 보면 비스듬한 줄이 일정 간격으로 있다. 그 간격이 피치다. 줄이 두 가닥(2줄 나사)이면 같은 간격 안에서 줄이 번갈아 나오므로, 한 가닥을 따라가면 한 바퀴에 두 칸(2P)을 간다. 빨리 여닫는 용기 뚜껑이 여러 줄 나사인 이유다.

### 파푸스 정리
단면을 축 둘레로 돌리면 단면의 모든 점이 원을 그린다. 단면 전체를 "도심에 모인 넓이"로 보면, 도심이 지나간 거리 $\bar{r}\varphi$만큼 넓이 $A$가 쓸고 지나간 부피가 된다.

## 4. 엄밀한 정의와 작동 원리

### 끼워맞춤
구멍 치수 $D \in [D_{min}, D_{min} + T_h]$, 축 치수 $d \in [d_{max} - T_s, d_{max}]$이면
최소 틈새 $= D_{min} - d_{max}$, 최대 틈새 $= (D_{min} + T_h) - (d_{max} - T_s)$.
Ø15(10~18 mm 구간)의 ISO 286 값: IT7 = 18 μm, IT6 = 11 μm, g의 위 치수차 −6 μm, k의 아래 치수차 +1 μm. 따라서 H7 구멍 15.000~15.018, g6 축 14.983~14.994, k6 축 15.001~15.012 mm.

### 나사
회전각 $\theta$(라디안)에 대해 $z = l\theta/(2\pi)$. 회전 수 $N$이면 $z = lN$. 방향(오른나사·왼나사)에 따라 부호가 바뀐다.

### 회전체
반지름 $r$~$R$, 높이 $h$인 직사각형 단면: $A = (R - r)h$, $\bar{r} = (R + r)/2$. $V = A\bar{r}\varphi = \tfrac12\varphi(R^2 - r^2)h$. $\varphi = 2\pi$이면 중공 원통 $\pi(R^2 - r^2)h$.

## 5. 직접 해보기

### 끼워맞춤: 공차역 그림

```viz
{
 "schemaVersion": 1,
 "id": "fit-h7",
 "type": "contact-simulator",
 "model": "diametral-fit-v1",
 "title": "Ø15 H7 구멍과 축의 끼워맞춤",
 "objective": "축의 최대 치수를 바꿔 g6(헐거움) → k6(중간) → 억지로 판정이 바뀌는 경계를 찾고, 공차 폭을 넓히면 최소·최대 틈새가 어떻게 벌어지는지 본다.",
 "parameters": [
  {"key": "shaftMm", "label": "축 최대 지름 d", "unit": "mm", "min": 14.95, "max": 15.05, "step": 0.001, "default": 14.994},
  {"key": "holeTolUm", "label": "구멍 공차 폭 T_h", "unit": "μm", "min": 0, "max": 40, "step": 1, "default": 18},
  {"key": "shaftTolUm", "label": "축 공차 폭 T_s", "unit": "μm", "min": 0, "max": 40, "step": 1, "default": 11}
 ],
 "constants": {"holeMm": 15},
 "outputs": ["minClearanceUm", "maxClearanceUm", "fitCode", "radialMm"],
 "assumptions": ["구멍 최소 지름은 기준 치수 15 mm(H 구멍)로 고정", "ISO 286 값(IT6 11 μm, IT7 18 μm, g −6 μm, k +1 μm)은 Ø10~18 구간 기준"],
 "fallback": "기본값(H7 구멍 15.000~15.018 mm, g6 축 14.983~14.994 mm)에서 최소 틈새 6 μm, 최대 틈새 35 μm로 헐거움 끼워맞춤이다. 축 최대 지름을 15.012 mm(k6)로 바꾸면 −12~+17 μm로 중간 끼워맞춤이 된다.",
 "checks": [
  {"inputs": {"shaftMm": 14.994, "holeTolUm": 18, "shaftTolUm": 11}, "expected": {"minClearanceUm": 6, "maxClearanceUm": 35, "fitCode": 1}, "absTol": 1e-6},
  {"inputs": {"shaftMm": 15.012}, "expected": {"minClearanceUm": -12, "maxClearanceUm": 17, "fitCode": 0}, "absTol": 1e-6},
  {"inputs": {"shaftMm": 15.04}, "expected": {"minClearanceUm": -40, "maxClearanceUm": -11, "fitCode": -1}, "absTol": 1e-6},
  {"inputs": {"shaftMm": 15.05, "holeTolUm": 0, "shaftTolUm": 0}, "expected": {"minClearanceUm": -50, "radialMm": -0.025, "fitCode": -1}, "absTol": 1e-6}
 ]
}
```

### 나사: 피치·줄 수·회전

```viz
{
 "schemaVersion": 1,
 "id": "screw-lead",
 "type": "mechanism-simulator",
 "model": "screw-lead-v1",
 "title": "피치와 줄 수가 이동 거리에 주는 영향",
 "objective": "피치는 그대로 두고 줄 수만 1에서 2로 바꾸면 같은 회전에 두 배 전진하고 나사산의 기울기가 커지는 것을 본다.",
 "parameters": [
  {"key": "pitchMm", "label": "피치 P", "unit": "mm", "min": 0.5, "max": 5, "step": 0.25, "default": 1.5},
  {"key": "starts", "label": "줄 수 n", "unit": "줄", "min": 1, "max": 4, "step": 1, "default": 2},
  {"key": "turns", "label": "회전 수", "unit": "회전", "min": -5, "max": 5, "step": 0.25, "default": 2}
 ],
 "outputs": ["leadMm", "travelMm", "angleDeg"],
 "plot": {"x": "turns", "y": "travelMm", "samples": 41},
 "assumptions": ["양수 회전 = 오른나사를 조이는 방향으로 전진한다고 둔 부호 약속"],
 "fallback": "기본값(피치 1.5 mm, 2줄, 2회전)에서 리드 3 mm, 이동 6 mm이다. 1줄이면 리드 1.5 mm, 이동 3 mm이다.",
 "checks": [
  {"inputs": {"pitchMm": 1.5, "starts": 2, "turns": 2}, "expected": {"leadMm": 3, "travelMm": 6, "angleDeg": 720}, "absTol": 1e-9},
  {"inputs": {"starts": 1}, "expected": {"leadMm": 1.5, "travelMm": 3}, "absTol": 1e-9},
  {"inputs": {"pitchMm": 1.25, "turns": -1}, "expected": {"leadMm": 2.5, "travelMm": -2.5}, "absTol": 1e-9}
 ]
}
```

### 회전체: 단면을 돌려 부피 만들기

```viz
{
 "schemaVersion": 1,
 "id": "revolve-tube",
 "type": "cad-operation-visualizer",
 "model": "revolve-profile-v1",
 "title": "직사각형 반단면의 회전(Revolve)",
 "objective": "안쪽 반지름을 키우면 단면 넓이는 줄지만 도심 반지름은 커진다는 것, 파푸스 계산과 직접 계산이 항상 같다는 것을 확인한다. 회전 각도를 줄이면 부피가 각도에 비례한다.",
 "parameters": [
  {"key": "outerMm", "label": "바깥 반지름 R", "unit": "mm", "min": 1, "max": 20, "step": 1, "default": 10},
  {"key": "innerMm", "label": "안쪽 반지름 r", "unit": "mm", "min": 0, "max": 15, "step": 1, "default": 0},
  {"key": "heightMm", "label": "높이 h", "unit": "mm", "min": 1, "max": 30, "step": 1, "default": 20},
  {"key": "sweepDeg", "label": "회전 각도 φ", "unit": "°", "min": 10, "max": 360, "step": 10, "default": 360}
 ],
 "outputs": ["areaMm2", "centroidMm", "volumePappusMm3", "volumeDirectMm3"],
 "plot": {"x": "sweepDeg", "y": "volumePappusMm3", "samples": 36},
 "assumptions": ["r ≥ R인 조합은 단면이 없으므로 계산하지 않고 안내만 표시한다"],
 "fallback": "기본값(R = 10 mm, r = 0, h = 20 mm, 360°)은 반지름 10 mm, 높이 20 mm 원기둥이며 부피는 2000π ≈ 6283.19 mm³이다. r = 5 mm이면 1500π ≈ 4712.39 mm³, 여기서 90°만 돌리면 그 1/4인 약 1178.10 mm³이다.",
 "checks": [
  {"inputs": {"outerMm": 10, "innerMm": 0, "heightMm": 20, "sweepDeg": 360}, "expected": {"areaMm2": 200, "centroidMm": 5, "volumePappusMm3": 6283.185307, "volumeDirectMm3": 6283.185307}, "absTol": 1e-5},
  {"inputs": {"innerMm": 5}, "expected": {"volumePappusMm3": 4712.388980, "volumeDirectMm3": 4712.388980}, "absTol": 1e-5},
  {"inputs": {"innerMm": 5, "sweepDeg": 90}, "expected": {"volumePappusMm3": 1178.097245}, "absTol": 1e-5}
 ]
}
```

안쪽 반지름을 바깥 반지름 이상으로 올리면 "계산할 수 없는 조합"이 표시된다. 모델이 단면이 없는 경우를 정상값처럼 내보내지 않기 때문이다.

## 6. 단계별 계산 예제

### 예제 1. Ø15 H7/g6
구멍 15.000~15.018, 축 14.983~14.994 mm.
최소 틈새 $= 15.000 - 14.994 = 0.006$ mm $= 6$ μm, 최대 틈새 $= 15.018 - 14.983 = 0.035$ mm $= 35$ μm. 둘 다 양수 → 헐거움.

### 예제 2. Ø15 H7/k6
축 15.001~15.012 mm. 최소 $= 15.000 - 15.012 = -12$ μm, 최대 $= 15.018 - 15.001 = +17$ μm → 중간.

### 예제 3. 나사
M10 보통 나사의 피치는 1.5 mm다. 1줄이면 리드 1.5 mm, 4회전에 6 mm 전진. 같은 피치의 2줄 나사는 2회전에 6 mm.

### 예제 4. 중공 원통
$R = 10$, $r = 5$, $h = 20$ mm. $A = 5 \times 20 = 100$ mm², $\bar{r} = 7.5$ mm, $V = 100 \times 7.5 \times 2\pi = 1500\pi \approx 4712.39$ mm³. 직접 계산 $\pi(100 - 25) \times 20 = 1500\pi$로 같다.

## 7. 가정·한계·흔한 오해

- **오해: 틈새가 양수면 무조건 잘 돈다.** 진원도·원통도·표면 거칠기·온도 팽창·편심이 실제 틈을 바꾼다. 이 계산은 완벽한 원통의 치수 관계만 본다.
- **오해: 억지 끼워맞춤은 겹친 만큼 들어간다.** 실제로는 축이 눌리고 구멍이 늘어나며(ME-SOLID-001) 접촉 압력이 생긴다. 조립력·유지력 계산은 별도 모델이 필요하다.
- **밀폐 판정이 아니다:** 틈새가 작아도 누설은 생길 수 있고 틈새의 세제곱으로 늘어난다(ME-FLUID-001). 밀폐 성능은 시험으로 확인한다.
- **나사:** 백래시(되돌릴 때 생기는 유격), 탄성 변형, 마찰에 의한 자립(저절로 풀리지 않는 성질)은 이 모델 밖이다.
- **회전체:** 교육용 부피 계산이다. CAD의 회전 기능은 정밀한 경계 표현(B-rep)을 만들며, 이 그림은 그 형상 생성 기능을 흉내 낸 것이 아니다.
- **ISO 표 값:** 이 글의 IT·치수차 값은 Ø10~18 구간 기준이다. 다른 지름 구간은 값이 다르므로 표준 표를 확인한다(표준 원문 대조는 일요일 검수 항목).

## 8. 기술 비교 및 선택 기준

| 질문 | 쓰는 방법 |
|---|---|
| 회전해야 함(축·베어링 하우징 위치 결정) | 헐거움(예: H7/g6, H7/h6) |
| 위치는 정확히, 분해는 가능 | 중간(예: H7/k6) |
| 키 없이 토크 전달, 영구 고정 | 억지(예: H7/p6 이상), 압입력·접촉 압력 계산 필요 |
| 빠른 개폐 | 여러 줄 나사(리드 큼) |
| 정밀 이송·풀림 방지 | 가는 피치 1줄 나사 |

## 9. 실무 사례

- 베어링 끼워맞춤은 회전하는 쪽 링을 억지로, 정지한 쪽을 헐겁게 하는 것이 일반 원칙이다(Shigley).
- CAD 소프트웨어는 회전 형상의 부피·질량을 자동 계산한다. 파푸스 정리로 손계산해 두면 모델링 실수(단위, 축 위치)를 빠르게 잡아낼 수 있다.

## 10. 기존 프로젝트와의 연결

확인된 사실: Preflight는 샘플조달·시사출·CT 테스트 현황을 모으는 사내 시스템이다(`content/profile.json`). 치수·공차 데이터를 다룬다는 기록은 없다.

적용 아이디어(사실 아님): 샘플 검사 결과가 "규격 안/밖"으로 기록될 때, 그 규격이 공차역이다. 통계적 공정관리(STAT-SPC-001)의 관리 한계(공정이 평소에 내는 변동)와 규격 한계(공차, 고객이 허용하는 범위)는 다른 개념이라는 점을 이 글의 공차역 그림과 함께 이해할 수 있다.

## 11. 이해 확인 및 면접 질문

<details class="qa" data-type="concept"><summary>Q1. 구멍 20.000~20.021 mm, 축 19.980~19.993 mm이다. 최소·최대 틈새와 판정은?</summary>

**정답.** 최소 $20.000 - 19.993 = 7$ μm, 최대 $20.021 - 19.980 = 41$ μm. 헐거움 끼워맞춤.

**해설.** 최소 틈새는 "가장 큰 축 vs 가장 작은 구멍", 최대 틈새는 그 반대 조합이다.

</details>

<details class="qa" data-type="concept"><summary>Q2. 피치 2 mm, 3줄 나사를 반 바퀴 돌리면 얼마나 이동하는가?</summary>

**정답.** 리드 $3 \times 2 = 6$ mm, 반 바퀴면 3 mm.

**해설.** 피치가 아니라 리드에 회전 수를 곱한다.

</details>

<details class="qa" data-type="judgment"><summary>Q3. 계산상 최소 틈새가 2 μm인 헐거움 끼워맞춤 부품이 조립 현장에서 가끔 안 들어간다. 무엇을 의심하겠는가?</summary>

**정답.** 치수만 보면 항상 틈이 있어야 하므로 (1) 실제 치수가 공차 밖인지(측정·공정 변동), (2) 진원도·원통도·버(burr) 같은 형상 오차, (3) 온도 차에 의한 팽창, (4) 측정 기준 온도를 확인한다. 틈새 2 μm는 형상 오차 몇 μm에도 쉽게 사라지는 값이다.

**해설.** 공차 계산은 완벽한 원통을 가정한다. 여유가 작을수록 가정 밖 요인이 결과를 지배한다.

</details>

<details class="qa" data-type="applied"><summary>Q4. 바깥 반지름 30 mm, 안쪽 반지름 20 mm, 높이 10 mm인 링(360°)의 부피를 파푸스 정리로 구하라.</summary>

**정답.** $A = 10 \times 10 = 100$ mm², $\bar{r} = 25$ mm, $V = 100 \times 25 \times 2\pi = 5000\pi \approx 15707.96$ mm³.

**해설.** 직접 계산 $\pi(900 - 400) \times 10 = 5000\pi$로 같다.

</details>

## 12. 선행·후속

- 선행: 행렬과 선형변환(MATH-LA-002), 응력·변형률과 선형 탄성(ME-SOLID-001)
- 함께 보기: 점성 유동과 좁은 틈새의 유량(ME-FLUID-001), 통계적 공정관리(STAT-SPC-001)
- 더 나아가기: 기하 공차(GD&T), 공차 누적(최악 조건·통계적 방법), 압입 끼워맞춤의 접촉 압력, 나사의 효율과 자립 조건

## 13. 참고 자료

출처는 아래 패널에 있다. 5·6절의 수치는 엔진의 등록 모델(`diametral-fit-v1`, `screw-lead-v1`, `revolve-profile-v1`)로 빌드 때 다시 계산해 검산했다(viz 블록 checks). ISO 286의 Ø10~18 구간 값(IT6 11 μm, IT7 18 μm, g −6 μm, k +1 μm)은 교과서·표준 요약의 일반적인 값이며, ISO 원문 페이지는 이 작업 환경에서 접속이 차단되어 직접 대조하지 못했다(일요일 검수에서 확인 필요). M10 보통 나사 피치 1.5 mm는 ISO 미터 보통 나사의 일반 값이다.
