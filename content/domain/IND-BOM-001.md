---json
{
  "id": "IND-BOM-001",
  "concept": "bom-routing",
  "track": "domain",
  "title": "BOM과 공정 라우팅: 어떤 부품을 어떤 순서로 만들까?",
  "title_en": "Bills of Materials and Routings",
  "difficulty": "입문",
  "depth": [
    "L1",
    "L2"
  ],
  "reading_minutes": 10,
  "objectives": [
    "BOM의 부품·수량과 라우팅의 공정·자원을 구분할 수 있다.",
    "다단계 BOM의 필요 수량을 손으로 계산할 수 있다.",
    "기준 버전과 실제 투입 로트를 함께 기록하는 이유를 설명할 수 있다."
  ],
  "prerequisites": [],
  "tags": [
    "서재:제조",
    "목차:생산 계획과 실행",
    "BOM",
    "라우팅",
    "공정",
    "기준정보",
    "설계 변경"
  ],
  "status": "published",
  "quality_pending": true,
  "version": 1,
  "created_at": "2026-12-11",
  "updated_at": "2026-12-11",
  "verified_at": "2026-12-11",
  "related_articles": [
    "DE-MODEL-001",
    "DE-DQ-001"
  ],
  "sources": [
    {
      "title": "NIST. A34: Prepare product design for production",
      "url": "https://pages.nist.gov/circular-economy-manufacturing-models/pce/pce/dgmA34COLON_Prepare_product_design_for_production1195.html",
      "source_type": "official"
    },
    {
      "title": "NIST. Requirements Analysis: Process Plan Specification — Workstation Level, NISTIR 6172",
      "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir6172.pdf",
      "source_type": "official"
    }
  ]
}
---

## 0. 한눈에 보기 (입문)

### 한 줄 요약
BOM은 ‘무엇을 몇 개 쓰는가’, 공정 라우팅은 ‘어디서 어떤 순서로 만드는가’를 정한다.

### 쉬운 설명
조립식 보관함에 몸체 1개, 덮개 1개, 체결부 2개가 필요하다면 이것이 한 세트의 **BOM**(Bill of Materials, 자재명세서)이다. 작업자가 몸체와 덮개를 사출하고, 체결부를 조립하고, 닫힘 상태를 검사한 뒤 포장한다면 작업의 흐름을 적은 것이 **공정 라우팅**(routing)이다. 부품은 그대로여도 다른 작업장으로 이동하거나 검사 순서를 바꾸면 라우팅이 달라질 수 있다.

### 쉬운 확인 질문

<details class="qa" data-type="easy"><summary>덮개 수량을 1개에서 2개로 바꾸면 먼저 어떤 기준을 고치는가?</summary>

**정답.** BOM이다.

**해설.** 완제품 하나를 구성하는 부품과 그 필요 수량이 바뀌었다.

</details>

<details class="qa" data-type="easy"><summary>검사 위치만 조립 다음에서 포장 다음으로 옮기면 무엇이 바뀌는가?</summary>

**정답.** 공정 라우팅이다.

**해설.** 부품 구성에 변화가 없다면 공정의 순서가 바뀐 것이다.

</details>

## 1. 핵심 요약
BOM은 상위 품목과 하위 자재, 필요 수량과 단위를 연결한다. 라우팅은 작업 순서와 필요한 자원, 준비 시간과 작업 시간을 정한다. 작업지시에는 적용한 기준 버전을 남기고, 실행 단계에서 실제 자재·설비·검사 내역을 별도로 기록해야 과거 작업을 재구성할 수 있다.

## 2. 배경과 맥락
설계에서 중요하게 보는 것은 제품이 어떤 부분으로 구성됐는지다. 생산에서는 어떤 자재를 조달하고 어느 공정에서 쓰는지도 필요하다. 그래서 조직에 따라 설계 BOM(EBOM)과 제조 BOM(MBOM)을 나누어 관리한다. 설계에서 하나의 묶음으로 보는 부분을 제조 작업지시에서는 별도 중간 조립품으로 표현하는 등 구조가 달라질 수 있어 두 목록을 연결할 기준이 필요하다.

## 3. 자세히 보기
### 3-1. 다단계 BOM 계산

가상 품목을 다음과 같이 정의한다. 손실과 대체품은 없다고 가정한다.

| 상위 품목 | 하위 품목 | 상위 1개당 필요 수량 |
|---|---|---:|
| 보관함 | 몸체 | 1개 |
| 보관함 | 덮개 조립품 | 1개 |
| 덮개 조립품 | 덮개 | 1개 |
| 덮개 조립품 | 체결부 | 2개 |
| 보관함 | 포장 상자 | 1개 |

