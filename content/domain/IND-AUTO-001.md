---json
{
  "id": "IND-AUTO-001",
  "concept": "automotive-vehicle-production",
  "track": "domain",
  "title": "자동차 제조: 차체와 부품은 어느 단계에서 한 대가 될까?",
  "title_en": "Automotive Manufacturing: From Body Panels to Final Assembly",
  "difficulty": "입문",
  "depth": [
    "L1",
    "L2"
  ],
  "reading_minutes": 8,
  "objectives": [
    "차체, 도장, 의장 조립의 역할을 구분할 수 있다.",
    "차량 사양과 실제 장착 이력을 구분할 수 있다.",
    "공정 실적과 출하 승인 대수를 대조할 수 있다."
  ],
  "prerequisites": [],
  "tags": [
    "서재:제조",
    "업종:자동차",
    "목차:생산 공정",
    "차체",
    "도장",
    "의장 조립",
    "최종 검사"
  ],
  "status": "published",
  "quality_pending": true,
  "version": 1,
  "created_at": "2026-12-11",
  "updated_at": "2026-12-11",
  "verified_at": "2026-12-11",
  "related_articles": [],
  "sources": [
    {
      "title": "Thomas, D. S., and Kandaswamy, A. M. Tracking Industry Operations Activity: A Case Study of US Automotive Manufacturing (NIST SP 1601, 2015)",
      "url": "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.1601.pdf",
      "source_type": "official"
    },
    {
      "title": "NIST. Advanced Technology Program Motor Vehicle Manufacturing Technology Public Workshop (NISTIR 6079)",
      "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir6079.pdf",
      "source_type": "official"
    }
  ]
}
---

## 0. 한눈에 보기 (입문)

### 한 줄 요약
차체를 가공하고 도장한 뒤, 차량의 사양에 맞는 부품을 의장 조립에서 결합한다. 출하 가능 여부는 최종 검사·승인 기록에서 판단한다.

### 쉬운 설명
조립식 책장의 뼈대를 맞추고 마감한 다음 주문받은 손잡이를 달듯, 차량도 차체를 만드는 단계와 사양에 맞춰 부품을 설치하는 단계를 나눠 볼 수 있다. 차체가 도장 공정을 지났더라도 좌석과 전장품을 장착하고 시험하는 작업이 남는다.

### 쉬운 확인 질문

<details class="qa" data-type="easy"><summary>도장이 끝나면 차량 출하가 가능한가?</summary>

**정답.** 조립과 최종 검사 상태를 추가로 확인한다.

**해설.** 도장은 차체 작업이고 출하 승인은 차량 단위 상태다.

</details>

<details class="qa" data-type="easy"><summary>같은 차종이면 항상 같은 좌석을 장착하는가?</summary>

**정답.** 차량별 사양을 확인한다.

**해설.** 옵션에 따라 부품의 형식과 장착 확인 항목이 달라질 수 있다.

</details>

## 1. 핵심 요약
프레스, 차체, 도장, 의장 조립, 최종 검사는 전형적인 승용차 생산을 이해하는 데 도움이 되는 구분이다. 의장 조립에서는 차량별 사양에 맞춰 여러 곳에서 공급된 부품을 결합한다. 실제 장착 부품과 검사 결과를 차량 식별자와 연결하면 출하 상태와 사후 이력을 확인할 수 있다.

## 2. 배경과 맥락
이 글은 NIST 자료의 전형적 차량 조립 설명을 바탕으로 작업이 어디서 연결되는지 다룬다. 부품을 만드는 공장과 완성차를 조립하는 공장은 나뉠 수 있다. 차체 재료·결합 방식과 단계의 위치는 제품과 공장에 따라 달라질 수 있다.

## 3. 자세히 보기
| 단계 | 무엇을 하는가 | 기록 예 |
|---|---|---|
| 프레스·차체 | 패널을 성형하고 구조를 결합 | 부품 코드, 금형, 소재 로트, 차체 식별자 |
| 도장 | 표면을 처리하고 색상과 보호막을 적용 | 적용 색상, 작업 조건, 외관 판정 |
| 의장 조립 | 차량별 사양에 맞게 시트·전장·휠 등을 설치 | 차량 사양, 장착 부품 코드·로트, 작업 완료 |
| 최종 확인 | 해당 차량에 요구되는 검사와 승인 상태 확인 | 검사 항목·판정, 재검사, 출하 승인 |

생산 순서를 바꾸면 계획 담당은 옵션별 부품 공급 순서도 함께 확인한다. 예를 들어 조립이 같은 차량 모델 두 대를 연속 처리하더라도 시트 색상과 구성은 다를 수 있다. 차량별 부품 지시와 실제 장착 기록을 나눠 두면 나중에 잘못 공급된 것인지, 장착하면서 바뀐 것인지 대조할 수 있다.

**가상 실적 예제.** 도장을 끝낸 차체 100대 중 92대가 의장 조립을 마쳤고, 그중 88대가 최종 승인, 4대는 보류 상태라고 하자. 같은 차량 집합이고 중복을 제외했다면 $88+4+8=100$이다. 별도 물류 제한이 없다는 조건에서 검사 기준 출하 가능 수량은 88대다. 보류 차량을 다시 시험하면 시험 이벤트가 늘지만 생산한 차량 대수는 늘지 않는다.

## 4. 확실한 것과 논쟁 중인 것
단계가 각각 어떤 기록을 만드는지는 구분할 수 있다. 어느 위치에서 공정 완료와 검사 승인을 기록하는지는 공장·차종 기준으로 확인해야 한다. 예제 수량은 일반적인 업계 실적이 아니다.

## 5. 흔한 오해
- **공정 완료 수량은 곧 출하 수량이다.** 대기·보류·승인 상태를 함께 확인한다.
- **계획 BOM에 있으면 실제 장착도 확인된다.** 적용 작업지시와 실제 스캔 기록을 대조한다.

## 6. 다른 지식과의 연결
- **IND-BOM-001**의 부품 구성과 라우팅, **IND-TRACE-001**의 로트 이력을 차량별 작업에 적용할 수 있다.

## 7. 이해 확인 질문

<details class="qa" data-type="concept"><summary>옵션 부품의 장착 여부는 어떤 기록으로 확인하는가?</summary>

**정답.** 차량별 실제 장착 기록과 적용 사양을 비교한다.

**해설.** 작업지시에는 예정 부품이, 실적에는 실제 작업이 담긴다.

</details>

<details class="qa" data-type="applied"><summary>조립 60대 가운데 최종 승인 57대, 보류 3대라면 검사 기준 출하 가능 대수는?</summary>

**정답.** 57대다.

**해설.** 보류 3대는 판정 상태가 바뀌기 전까지 제외한다.

</details>

<details class="qa" data-type="judgment"><summary>재시험 때 생산량도 늘었다면 무엇을 확인해야 할까?</summary>

**정답.** 이벤트 수와 고유 차량 수를 섞었는지 확인한다.

**해설.** 한 차량이 여러 차례 검사될 수 있다.

</details>

## 8. 참고 자료
- [Thomas, D. S., and Kandaswamy, A. M. Tracking Industry Operations Activity: A Case Study of US Automotive Manufacturing (NIST SP 1601, 2015)](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.1601.pdf). 보고서 본문의 프레스, 차체, 도장과 최종 조립 흐름을 확인했다.
- [NIST. Advanced Technology Program Motor Vehicle Manufacturing Technology Public Workshop (NISTIR 6079)](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir6079.pdf). 도장 뒤 차량 조립 단계의 범위를 확인했다.
