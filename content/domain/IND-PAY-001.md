---json
{
  "id": "IND-PAY-001",
  "concept": "card-payment-lifecycle",
  "track": "domain",
  "title": "카드 지급결제: 결제 승인과 가맹점 입금은 왜 다를까?",
  "title_en": "Card Payments: Authorization, Clearing, and Settlement",
  "difficulty": "입문",
  "depth": [
    "L1",
    "L2"
  ],
  "reading_minutes": 8,
  "objectives": [
    "승인, 청산, 기관 간 결제, 가맹점 입금을 구분할 수 있다.",
    "발급기관·매입기관의 역할을 간단히 설명할 수 있다.",
    "가맹점 지급 명세를 대조할 때 봐야 할 항목을 설명할 수 있다."
  ],
  "prerequisites": [],
  "tags": [
    "서재:금융",
    "목차:지급결제",
    "카드 결제",
    "승인",
    "청산",
    "가맹점 정산"
  ],
  "status": "published",
  "version": 1,
  "created_at": "2026-12-11",
  "updated_at": "2026-12-11",
  "verified_at": "2026-12-11",
  "related_articles": [],
  "sources": [
    {
      "title": "Federal Reserve Board. Offline Payments: Implications for Reliability and Resiliency in Digital Payment Systems — Accessible Data (2024-08-16)",
      "url": "https://www.federalreserve.gov/econres/notes/feds-notes/offline-payments-implications-for-reliability-and-resiliency-in-digital-payment-systems-accessible-20240816.htm",
      "source_type": "official"
    },
    {
      "title": "Federal Reserve Bank of Kansas City. Debit Card Interchange Fees Charged to Small Merchants After Regulation II",
      "url": "https://www.kansascityfed.org/research/economic-review/debit-card-interchange-fees-charged-to-small-merchants-after-regulation-ii/",
      "source_type": "official"
    },
    {
      "title": "CPSS–IOSCO. Principles for Financial Market Infrastructures (2012), Annex H",
      "url": "https://www.bis.org/publications/cpmi-paper/d101a.pdf",
      "source_type": "standard"
    }
  ]
}
---

## 0. 한눈에 보기 (입문)

### 한 줄 요약
카드 승인 응답, 기관 간 거래 정보 대조와 자금 결제, 가맹점 계좌 입금은 각각 확인하는 기록이 다르다.

### 쉬운 설명
가게에서 주문 확인을 받고 물건을 가져온 뒤 판매자는 그날 거래 내역과 실제로 들어온 돈을 별도로 확인할 수 있다. 카드에서 **승인**은 거래를 진행할 수 있는지의 응답이다. 거래를 대조해 누가 누구에게 무엇을 지급할지를 정리하는 단계가 **청산**(clearing), 그 의무를 자금 이전 등으로 이행하는 것이 **결제**(settlement)다.

### 쉬운 확인 질문

<details class="qa" data-type="easy"><summary>단말기에 승인이 떴으면 가맹점 계좌 입금도 끝난 것인가?</summary>

**정답.** 가맹점 입금 기록을 별도로 확인한다.

**해설.** 승인 응답만으로 계좌에 실제 돈이 들어왔는지 알 수 없다.

</details>

<details class="qa" data-type="easy"><summary>가맹점 입금이 완료됐는지 확인할 자료는?</summary>

**정답.** 가맹점 지급 명세와 계좌 입금 기록이다.

**해설.** 카드 승인 정보와 가맹점의 입금 정보는 확인하는 목적이 다르다.

</details>

## 1. 핵심 요약
미국 연방준비제도 자료가 설명하는 대면 카드 지급에서 승인 요청은 처리기관을 거쳐 전달되고 승인 또는 거절 응답이 돌아온다. 미국 이중 메시지 직불카드의 예에서는 승인과 청산 메시지가 분리된다. 참가 기관 간 결제와 가맹점 입금은 각각의 내역을 나누어 읽는다.

## 2. 배경과 맥락
이 글은 **미국 대면 카드 사례**와 **BIS에 공개된 국제 지급결제 용어**를 설명한다. 출처의 확인 기준일은 **2026년 12월 11일**이다. 국내외 사업자별 계약, 지급 기한, 실제 수수료를 설명하는 글은 아니다. 단일 메시지 방식도 있으므로 거래마다 승인과 청산 단계가 같은 화면으로 보인다고 가정하지 않는다.

