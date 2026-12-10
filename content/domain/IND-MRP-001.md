---json
{
  "id": "IND-MRP-001",
  "concept": "material-requirements-planning",
  "track": "domain",
  "title": "자재소요계획(MRP): 부품을 몇 개, 언제 주문해야 할까?",
  "title_en": "Material Requirements Planning: Quantity and Timing",
  "difficulty": "입문",
  "depth": [
    "L1",
    "L2"
  ],
  "reading_minutes": 10,
  "objectives": [
    "완제품 계획을 부품 총소요량으로 펼칠 수 있다.",
    "재고와 예정 입고를 차감해 순소요량을 계산할 수 있다.",
    "필요일과 조달 소요 기간으로 발주 시점을 역산할 수 있다."
  ],
  "prerequisites": [],
  "tags": [
    "서재:제조",
    "목차:생산 계획과 실행",
    "MRP",
    "자재소요계획",
    "BOM",
    "순소요량",
    "리드타임"
  ],
  "status": "published",
  "quality_pending": true,
  "version": 1,
  "created_at": "2026-12-11",
  "updated_at": "2026-12-11",
  "verified_at": "2026-12-11",
  "related_articles": [
    "DE-MODEL-001",
    "OR-OPT-001"
  ],
  "sources": [
    {
      "title": "ASCM. CPIM Exam Content Manual — Planning Material Requirements",
      "url": "https://www.ascm.org/globalassets/00_apics-docs/cpim-ecm-v6-0-part-2-preview-final.pdf",
      "source_type": "official"
    },
    {
      "title": "ASCM. Supply Chain Dictionary — Material Requirements Planning",
      "url": "https://learn.ascm.org/sfc/servlet.shepherd/document/download/069R3000006PlDHIA0?operationContext=S1",
      "source_type": "official"
    }
  ]
}
---

## 0. 한눈에 보기 (입문)

### 한 줄 요약
MRP는 완제품 계획을 부품별 필요 수량으로 펼친 다음, 쓸 수 있는 재고를 반영하고 납품까지 걸리는 시간을 거꾸로 계산한다.

### 쉬운 설명
금요일에 키트 120개를 포장해야 하고 키트마다 체결부가 2개 들어간다고 하자. 모두 240개를 준비해야 한다. 창고와 예정 입고를 확인하면 새로 구해야 할 수량이 달라지고, 체결부 조달에 2일이 걸린다면 늦어도 수요일에는 발주해야 한다. **MRP**(Material Requirements Planning, 자재소요계획)는 이 세 질문을 품목과 날짜별로 계산한다.

### 쉬운 확인 질문

<details class="qa" data-type="easy"><summary>사용 가능한 부품 재고가 충분하면 반드시 새 발주를 해야 하나?</summary>

**정답.** 필요일까지 충분히 쓸 수 있다면 새 발주 필요량은 0이다.

**해설.** 필요한 총량과 지금 추가로 사야 하는 양을 구분한다.

</details>

<details class="qa" data-type="easy"><summary>월요일에 부품이 필요한데 조달에 2영업일이 걸리면 토요일에 발주해도 될까?</summary>

**정답.** 영업일 달력을 적용해야 한다.

**해설.** 주말을 쉬는 달력이라면 월요일 기준 2영업일 전은 목요일이다. 발주 마감 시각이 있으면 추가로 확인한다.

</details>

## 1. 핵심 요약
주생산계획(MPS)은 완제품이나 주요 품목을 언제 얼마나 만들지 정한 계획이다. MRP는 BOM 수량을 곱해 부품의 총소요량을 계산하고, 사용할 재고와 때맞춰 도착하는 예정 입고를 빼 순소요량을 구한다. 순소요를 채우는 입고일을 먼저 정한 뒤 리드타임만큼 앞에서 발주하거나 생산을 시작할 날짜를 제안한다.

## 2. 배경과 맥락
완제품 보관함은 고객 수요가 생기지만 체결부 수요는 보관함을 얼마나 만들 계획인지에 따라 달라진다. 이처럼 상위 품목의 계획을 따라가는 수요를 **종속수요**라고 한다. 자재 담당자는 판매 예측·확정 주문 등을 반영한 생산계획을 받고, 승인된 BOM과 재고 상태를 확인해 부족 수량을 검토한다. 계획이 바뀌면 이미 발주한 주문을 앞당길지 늦출지도 함께 확인해야 한다.

## 3. 자세히 보기
### 3-1. 한 품목을 날짜별로 계산하기

가상의 보관함 120세트는 금요일 오전 조립을 시작한다. 1세트당 체결부가 2개이고, 다른 수요와 손실은 없다. 지금 바로 쓸 수 있는 체결부가 150개 있고, 목요일까지 검사까지 완료될 예정인 기존 발주가 40개다.

