---json
{
  "id": "TREND-RT-001",
  "concept": "deployment-environments",
  "scope": "nodejs-26-lts",
  "track": "trends",
  "title": "Node.js 26 LTS: 무엇이 바뀌었나",
  "title_en": "Node.js 26 LTS: What Changed",
  "difficulty": "입문",
  "depth": ["L1", "L2"],
  "reading_minutes": 12,
  "objectives": [
    "Node.js 26이 LTS('Lithium')가 된 날짜와 지원 종료 시점, 그리고 Node.js 27부터 바뀌는 릴리스 주기를 설명할 수 있다.",
    "Node.js 26의 주요 변화(Temporal 기본 활성화, V8 14.6, Undici 8, 제거·폐기 항목)를 운영·개발 관점으로 나눠 말할 수 있다.",
    "런타임 버전을 언제 올릴지 지원 일정·호환성·시험 관점에서 판단하고, Preflight에 적용할 점검 항목을 정리할 수 있다."
  ],
  "prerequisites": ["배포와 환경 분리(OPS-DEPLOY-001)", "소프트웨어 테스트와 유지보수(SE-TEST-001)"],
  "roles": ["FDE", "AI Native Developer", "Data Engineer"],
  "tags": ["기술 동향", "Node.js", "JavaScript", "런타임", "릴리스", "LTS"],
  "related_articles": ["OPS-DEPLOY-001", "SE-TEST-001", "SE-SEC-001", "SE-API-001", "SE-GIT-001"],
  "as_of": "2026-12-05",
  "valid_until": "2027-03-05",
  "status": "published",
  "version": 2,
  "created_at": "2026-12-05",
  "updated_at": "2026-12-06",
  "verified_at": "2026-12-05",
  "sources": [
    { "title": "Node.js. Node.js 26.13.0 (LTS) 릴리스 공지 (2026-10-28, 'Lithium' LTS 전환)", "url": "https://nodejs.org/en/blog/release/v26.13.0", "source_type": "official-doc" },
    { "title": "Node.js. Node.js 26.0.0 (Current) 릴리스 공지 (2026-05-05)", "url": "https://nodejs.org/en/blog/release/v26.0.0", "source_type": "official-doc" },
    { "title": "Node.js. Node.js Releases (이전 릴리스·지원 상태·릴리스 주기)", "url": "https://nodejs.org/en/about/previous-releases", "source_type": "official-doc" },
    { "title": "Node.js Release Working Group. schedule.json (버전별 LTS·유지보수·종료일)", "url": "https://raw.githubusercontent.com/nodejs/Release/main/schedule.json", "source_type": "official-doc" },
    { "title": "Node.js. 배포 버전 목록 index.json (버전·출시일·LTS 코드명)", "url": "https://nodejs.org/dist/index.json", "source_type": "official-doc" }
  ]
}
---

## 0. 한눈에 보기 (입문)

### 한 줄 요약
2026년 10월 28일 **Node.js 26이 장기 지원(LTS, 코드명 Lithium) 버전**이 되었다. 2029년 4월 말까지 고쳐 주는 버전이고, 날짜·시간을 제대로 다루는 새 도구 **Temporal**이 기본으로 켜졌다. 그리고 **Node.js 27부터는 1년에 한 번만 큰 버전이 나오고 모두 LTS가 된다.**

### 쉬운 설명
Node.js는 JavaScript를 브라우저 밖(서버)에서 돌리는 프로그램이다. Preflight의 Next.js와 Express(웹 화면과 서버를 만드는 도구)가 이 위에서 돈다. 이렇게 프로그램을 받쳐 돌려 주는 바탕을 **런타임(runtime)** 이라고 한다.

자동차에 비유하면 Node.js 버전은 **차종의 연식**이다.