## 3. 자세히 보기
| 단계 | 전형적인 업무 | 기록 예 |
|---|---|---|
| 승인 | 카드 이용자의 거래에 승인·거절 응답 | 승인 코드, 응답 시각, 요청액 |
| 거래 제출 및 청산 | 거래 정보를 보내고 대조해 결제 의무 정리 | 거래 참조값, 확정액, 제출·청산 상태 |
| 기관 간 결제 | 참여 기관 사이 의무 이행 | 결제일, 기관별 결제 완료 내역 |
| 가맹점 지급 | 계약에 따라 매출 대금을 입금 | 지급 명세, 조정액, 계좌 입금액 |

**발급기관**은 카드 이용자에게 카드를 발급하는 쪽이고, **매입기관**은 가맹점 쪽 카드 거래를 처리·연결하는 역할을 맡는다. 가맹점 계좌의 입금 한 건은 카드 승인 한 건과 항상 일치하지 않는다. 여러 거래를 합쳐 지급했다면 명세에서 거래 참조값과 어느 지급 묶음에 들어가는지 먼저 확인한다.

**가상 명세.** 지급 묶음에 확정 거래 30,000원과 20,000원이 있고, 명세의 유일한 공제액을 1,000원으로 가정하면 지급액은 $30{,}000+20{,}000-1{,}000=49{,}000$원이다. 여기서 공제액은 예제용으로 정한 값이다. 실제 수수료율, 공제 항목, 지급 일정은 가맹점 계약과 관할 기관의 최신 자료를 확인한다.

## 4. 확실한 것과 논쟁 중인 것
승인·청산·결제의 역할 구분은 확인된 정의와 미국 사례를 바탕으로 설명한다. 거래 유형, 네트워크, 가맹점 계약이 다르면 메시지와 지급 일정도 달라질 수 있다. 특정 가맹점의 지연 원인을 승인 내역 하나로 단정하기 어렵다.

## 5. 흔한 오해
- **승인일과 입금일은 항상 같다.** 각 보고서의 날짜가 어떤 사건을 가리키는지 확인한다.
- **승인액과 입금액이 다르면 곧바로 오류다.** 묶음 지급·공제·취소 등 지급 명세에 적힌 항목을 먼저 대조한다.

## 6. 다른 지식과의 연결
- **ECON-ACC-001**은 거래를 장부에 기록하는 시각과 실제 현금 유입 시각이 다른 이유를 설명한다.
- **IND-ERP-001**은 주문, 청구, 수금의 기록을 따로 연결하는 사례다.

## 7. 이해 확인 질문

<details class="qa" data-type="concept"><summary>참가 기관 간 결제 여부와 가맹점 입금 여부는 같은 자료로 증명하는가?</summary>

**정답.** 가맹점 입금은 계좌와 지급 명세를 별도로 확인한다.

**해설.** 각 기록이 보여 주는 당사자와 사건이 다르다.

</details>

<details class="qa" data-type="applied"><summary>가상 지급 묶음의 확정액 80,000원에서 명세의 조정 차감액 3,000원을 빼면?</summary>

**정답.** 77,000원이다.

**해설.** 다른 거래와 조정이 없다고 가정한 단순 계산이다.

</details>

<details class="qa" data-type="judgment"><summary>미국 직불카드 예로 국내 가맹점의 입금 기한을 확정할 수 있는가?</summary>

**정답.** 국내 적용 기준과 해당 계약의 공식 근거를 따로 확인해야 한다.

**해설.** 미국 사례는 국내 관할이나 개별 지급 조건을 증명하지 않는다.

</details>

## 8. 참고 자료
- [Federal Reserve Board. Offline Payments: Implications for Reliability and Resiliency in Digital Payment Systems — Accessible Data (2024-08-16)](https://www.federalreserve.gov/econres/notes/feds-notes/offline-payments-implications-for-reliability-and-resiliency-in-digital-payment-systems-accessible-20240816.htm). 미국 대면 카드 지급 사례에서 승인 요청과 응답을 확인했다.
- [Federal Reserve Bank of Kansas City. Debit Card Interchange Fees Charged to Small Merchants After Regulation II](https://www.kansascityfed.org/research/economic-review/debit-card-interchange-fees-charged-to-small-merchants-after-regulation-ii/). 미국 직불카드 사례에서 승인과 청산 메시지, 매입기관 역할을 확인했다.
- [CPSS–IOSCO. Principles for Financial Market Infrastructures (2012), Annex H](https://www.bis.org/publications/cpmi-paper/d101a.pdf). 청산과 결제의 용어 정의를 확인했다.