보관함 120세트를 만들면 덮개 조립품 120개가 필요하고, 이를 만들 체결부는 $120\times1\times2=240$개다. 당장 쓸 수 있는 체결부 재고가 200개면 부족량은 40개다. 계산에 필요한 240개와 실제 불출량은 별도로 기록한다. 현장 불량으로 4개를 추가 불출했다면 244가 될 수 있지만, 그 사실만으로 기준 소요량을 244개로 바꾸지는 않는다.

### 3-2. 공정 순서와 작업 시간

| 공정 | 작업장 | 예시 기록 |
|---|---|---|
| 10. 사출 | 금형과 사출기 | 적용 금형, 원재료 로트, 실제 샷 수 |
| 20. 조립 | 조립 작업대 | 체결부 실제 로트, 조립 시작·완료 |
| 30. 검사 | 검사대 | 측정 결과, 합격·보류, 검사 기준 개정 |
| 40. 포장 | 포장 작업대 | 포장재 사용량, 수량, 라벨 번호 |

조립의 준비 시간이 한 번에 15분이고 순수 작업이 1개당 0.5분이라면 단일 작업대에서 120개에 필요한 표준 작업 시간은 $15+120\times0.5=75$분이다. 대기·이송이나 교대 시간을 포함하지 않았으므로 이 75분을 주문 완료 시간으로 그대로 사용하지 않는다. 설비를 두 대 쓴다고 전체 시간이 정확히 반으로 줄지 않는 것도 같은 이유다.

### 3-3. 변경 적용과 실제 이력

설계·공정 담당자가 개정을 승인하면 기준정보 담당자가 적용 공장과 시작일을 등록하고, 계획 담당자가 새 작업지시에서 적용 버전을 확인한다. 이미 진행 중인 작업지시의 기준을 바꾸는지는 별도 승인에 따라 결정한다. 오늘의 BOM과 어제 작업의 투입 이력이 다를 때, 오늘 버전으로 어제 생산을 재계산하면 잘못된 결론을 얻을 수 있다. 작업지시가 채택한 버전과 실제로 불출한 로트는 서로 보완하는 기록이다.

## 4. 확실한 것과 논쟁 중인 것
조립품은 부품 개수와 상하위 구성이 중심이고, 배합 공정은 중량 비율·수율과 부산물이 중요할 수 있다. 사출에서는 수지 사용량과 샷·캐비티 단위를 어떤 기준으로 환산할지 정한다. 대체품 승인과 유효일을 관리하는 방식도 공장 및 시스템마다 다르다.

## 5. 흔한 오해
- **BOM을 보면 생산 순서도 알 수 있다.** BOM의 트리와 실제 공정 경로는 목적이 다르다.
- **기준의 부품 코드만 있으면 실제 투입품을 추적할 수 있다.** 같은 코드도 여러 로트로 입고되므로 불출 시점과 로트 기록이 필요하다.

## 6. 다른 지식과의 연결
- **IND-MFG-001**은 BOM·라우팅이 어떻게 작업지시에 연결되는지 보여준다.
- **DE-MODEL-001**은 품목 간 관계와 버전 키를 표현하는 기초다.

## 7. 이해 확인 질문

<details class="qa" data-type="concept"><summary>같은 제품을 두 공장에서 같은 부품으로 만들지만 검사 순서가 다르다. 무엇을 구별해 관리할까?</summary>

**정답.** 공장별 라우팅 적용을 구별한다.

**해설.** 부품 구성이 같아도 공정 자원과 순서는 다를 수 있다.

</details>

<details class="qa" data-type="applied"><summary>제품당 브래킷이 3개이고 제품 80개를 만든다. 여유 없이 재고 200개가 모두 사용 가능할 때 부족량은?</summary>

**정답.** 40개다.

**해설.** 3 × 80 − 200 = 40이다.

</details>

<details class="qa" data-type="judgment"><summary>어제 생산품을 추적하는데 오늘 시점의 BOM과 작업자 기록이 다르다. 무엇을 먼저 확인할까?</summary>

**정답.** 어제 작업지시에 채택된 BOM 버전과 실제 불출 기록을 대조한다.

**해설.** 현재 기준과 과거의 실행 기록은 서로 다른 시점의 정보다.

</details>

## 8. 참고 자료
- [NIST. A34: Prepare product design for production](https://pages.nist.gov/circular-economy-manufacturing-models/pce/pce/dgmA34COLON_Prepare_product_design_for_production1195.html). 설계 부품 목록을 생산 공정과 순서로 구체화하는 모델을 확인했다.
- [NIST. Requirements Analysis: Process Plan Specification — Workstation Level, NISTIR 6172](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir6172.pdf). 라우팅 계획의 작업장·작업 순서·검사 정보와 실행 자료의 차이를 참고했다.