- **LTS(Long-Term Support, 장기 지원):** 제조사가 "이 연식은 몇 년 동안 부품과 리콜 수리를 해 준다"고 약속한 모델이다. 회사 업무용 차는 이런 모델을 고른다. Node.js 공식 문서도 운영(실제 서비스)에는 LTS만 쓰라고 안내한다.
- **Current(최신):** 갓 나온 모델이다. 새 기능은 빠르지만 6개월 동안은 시험 기간에 가깝다. Node.js 26은 2026년 5월에 Current로 나왔고, 6개월 뒤인 10월에 LTS가 되었다.
- **지원 종료(EOL, End of Life):** 더 이상 수리를 안 해 주는 시점이다. 이후에 보안 구멍이 발견되어도 고쳐지지 않는다. Node.js 20은 2026년 4월 30일에 끝났다.

이번에 바뀐 것은 크게 세 가지다.

1. **날짜 계산 도구(Temporal):** JavaScript의 오래된 날짜 도구(`Date`)는 "2027년 1월 31일에 한 달을 더하면?" 같은 계산에서 3월 3일처럼 엉뚱한 날이 나오는 등 다루기 까다로웠다. Temporal은 이를 대신하려고 만든 새 날짜·시간 도구이며, Node.js 26에서는 따로 켜지 않아도 쓸 수 있다.
2. **엔진 교체:** JavaScript를 실제로 실행하는 엔진(V8)과 인터넷 요청을 보내는 부품(Undici)이 새 버전으로 바뀌었다.
3. **오래된 기능 정리:** 오래전에 "곧 없앤다"고 예고한 기능 몇 개가 실제로 없어졌다. 낡은 코드가 이것을 쓰고 있으면 새 버전에서 멈출 수 있다.

### 내 프로젝트에서는
- **Preflight:** 스택에 Next.js·React·TypeScript·Express·Vitest가 있으므로 Node.js 위에서 개발·시험·운영된다. 클라우드 없이 사내 서버에서 운영하고, 개발/운영 서버를 나눴으며 개발을 거치지 않은 변경은 배포 스크립트가 거부한다(11.10). 그래서 Node.js를 26으로 올린다면 **개발 서버에서 먼저 올리고 업무 규칙 시험 704개와 DB 점검 64개를 돌린 뒤 운영에 올리는** 순서가 이미 갖춘 원칙과 맞는다. 다만 Preflight가 지금 어떤 Node.js 버전을 쓰는지는 **기록 없음**이라, 지원 종료가 가까운지는 점검 사항이다(5절).
- **Preflight의 날짜:** 완료일을 사람·파일·시스템 세 곳에서 받아 우선순위로 고르고, 실적을 기간별로 센다. 날짜 계산이 많은 코드라 Temporal이 관련 있지만, 지금 날짜를 어떻게 계산하는지는 기록이 없어 적용 여부는 점검 질문으로 남긴다.
- **DeepVi, STT 평가:** DeepVi는 Python 기반이고 STT 평가에도 Node.js를 쓴 기록이 없어, 이번 변화와 직접 관련된 기록은 없다.

### 먼저 알면 좋은 것
- 배포와 환경 분리(OPS-DEPLOY-001): 개발/운영 분리, 롤백
- 소프트웨어 테스트와 유지보수(SE-TEST-001): 회귀 시험, 시험이 막아 주는 사고

### 쉬운 확인 질문

<details class="qa" data-type="easy"><summary>Q1. 회사 업무 시스템을 운영할 때 Node.js 공식 문서가 권하는 버전 종류는?</summary>

**정답.** LTS 버전(Active LTS 또는 Maintenance LTS).

**해설.** 공식 "Node.js Releases" 페이지는 운영 애플리케이션에는 Active LTS나 Maintenance LTS 릴리스만 쓰라고 적고 있다. Current는 새 기능을 먼저 시험해 보는 단계다.

</details>

<details class="qa" data-type="easy"><summary>Q2. Node.js 26 LTS는 언제까지 수리(업데이트)를 받는가?</summary>

**정답.** 2029년 4월 말까지.

**해설.** 26.13.0 공지에 "2029년 4월 말까지 업데이트를 받는다"고 적혀 있다. LTS가 된 2026년 10월부터 세면 약 30개월이다.

</details>

## 1. 핵심 요약

