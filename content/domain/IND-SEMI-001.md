---json
{
  "id": "IND-SEMI-001",
  "concept": "semiconductor-manufacturing-flow",
  "track": "domain",
  "title": "반도체 제조: 웨이퍼 위 회로는 어떻게 출하할 칩이 될까?",
  "title_en": "Semiconductor Manufacturing: From Wafer to Tested Chip",
  "difficulty": "입문",
  "depth": [
    "L1",
    "L2"
  ],
  "reading_minutes": 8,
  "objectives": [
    "웨이퍼·다이·패키지를 구분할 수 있다.",
    "웨이퍼 검사와 최종 시험의 기록을 구분할 수 있다.",
    "단계별 수율의 분모를 설명할 수 있다."
  ],
  "prerequisites": [],
  "tags": [
    "서재:제조",
    "업종:반도체",
    "목차:생산 공정",
    "웨이퍼",
    "다이",
    "패키징",
    "수율"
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
      "title": "NIST. Strategic Opportunities for U.S. Semiconductor Manufacturing (NIST CHIPS 1000)",
      "url": "https://nvlpubs.nist.gov/nistpubs/CHIPS/NIST.CHIPS.1000.pdf",
      "source_type": "official"
    },
    {
      "title": "NIST. A Framework for Standard Modular Simulation: Application to Semiconductor Wafer Fabrication (NISTIR 7236)",
      "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir7236.pdf",
      "source_type": "official"
    }
  ]
}
---

## 0. 한눈에 보기 (입문)

### 한 줄 요약
웨이퍼 위에 만든 회로를 검사하고, 사용할 다이를 분리·조립한 뒤 패키지 상태에서 다시 시험한다.

### 쉬운 설명
큰 판 위에 같은 모양을 여러 번 인쇄한다고 생각해 보자. 반도체에서 그 판에 해당하는 것이 **웨이퍼**이고, 위에 형성한 개별 회로 단위가 **다이**다. 가공한 다이를 사용할 수 있도록 보호하고 외부 회로와 연결한 형태를 **패키지**라고 한다. 인쇄 비유는 회로가 판 위에서 반복된다는 점을 설명한다. 실제로는 여러 재료층을 만들고 패턴을 내는 작업을 반복한다.

### 쉬운 확인 질문

<details class="qa" data-type="easy"><summary>웨이퍼 한 장에서 보통 칩 하나만 나오는가?</summary>

**정답.** 웨이퍼 한 장에 여러 다이를 만든다.

**해설.** 웨이퍼 수와 다이 수는 집계 단위가 다르다.

</details>

<details class="qa" data-type="easy"><summary>웨이퍼 검사에 합격하면 최종 시험 기록도 생겼다고 볼 수 있는가?</summary>

**정답.** 최종 시험 기록을 따로 확인한다.

**해설.** 조립과 패키징 뒤에 확인하는 항목이 있을 수 있다.

</details>

## 1. 핵심 요약
웨이퍼 위에 회로를 형성한 뒤 다이를 전기적으로 검사하고, 사용할 후보를 골라 조립한다. 최종 시험에서는 조립된 제품에서 요구하는 기능을 확인한다. 공정 이력이나 수율을 해석하려면 각 단계의 기록이 같은 물량을 가리키는지 확인한다.

## 2. 배경과 맥락
웨이퍼 가공은 공정마다 재료를 더하거나 제거하거나 전기적 성질을 바꾸어 회로를 만드는 작업이다. 여기서는 NIST가 소개한 제조 흐름을 이해하기 쉽게 가공, 웨이퍼 검사, 분리와 조립, 최종 시험으로 단순화한다. 제품에 따라 다이를 자르기 전에 패키징부터 하거나 여러 다이를 한 패키지에 조립할 수도 있다.