| 계산 항목 | 수량·날짜 |
|---|---|
| 총소요량 | $120\times2=240$개 |
| 필요일 이전에 사용할 수 있는 공급 | 150 + 40 = 190개 |
| 순소요량 | $\max(0,240-190)=50$개 |
| 신규 예정 입고 | 금요일 조립 전 50개 |
| 신규 발주 시점 | 조달에 2영업일이 걸리면 수요일 |

이 예제는 정확히 부족한 만큼 주문할 수 있는 정책을 가정했다. 최소 발주량이 100개라면 순소요가 50개여도 이번 주문은 100개가 될 수 있다. 예정 입고 40개가 다음 주로 늦어지면 이번 조립에 쓸 수 없으므로 순소요량은 90개로 바뀐다. 이미 발주를 승인했다면 중복 발주에 앞서 기존 주문을 앞당길 수 있는지 확인한다.

### 3-2. 담당자와 데이터는 어디에서 만나는가

| 단계 | 담당 | 비교할 데이터 |
|---|---|---|
| 계획 확정 | 생산계획 | 제품 코드, 수량, 필요한 시점 |
| 전개 및 차감 | 자재계획 | BOM 적용 버전, 단위, 공장별 가용재고, 예약, 입고 예정 |
| 역산 및 예외 검토 | 계획·구매 | 리드타임, 영업일 달력, 최소 주문량, 지연 내역 |
| 주문 확정 | 구매·생산관리 | 승인된 발주 또는 제조지시, 예정일과 실제일 |

조립에서는 부품 개수와 상위 작업 시작일이 핵심이고, 사출 원재료는 부품 중량·손실 가정·자재 발주 단위가 필요하다. 배합 공정은 배치 크기나 수율 때문에 1kg이 부족해도 1kg만 추가 제조할 수 없을 수 있다. 엑셀에서 입고 예정일을 날짜 하나로 관리하더라도 공급사 도착과 사용 가능일의 차이를 남기는 것이 좋다.

## 4. 확실한 것과 논쟁 중인 것
자재가 충분하다는 계산은 설비, 금형, 작업자도 그때 비어 있음을 보장하지 않는다. 이 예제는 자재 계획을 단순화한 것이며 생산능력 검토와는 분리한다. 주문 지연이나 수율 변화가 큰 경우에는 가정과 예외를 재검토해야 한다.

## 5. 흔한 오해
- **예정 입고는 언제나 가용재고다.** 필요한 날 이후에 도착하면 해당 계획에서 쓸 수 없다.
- **순소요량과 발주량은 언제나 같다.** 발주 단위와 최소 수량이 실제 주문을 바꾼다.

## 6. 다른 지식과의 연결
- **IND-BOM-001**은 자재 총소요량을 만들어 내는 구성과 개정을, **IND-SCM-001**은 재고 상태와 조달 기간을 설명한다.
- **IND-CAP-001**은 자재가 확보된 계획이 실제 작업 능력에도 맞는지 보는 다음 단계다.

## 7. 이해 확인 질문

<details class="qa" data-type="concept"><summary>완제품 120개에 체결부가 2개씩 있다. 체결부 총소요량이 바로 발주량인가?</summary>

**정답.** 아니다. 총소요량은 240개이고, 사용 가능 공급을 차감해 발주 필요량을 판단한다.

**해설.** 먼저 총량을 펼친 뒤 실제 부족분을 계산한다.

</details>

<details class="qa" data-type="applied"><summary>총소요 240개, 가용 150개, 필요한 날 이전에 입고될 물량 10개라면 순소요는?</summary>

**정답.** 80개다.

**해설.** 240 − 150 − 10 = 80이다.

</details>

<details class="qa" data-type="judgment"><summary>리드타임이 2일에서 3일로 늘었지만 조립일이 그대로다. 어떤 날짜가 먼저 바뀌는가?</summary>

**정답.** 필요한 자재 발주 시점이 하루 앞당겨진다.

**해설.** 같은 입고 마감일에서 더 긴 기간을 역산한다.

</details>

## 8. 참고 자료
- [ASCM. CPIM Exam Content Manual — Planning Material Requirements](https://www.ascm.org/globalassets/00_apics-docs/cpim-ecm-v6-0-part-2-preview-final.pdf). 주생산계획에서 파생되는 자재 수요와 생산능력 관리의 범위를 확인했다.
- [ASCM. Supply Chain Dictionary — Material Requirements Planning](https://learn.ascm.org/sfc/servlet.shepherd/document/download/069R3000006PlDHIA0?operationContext=S1). BOM·재고·주생산계획을 사용해 시점별 소요와 보충 주문을 계산하는 정의를 확인했다.