- **LTS 전환:** 2026-10-28 Node.js 26.13.0으로 26.x가 LTS 'Lithium'이 되었다. 이 릴리스는 LTS 표시 같은 메타데이터만 바꿨고 26.12.1과 기능 차이는 없다. 지원은 2029년 4월 말까지. 이 브리프 기준일의 최신 26.x는 26.14.0(2026-11-30)이다.
- **Node.js 26.0.0(2026-05-05) 주요 변화:** Temporal API 기본 활성화, V8 14.6.202.33(Chromium 146 계열) — `Map.prototype.getOrInsert()`·`getOrInsertComputed()`, `Iterator.concat()` 포함 —, HTTP 클라이언트 Undici 8.0.2.
- **제거·폐기:** `http.Server.prototype.writeHeader()` 완전 제거(`writeHead()` 사용), 옛 `_stream_*` 모듈 제거, `module.register()` 실행 시 폐기 경고, `--experimental-transform-types` 플래그 제거 등.
- **릴리스 주기 변경:** 26까지는 짝수 버전만 LTS가 되고 홀수 버전은 6개월 뒤 지원이 끝났다. **Node.js 27부터는 1년에 한 번 큰 버전이 나오고 모든 버전이 6개월 Current 뒤 LTS가 된다**(그 앞에 6개월의 Alpha 단계가 붙음). 27은 2026-10-29부터 Alpha로 배포 중이다.
- **다른 버전 상태(공식 일정표):** Node.js 24는 2026-10-20부터 유지보수(Maintenance) 단계, 2028-04-30 종료. Node.js 22는 2027-04-30 종료. Node.js 20은 2026-04-30에 종료되었다.
- **업그레이드 주의:** Node.js 22·24 등에서 올 때, Node.js 25부터 Linux 공식 바이너리가 `libatomic`에 연결되므로 배포판에 따라 따로 설치해야 할 수 있다(26.13.0 공지).

## 2. 무엇이 바뀌었나

| 변화 | 무엇이 좋아지나 / 무엇을 조심하나 | 누가 신경 쓰나 |
|---|---|---|
| 26.x LTS 전환(2026-10-28) | 운영에 써도 되는 단계. 2029년 4월 말까지 수정 | 서버를 운영하는 모든 팀 |
| Temporal 기본 활성화 | `Date`보다 안전한 날짜·시간 API를 플래그 없이 사용 | 날짜·기간 계산이 많은 업무 시스템 |
| V8 14.6 | 새 언어 기능(`getOrInsert`, `Iterator.concat`) | 개발자 |
| Undici 8.0.2 | Node.js 내장 HTTP 클라이언트(`fetch`의 바탕) 갱신 | 외부 API를 부르는 서버 |
| `writeHeader()`·`_stream_*` 제거 | 아주 오래된 코드·라이브러리가 멈출 수 있음 | 오래된 의존성을 쓰는 프로젝트 |
| `module.register()` 폐기 경고 | 실행 시 경고 출력. 이후 버전에서 바뀔 수 있음 | 모듈 로더를 건드리는 도구 |
| 네이티브 모듈 버전(NODE_MODULE_VERSION 147) | C/C++로 만든 애드온은 26용으로 다시 빌드된 판이 필요 | 네이티브 의존성을 쓰는 프로젝트 |
| 27부터 연 1회·전 버전 LTS | 버전 선택이 단순해짐(홀짝 구분 없음) | 업그레이드 계획을 세우는 팀 |
| Linux 바이너리 `libatomic` 의존 | 일부 배포판에서 설치 필요 | Linux 서버 운영 |

(모든 항목은 Node.js 26.0.0·26.13.0 공지, Node.js Releases 페이지, Release 작업 그룹 일정표에서 확인한 내용이다.)

## 3. 기초 설명집과의 연결