## 3. 자세히 보기
| 단계 | 목적 | 기록 예 |
|---|---|---|
| 웨이퍼 가공 | 회로 구조 형성 | 웨이퍼 로트, 설비, 공정 조건·개정, 측정값 |
| 웨이퍼 검사 | 판 위의 다이별 전기적 응답 확인 | 웨이퍼 ID, 다이 좌표, 검사 기준·판정 |
| 분리·조립 | 다이와 연결부·보호 구조 구성 | 사용 다이, 투입·산출 로트, 조립 조건 |
| 최종 시험 | 제품 형태에서 기능·성능 확인 | 시험 조건, 합격·등급, 출하 판정 |

공정 책임자가 불합격을 조사할 때는 웨이퍼 ID와 다이 좌표를 이용해 어느 위치에 결과가 모였는지 살핀다. 서로 다른 장비가 좌표 원점과 방향을 다르게 기록하는 경우에는 좌표 변환 규칙부터 대조한다. 조립에 여러 다이가 들어가면 산출 패키지에 사용한 다이를 모두 연결할 수 있어야 한다.

**가상 수율 예제.** 500개를 웨이퍼 상태에서 검사해 450개가 통과하면 그 단계의 검사 수율은 $450/500=90\%$다. 선별 후 그중 400개를 최종 시험에 보내 380개가 합격하면 최종 시험 수율은 $380/400=95\%$다. 최초 검사한 500개 중 최종 합격이 확인된 비중은 $380/500=76\%$다. 단계별 수율을 곱한 값 85.5%와 다른 이유는 450개 전체가 최종 시험을 받은 것이 아니기 때문이다.

## 4. 확실한 것과 논쟁 중인 것
가공·시험·조립의 목적은 구분할 수 있다. 시험 기준, 순서, 재시험 정책이나 다이 한 개를 패키지 하나에 넣는지 등은 제품별로 다르다. 숫자는 실제 업계 수율을 뜻하지 않는다.

## 5. 흔한 오해
- **웨이퍼 수가 그대로 출하 수량이다.** 웨이퍼, 다이, 패키지는 서로 다른 단위다.
- **어느 단계에서나 수율을 똑같이 계산한다.** 분모와 선별·재시험 정책을 먼저 명시한다.

## 6. 다른 지식과의 연결
- **IND-MFG-001**의 단계별 실적 기록과 **IND-TRACE-001**의 로트 계보를 적용해 웨이퍼와 최종 패키지 기록을 연결해 볼 수 있다.

## 7. 이해 확인 질문

<details class="qa" data-type="concept"><summary>웨이퍼 검사에 다이 좌표가 필요한 이유는?</summary>

**정답.** 개별 위치에서 나온 판정을 연결하기 위해서다.

**해설.** 한 로트 안에서도 위치에 따라 결과가 다를 수 있다.

</details>

<details class="qa" data-type="applied"><summary>250개 중 225개가 합격했으면 검사 수율은?</summary>

**정답.** 90%다.

**해설.** 225를 250으로 나눈 뒤 백분율로 바꾼다.

</details>

<details class="qa" data-type="judgment"><summary>단계별 수율을 곱하기 전에 확인할 것은?</summary>

**정답.** 이전 단계 합격 집합과 다음 단계 검사 집합이 같은지 확인한다.

**해설.** 선별과 누락을 포함하면 두 분모를 곧바로 연결하기 어렵다.

</details>

## 8. 참고 자료
- [NIST. Strategic Opportunities for U.S. Semiconductor Manufacturing (NIST CHIPS 1000)](https://nvlpubs.nist.gov/nistpubs/CHIPS/NIST.CHIPS.1000.pdf). 웨이퍼 가공, 다이 단위 검사, 조립의 연결을 확인했다.
- [NIST. A Framework for Standard Modular Simulation: Application to Semiconductor Wafer Fabrication (NISTIR 7236)](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir7236.pdf). 가공, 프로브 검사, 조립, 최종 시험의 역할을 확인했다.