- **LTS와 환경 분리 → 배포(OPS-DEPLOY-001):** "운영과 개발이 다르게 생기면 검증이 의미 없다"는 원칙은 런타임 버전에도 그대로 적용된다. 개발 서버만 26이고 운영이 24이면, 개발에서 통과한 시험이 운영을 보장하지 못한다. 그래서 런타임 업그레이드도 코드 배포처럼 "개발에서 먼저 → 시험 → 운영" 순서로 한다. 문제가 생기면 이전 버전으로 되돌릴 길(롤백)도 미리 확인한다.
- **제거된 API → 회귀 시험(SE-TEST-001):** 큰 버전에서 기능이 없어지면, 내 코드가 아니라 **의존 라이브러리 깊은 곳**에서 깨질 수 있다. 사람이 다 찾을 수는 없으니, 업그레이드 뒤 전체 시험을 돌려 "어제 되던 것이 오늘도 되는지"(회귀 시험)를 확인하는 것이 현실적인 방법이다.
- **지원 종료 → 보안(SE-SEC-001):** EOL이 지난 런타임은 새 보안 취약점이 나와도 공식 수정이 없다. 웹 보안 기초에서 본 "알려진 약점을 방치하지 않기"의 출발점이 지원 중인 버전을 쓰는 것이다.
- **HTTP 클라이언트 → API(SE-API-001):** Undici는 Node.js가 외부 서버에 요청을 보낼 때 쓰는 부품이다. 큰 버전이 바뀌면 시간 초과·재시도 동작이 미묘하게 달라질 수 있으니, REST API 설계에서 본 재시도·멱등성 시나리오를 다시 시험해 볼 만하다(구체적 변경은 Undici 8 릴리스 노트 확인 필요).
- **버전 번호 → Git과 버전 관리(SE-GIT-001):** 공지의 `SEMVER-MAJOR` 표시는 "하위 호환이 깨질 수 있는 변경"이라는 뜻이다. 큰 번호(26)가 바뀔 때만 이런 변경이 들어가므로, 26.13 → 26.14 같은 작은 업데이트보다 24 → 26 같은 큰 업데이트를 훨씬 조심해야 한다.

## 4. 직접 해보기

기준일(2026-12-05)에서 몇 달 뒤에 아직 공식 지원을 받는 LTS 버전이 몇 개인지 세어 봅니다. 날짜는 Node.js Release 작업 그룹의 공식 일정표(schedule.json)에서 옮겼습니다. 아직 Alpha인 27은 넣지 않았습니다.

```runjs
// @title 몇 달 뒤에도 지원받는 Node.js LTS는?
// @label 지원 중인 LTS 버전 수
// @param months | 기준일(2026-12-05)로부터 지난 달 수 | 0 | 36 | 0 | 1
// @expect months=0 => 3
// @expect months=5 => 2
// @expect months=17 => 1
// @expect months=30 => 0
// 공식 일정표: LTS 시작일과 지원 종료일
const lines = [
  { v: 'v22 Jod', lts: '2024-10-29', end: '2027-04-30' },
  { v: 'v24 Krypton', lts: '2025-10-28', end: '2028-04-30' },
  { v: 'v26 Lithium', lts: '2026-10-28', end: '2029-04-30' },
];
const d = new Date(Date.UTC(2026, 11, 5));       // 기준일 2026-12-05
d.setUTCMonth(d.getUTCMonth() + months);          // N개월 뒤 (5일이라 월말 넘침 없음)
const day = d.toISOString().slice(0, 10);
const monthsLeft = (end) => {
  const [y1, m1] = day.split('-').map(Number);
  const [y2, m2] = end.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
};
const rows = lines.map((x) => {
  const ok = x.lts <= day && day <= x.end;
  return [x.v, x.end, ok ? '지원 중' : '종료', ok ? monthsLeft(x.end) : 0];
});
log('확인 날짜:', day);
table(rows, ['버전', '지원 종료일', '상태', '남은 개월(대략)']);
bars(rows.map((r) => r[0]), rows.map((r) => r[3]));
result(rows.filter((r) => r[2] === '지원 중').length);
```

손으로 확인해 보자. 0개월(2026-12-05)이면 세 버전 모두 지원 중이다. 5개월 뒤(2027-05-05)에는 22가 4월 30일에 끝나 2개, 17개월 뒤(2028-05-05)에는 24도 끝나 1개(26만), 30개월 뒤(2029-06-05)에는 26도 끝나 0개다. LTS 시작일부터 종료일까지는 세 버전 모두 30개월로, 공식 문서의 "총 30개월 동안 중요한 버그 수정"과 맞는다.

## 5. 내 프로젝트와의 연결

아래 사실은 `content/profile.json`(사용자 확인)에서 옮긴 것이다. 어느 프로젝트도 Node.js 버전은 기록되어 있지 않다.

- **Preflight — 업그레이드 절차:** 개발/운영 서버 분리, 개발을 거치지 않은 변경 거부, DB 변경은 더하기만(11.10). 런타임 업그레이드도 같은 길로 보낸다: 개발 서버에서 Node.js 26 설치 → `npm ci`로 의존성 재설치(네이티브 모듈이 있으면 26용으로 다시 빌드됨) → 업무 규칙 시험 704개·실제 DB 점검 64개 → 운영. 점검 질문: 운영 서버의 현재 Node.js 버전은 무엇이고, 지원 종료일까지 몇 달 남았는가? 20이라면 이미 지원이 끝났다.
- **Preflight — 사내 서버 설치:** 설치·백업·복원을 PowerShell 스크립트로 정리했다. 설치 스크립트가 특정 Node.js 버전을 내려받거나 가정하고 있다면 그 부분을 함께 고쳐야 하고, 문제가 생기면 이전 버전으로 되돌리는 방법도 스크립트에 있는지 확인한다. (Windows 서버라면 `libatomic` 항목은 Linux 바이너리에 관한 것이라 해당하지 않는다. 서버 OS는 기록 없음.)
- **Preflight — 날짜 계산:** 완료일 출처 우선순위, 기간별 실적 집계처럼 날짜를 다루는 규칙이 많다. Temporal로 바꿀지는 성급히 정하지 말고, 먼저 지금 코드가 `Date`로 월말·시간대(KST/UTC)를 어떻게 처리하는지 시험으로 고정한 뒤 판단한다. 점검 질문: "1월 31일 + 1개월" 같은 월말 경계를 시험하는 경우가 있는가?
- **Preflight — 엑셀 파싱 라이브러리:** SheetJS·ExcelJS 같은 의존성이 제거된 Node.js API를 쓰는지는 업그레이드 뒤 전체 시험으로 확인한다. 엑셀 파싱은 브라우저에서 하므로 서버 런타임 영향은 서버 쪽 코드에 한정된다.

## 6. 한계·확인 필요

- **기준일 2026-12-05.** Node.js 공식 공지·Releases 페이지·일정표를 이번 실행에서 직접 열어 확인했다. LTS 기간 중에도 보안 수정으로 동작이 바뀔 수 있으니 26.x 최신 마이너 공지를 확인한다.
- **Temporal 세부 동작:** 이 브리프는 "Node.js 26에서 기본 활성화"라는 사실만 공지로 확인했다. 월말 처리 규칙, 시간대 처리 같은 Temporal API 자체의 상세 동작은 TC39 명세·MDN 문서를 직접 확인해야 한다(확인 필요). 0절의 "2027년 1월 31일 + 한 달 = 3월 3일"은 `Date`의 동작을 Node.js로 직접 실행해 확인한 값이다.
- **Undici 8 변경 내용:** 공지는 버전만 밝혔다. 구체적인 동작 변화는 Undici 릴리스 노트 확인 필요.
- **27의 일정:** 27의 Current·LTS 날짜는 일정표에 적힌 **계획**이며 바뀔 수 있다. 이 브리프는 "27부터 연 1회·전 버전 LTS"라는 정책 변경만 사실로 다룬다.
- **프레임워크 지원:** Next.js·Express 등 사용하는 프레임워크가 Node.js 26을 공식 지원하는지는 각 프로젝트 문서에서 확인 필요.

## 7. 이해 확인 및 면접 질문

<details class="qa" data-type="concept"><summary>Q1. Node.js 26.13.0 릴리스에 26.12.1과 비교해 새 기능이 없는데도 중요한 이유는?</summary>

**정답.** 이 릴리스로 26.x가 LTS('Lithium')로 전환되었기 때문이다. 기능은 같지만 "운영에 써도 되는 장기 지원 단계"로 들어갔고, 2029년 4월 말까지 수정이 약속된다.

**해설.** 공지에 따르면 `process.release` 같은 메타데이터만 바뀌었다. 버전 선택에서 중요한 것은 기능만이 아니라 지원 상태다.

</details>

<details class="qa" data-type="concept"><summary>Q2. Node.js 27부터 릴리스 주기는 어떻게 바뀌는가? 26까지와 비교해 말하라.</summary>

**정답.** 26까지는 1년에 두 번 큰 버전이 나오고 짝수만 LTS가 되며 홀수는 6개월 뒤 지원이 끝났다. 27부터는 1년에 한 번 큰 버전이 나오고, 6개월 Alpha → 6개월 Current 뒤 모든 버전이 LTS가 된다.

**해설.** 공식 Node.js Releases 페이지의 설명이다. 홀짝으로 운영 가능 여부를 가르던 규칙이 없어진다.

</details>

<details class="qa" data-type="judgment"><summary>Q3. 사내 서버 한 대에서 도는 업무 시스템이 Node.js 22를 쓴다. 2026년 12월 기준으로 24와 26 중 무엇으로 올리겠는가?</summary>

**정답(예시).** 26을 우선 검토한다. 22는 2027-04-30에 지원이 끝나고, 24는 이미 유지보수 단계(2028-04-30 종료)인 반면 26은 Active LTS로 2029-04-30까지 지원된다. 다만 프레임워크·의존성이 26을 지원하는지, 네이티브 모듈 재빌드가 되는지 개발 서버에서 전체 시험으로 확인하고, 막히면 24로 가는 것도 합리적이다.

**해설.** 판단 기준은 남은 지원 기간, 호환성 위험, 시험으로 확인할 수 있는지다. 4절 실행 블록으로 남은 기간을 비교해 볼 수 있다.

</details>

<details class="qa" data-type="applied"><summary>Q4. Node.js 26으로 올린 뒤 오래된 라이브러리가 "writeHeader is not a function" 오류로 멈췄다. 원인과 대응은?</summary>

**정답.** Node.js 26에서 `http.Server.prototype.writeHeader()`가 완전히 제거되었기 때문이다. 라이브러리를 `writeHead()`를 쓰는 새 버전으로 올리거나, 대체 라이브러리로 바꾸거나, 해결 전까지 이전 런타임으로 되돌린다.

**해설.** 26.0.0 공지의 제거 항목이다. 내 코드가 아니라 의존성에서 깨지는 전형적인 예라, 업그레이드는 개발 환경에서 전체 시험과 함께 해야 한다(SE-TEST-001).

</details>

## 8. 선행·후속 학습

- 선행: 배포와 환경 분리(OPS-DEPLOY-001), 소프트웨어 테스트와 유지보수(SE-TEST-001)
- 함께 보기: 웹 보안 기초(SE-SEC-001), REST API 설계(SE-API-001), Git과 버전 관리(SE-GIT-001)
- 더 나아가기: Node.js 26 전체 변경 목록과 폐기(deprecation) 문서, Temporal API 문서, 의존성 업데이트 자동화

## 9. 참고 자료

출처는 아래 패널에 있다. 모든 날짜·버전·기능은 2026-12-05에 Node.js 공식 공지(26.0.0, 26.13.0), Node.js Releases 페이지, Release 작업 그룹 일정표(schedule.json), 배포 목록(index.json)을 직접 열어 확인했다. 4절 실행 블록은 일정표의 날짜로 개월 수를 센 것이며 Node.js 코드가 아니다. 이 브리프는 2027-03-05까지 유효하며, 이후에는 최신 문서로 다시 확인해야 한다.
