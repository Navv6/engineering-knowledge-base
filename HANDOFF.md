# HANDOFF — Engineering Knowledge Base

최종 갱신: 2026-11-24 · 기준 명세: `engineering-knowledge-base-spec.md` v1.0

이 문서는 다음 작업자(사람 또는 에이전트)가 바로 이어서 작업할 수 있도록 **실제로 구현·검증한 것**과 **계획·미검증인 것**을 구분해 기록한다.

---

## 0. 요구사항 변경 사항 (사용자 지시)

| 명세 원문 | 사용자 지시에 따른 변경 |
|---|---|
| 기존 Career Radar 대시보드의 독립 메뉴로 추가 | **Career Radar를 사용하지 않음.** 독립 정적 사이트로 구축하고 Claude 아티팩트와 GitHub Pages 양쪽에서 동작하게 함 |
| 채용 데이터는 기존 job_id 참조 | Career Radar 데이터가 없으므로 **공고 본문을 붙여넣어 근거를 수집하는 읽기 전용 어댑터**로 대체(명세 6장의 "연동 불가 시" 조항) |
| 시각화는 필요한 경우 | **3D 개념도·3D 분해도형 시각화 추가** 요청 반영 |

---

## 1. Phase 0 — 현황 분석 결과

- 작업 디렉터리에 기존 저장소 없음 → 신규 프로젝트 `engineering-kb/` 생성.
- 실행 환경: Node 22, npm, 사전 설치된 Playwright + Chromium.
- 네트워크: **npm 레지스트리만 접근 가능.** CDN(jsdelivr, cdnjs)과 외부 문서 사이트는 컨테이너에서 차단. 웹 페치 도구로는 github.com만 접근 가능했음.
  - 대응 1: 라이브러리는 npm에서 같은 버전을 받아 빌드·테스트에 사용하고, 테스트 시 CDN 요청을 로컬 파일로 대체해 검증.
  - 대응 2: 출처 링크는 확인 가능한 것만 "링크 확인"으로 표시(§5).
- 스케줄러: Claude Code 예약 작업 **"EKB daily reading"으로 연결함**(매일 05:44 KST, Git 기반, §6).
- 저장소: https://github.com/Navv6/engineering-knowledge-base (공개 저장소, 사용자가 생성)

## 2. 기술적 결정

| 결정 | 선택 | 근거 / 기각한 대안 |
|---|---|---|
| 배포 형태 | (2026-12-12~) Vite 빌드 `dist/` + 나눠 불러오는 `data/*.json`(ADR-009). 이전: 단일 HTML + 아티팩트 판 | 아티팩트 판 제거로 단일 파일 제약 해제 |
| 프레임워크 | (2026-12-12~) React 19 + Vite 8, 화면만(`src/ui/`). 계산·저장은 순수 모듈 유지(ADR-009) | 이전: 바닐라 JS(아티팩트 CDN 제약) |
| 마크다운·수식 | **빌드 시** `marked` + `KaTeX`로 사전 렌더링 | 브라우저에 파서를 싣지 않음. 잘못된 LaTeX는 빌드 단계에서 실패(`throwOnError`) → 검증 게이트 역할 |
| KaTeX 폰트 | (2026-12-12~) Vite가 `katex.min.css`와 폰트 파일을 자산으로 번들(ADR-009). 이전: data URI 인라인 | 아티팩트 CSP 제약이 사라짐 |
| 한국어 강조 | 빌드 시 `**…**` → `<strong>` 선변환 | `**모집단(population)**의`처럼 닫는 `**` 뒤에 조사가 붙으면 CommonMark가 강조를 인식하지 못함(스크린샷으로 발견) |
| 3D | three.js 0.160.0, (2026-12-12~) npm 패키지를 별도 청크로 번들하고 필요한 화면에서만 동적 로드(이전: jsdelivr importmap) | 3D 실패해도 본문·목록은 정상 동작. `3d-force-graph`(커뮤니티 라이브러리)도 검토했으나 three를 이중 번들하고 레이아웃이 무작위 물리 시뮬레이션이라 **선행 깊이를 높이로 쓰는 의미 있는 배치**가 어려워 직접 구현 |
| 학습 상태 저장 | 계정 서버(`/api/me`, Worker) / 없으면 localStorage / 둘 다 불가: 메모리 + "저장 안 됨" 배지. (2026-12-12) 아티팩트 db 경로 제거 | 항상 localStorage에도 캐시. 원격과 로컬 중 `savedAt`이 최신인 쪽 채택 |
| 라우팅 | (2026-12-12~) 해시 경로(`#/`, `#/a/CS-ALG-002`, `#/library/engineering`, `#/me/settings` 등). 예전 `#today`·`#a-ID` 형식은 새 주소로 바꿔 줌 | 정적 호스팅(Pages)에서 서버 설정 없이 동작 |
| 오늘의 읽기 선정 | 클라이언트에서 결정적 계산 | 스케줄러 없이 동작. Foundations는 선행 깊이 순서, Engineering은 명세 7장 우선순위 공식 |

## 3. 구현 현황 (Phase별)

### Phase 1 — MVP: **완료·검증됨**
- [x] 화면: 오늘의 읽기, Foundations, Engineering, 개념 탐색(2026-12-10, 3D Knowledge Map 대체), Skill Gap, Interview, Library, 학습 설정
- [x] 상세 화면: 목차, 수식 렌더링, 학습 목표·선행 지식·관련 직무, 접히는 정답, 출처 패널(검증 상태 배지), 개념 연결, 이전/다음, 내 메모, 복습 예약
- [x] 검색(한글·영문 제목, 별칭, 태그, 본문, 띄어쓰기 무시) · 필터(학문, 트랙, 난이도, 읽기 시간, 직무, 학습 상태, 북마크) · 정렬 5종
- [x] 학습 상태 4단계(사용자만 변경, 열람 시 자동 변경 안 함), 북마크, 읽기 기록 영속 저장
- [x] 검증된 초기 설명집 5편(명세 최소 4편: CS·수학·통계·실무 각 1편 이상)

| ID | 제목 | 트랙 | 분량 | 수식 | 문항 | 시각화 |
|---|---|---|---|---|---|---|
| CS-ALG-002 | Big-O와 시간·공간복잡도 | Foundations | 25분 | 203 | 5 | 복잡도 곡선(2D, 로그 축, 시간 추정표) |
| MATH-LA-001 | 벡터, 내적, 코사인 유사도 | Foundations | 25분 | 73 | 4 | **3D 벡터 공간**(내적·각도·사영 실시간) |
| STAT-INF-001 | 모집단, 표본, 추정, 신뢰구간 | Foundations | 30분 | 99 | 5 | 신뢰구간 100개 반복 추출 + 표본분포(2D) |
| DE-DB-001 | B-Tree와 데이터베이스 인덱스 | Engineering | 15분 | 24 | 5 | **3D B-Tree 분해도**(삽입·분할·검색 경로) |
| AI-RAG-001 | RAG 검색 및 평가 | Engineering | 15분 | 49 | 4 | **3D 임베딩 공간** Top-k + Recall/MRR/nDCG |

### Phase 2 — 연결 및 자동화: **부분 완료**
- [x] 채용 근거 매핑: 공고 본문 붙여넣기 → 개념 별칭 매칭 → 필수/우대/미확인 분류 → 저장 전 미리보기·수정. 같은 회사+제목은 1회만 집계, 마감 공고는 빈도에서 제외
- [x] Skill Gap 화면: 명세 7장 공식, 공고 데이터 없으면 빈도 "미확인" + 나머지 가중치 재정규화, 수동 우선순위
- [x] 설정 UI(시간대, 일일 분량, 복습 요일, 자동화 제안값, 알림 방식), 내보내기/가져오기/초기화(2단계 확인)
- [x] 콘텐츠 검증·중복 방지 파이프라인(`npm run validate`, `npm run new`)
- [x] **자동 생성 스케줄러 연결**: 예약 작업 "EKB daily reading"(매일 05:44 KST, 실행마다 새 세션, 저장소 커밋·푸시 후 페이지 재게시). 실행 기록은 `content/runs/*.json`, 학습 설정 화면에 표시
- [ ] 알림 — 페이지 자체 알림은 미구현. 예약 작업 완료 알림(Claude 앱 푸시)은 계정 기본 설정을 따름

### Phase 3 — 학습 확장: **부분 완료**
- [x] ~~Knowledge Map 3D~~ → **2026-12-10 제거**(개념이 92개로 늘어 읽기 어렵다는 사용자 판단). 대신 "개념 탐색": 분야별 목록·검색·준비 중 숨기기 + 고른 개념의 학습 경로(선행 개념 전체를 선행 깊이 순으로, 읽음 상태·다음에 읽을 것). 예전 `#map` 주소는 개념 탐색으로 연결. 원래 내용:(높이 = 선행 깊이, 방위 = 학문 분야, 노드 선택 시 연결만 강조, 관계 유형 필터) + **동일 정보의 접근 가능한 표**
- [x] 면접 질문 23개(개념 설명형·선택 근거형·실무 응용형), 유형·학문 필터, 무작위 출제
- [x] 주간 복습(최근 7일 읽음·복습 필요·복습 예약 도래 문서의 핵심 요약 + 다음 개념 연결)
- [x] 인터랙티브 시각화 5종(3D 3종 + 2D 2종)
- [x] **직접 해보기(2026-11-28)**: 본문 ```` ```runjs ```` 블록 → 슬라이더·코드 수정·실행(Worker, 1.5초 제한, eval 없음). 빌드 시 Node vm으로 기본 결과를 미리 계산해 넣고, `@expect`로 검증. 7편에 적용(MATH-CALC-001, AI-LLM-001, STAT-BAYES-001, CS-ALG-003, CS-REGEX-001, AI-EVAL-001, TREND-DB-001). 작성 규칙은 AUTOMATION.md §3-1. 아티팩트 안에서 Worker가 막히면 미리 계산한 결과만 보인다(실제 동작은 아티팩트에서 확인 필요).
- [x] **기술 동향 브리프(2026-11-28)**: `trends` 트랙, 메뉴 "기술 동향", 오늘의 읽기 카드, 기준일·유효기간 표시, 만료 시 "재확인 필요", 이어지는 설명집 목록. 첫 브리프 TREND-DB-001(PostgreSQL 19, 2026-11-19 출시). 토요일 예약 실행이 작성(AUTOMATION.md §3-2). **2026-12-19부터 새로 쓰지 않음**: 토요일은 카드뉴스 날(§3-4). 공고 분석은 하지 않음(사용자 지시).
- [ ] 접근성 전문 감사(WCAG 도구 기반) — 미실시. 키보드 탐색·포커스 표시·목록 대체 화면·명암 토큰만 적용

## 4. 테스트·검증 결과 (2026-11-24 실행)

```
npm run build      → 검증 통과(개념 25, 관계 33, 설명집 5, 수식 448개 사전 렌더링), dist 1.5MB
npm run test:unit  → 16/16 통과
npm run test:e2e   → 35/35 통과 (Chromium, 데스크톱 1360px + 모바일 390px 다크 모드)
```

**콘텐츠 검증 게이트(`scripts/lib.mjs#validateAll`)가 검사하는 것**
- 필수 메타데이터, 트랙·난이도·깊이·상태 값, 파일명=ID, 트랙별 권장 읽기 시간
- canonical_key 중복, 별칭 충돌(경고), 관계 끝점 존재, **선행 관계 순환 검출**(관련 관계 순환은 허용)
- **같은 개념·트랙·범위 문서 중복 생성 거부**
- 출처 2개 이상, https만 허용, example.com 등 가짜로 보이는 URL 거부
- 필수 절(핵심 요약·등장 배경·한계·이해 확인·선행/후속) 존재
- 본문이 참조하는 문서 ID가 실제(또는 계획된) ID인지
- LaTeX 렌더링 오류, 문항마다 "정답"·"해설" 포함, 알 수 없는 시각화 이름, TODO/TBD 잔존

**E2E가 검사하는 것**: 모든 화면 이동, 수식·목차·문항·출처 렌더링, 시각화 5종의 실제 동작 값(예: 벡터 예제 cos 0.596·53.4°, t₀.₉₇₅,₁₅=2.131, B-Tree 불변식, nDCG 재계산), 상태·북마크·메모 새로고침 후 유지, 열람 시 상태 자동 변경 없음, 검색 6종, 공고 분석→저장→중복 방지→빈도 반영, 내보내기·가져오기 왕복, 2단계 초기화, 콘솔 오류 0, 모바일 가로 넘침 없음, 다크 토큰, **localStorage 차단 시 동작**, **three.js CDN 실패 시 대체 화면**.

**테스트로 발견해 고친 실제 결함**
1. 띄어쓰기 없는 한글 검색("코사인유사도") 실패 → 공백 무시 본문 색인 추가
2. 3D 모듈 로드 중 화면 이동 시 렌더러가 해제되지 않고 분리된 DOM에서 계속 동작(경쟁 상태) → 라우트 토큰으로 늦게 끝난 마운트 즉시 해제
3. 렌더러 메모리 4GB+ 폭증으로 브라우저 강제 종료 → 위 2번 + ResizeObserver를 폭 변경 시에만 반응하도록 제한
4. 지식 지도 자동 회전이 소프트웨어 WebGL에서 CPU를 과점유해 페이지 종료 → 12초 후 자동 정지, 30fps 제한, 화면 밖·백그라운드 탭에서 일시정지
5. 공고 매칭 오탐("쿼리 **최적화**"→수리최적화, "Knowledge **Graph**"→그래프 이론) → 최장 일치 규칙 + 일반적 별칭 정리
6. "필수"가 포함된 글머리표 줄을 섹션 제목으로 오인 → 글머리표 줄 제외
7. 한국어 조사 뒤 굵게 표시 미적용 → 빌드 시 선변환

**검증하지 못한 것**
- 실제 Claude 아티팩트 뷰어 안에서의 `db` 저장(기기 간 동기화)은 게시 후 뷰어에서만 동작하므로 이 세션의 E2E로는 검증하지 않음. 실패 시 localStorage로 자동 대체되도록 구현.
- 실제 GPU 환경(Safari/Firefox, 모바일 실기기)의 3D 성능. 헤드리스 Chromium(SwiftShader)에서만 확인.
- 실제 Google Fonts·jsdelivr 로드(컨테이너 차단). 실패 시 시스템 폰트·대체 화면으로 동작함은 확인.

## 5. 출처 검증 상태

- 교재·논문은 **서지 정보**(저자, 제목, 학술지, 권호, 연도)로 기록하고 URL을 만들어 넣지 않았다.
- URL이 있는 출처 17개 중 **github.com/pgvector/pgvector 1건만 링크 확인**(연산자 서술 일치). 나머지 16건(ocw.mit.edu, wiki.python.org, nlp.stanford.edu, www.itl.nist.gov, www.postgresql.org, use-the-index-luke.com, arxiv.org)은 세션 네트워크 정책상 접근 불가 → 화면에 **"링크 미확인"**으로 표시.
- 미확인 상태로 남은 버전 의존 서술: DE-DB-001의 "PostgreSQL 18 skip scan"(본문에 "링크 재확인 못 함" 명시), Lehman–Yao 기반·중복 제거(dedup) 서술은 PostgreSQL 문서 기준이나 이번 세션에서 재확인 못 함.
- **다음 작업:** 위 호스트를 허용한 환경에서 링크를 확인하고 `content/source-checks.json`에 `{ "ok": true, "date": ..., "note": ... }`를 추가 → 재빌드하면 배지가 "링크 확인"으로 바뀐다.

### 5-1. 출처 일괄 확인 (2026-11-24, 네트워크 허용 후)
- 사용자 승인으로 Default 환경에 문서 사이트 10곳(arxiv.org, www.postgresql.org, ocw.mit.edu, nlp.stanford.edu, www.itl.nist.gov, wiki.python.org, use-the-index-luke.com, web.stanford.edu, developers.google.com, www.sbert.net)을 허용함.
- URL 출처 20개 중 **19개 링크 확인**(`content/source-checks.json`). nlp.stanford.edu/IR-book/ 1건만 응답 시간 초과로 미확인.
- Python Wiki가 새 주소로 이전되어 CS-ALG-002의 URL을 갱신함.
- PostgreSQL 서술 확인: 복합 인덱스 "선행 컬럼 조건에서 가장 효율적"(문서 일치), PostgreSQL 18 skip scan(18.0 릴리스 노트 일치 → DE-DB-001의 "확인 못 함" 표기 제거), B-Tree 중복 제거(문서 일치). **Lehman–Yao 기반이라는 서술은 공식 문서 페이지에서 찾지 못함**(근거는 소스 트리의 nbtree README인데 이번에 열람 못 함). 본문은 유지하되 미확인으로 남김.
- 참고: PostgreSQL 공식 문서의 current가 이제 19 버전임.

## 6. 자동화(명세 8장) — 연결됨

**구성 (2026-11-24 연결, 같은 날 Git 기반으로 전환)**
- 원본 소스 단일 기준: GitHub `Navv6/engineering-knowledge-base`(공개 저장소) `main`. 학습 페이지(아티팩트)는 빌드 결과만 게시하고 소스 사본은 두지 않는다(두 곳에 원본을 두면 어긋날 수 있어 제거).
- 예약 작업: `EKB daily reading`, `CRON_TZ=Asia/Seoul 44 5 * * *`(매일 05:44 KST, 06시 전 갱신 완료 목표), 실행마다 새 클라우드 세션. 커넥터 없음(필요 없음).
- 절차(예약 작업 프롬프트에 전체가 들어 있음, `AUTOMATION.md`는 상세 참고본):
  1. `add_repo`로 저장소 연결 → clone → `npm ci` → 빌드·단위 테스트
  2. `scripts/next-candidates.mjs`로 기초 1·실무 1 후보 선정
  3. `npm run new`로 초안(중복 거부) → 작성
  4. `npm run validate`(최대 2회 수정, 실패 시 draft로 보관)
  5. 빌드 + 단위 + E2E 통과 시 실행 기록 → 커밋·푸시(main) → 아티팩트 재게시
  6. 실패 시 깨진 상태로 푸시·게시하지 않음. 같은 날 성공 기록이 있으면 skip. force push 금지
- 사용자 학습 기록은 페이지 개인 저장소(db)에 있어 자동화가 건드리지 않는다.

**실행 검증 (2026-11-24)**
- 1차 수동 실행: 설명집 작성·테스트는 통과했지만 `git push`가 403으로 거부됨. 예약 작업 세션에 저장소가 push 권한으로 연결되어 있지 않았고, 세션 안에서 `add_repo`로는 해결되지 않음. 아무것도 푸시·게시하지 않고 중단해 실패 처리 규칙대로 동작함.
- 조치: 사용자가 예약 작업 설정에서 저장소를 소스로 추가함(01:43).
- 2차 실행: **성공.** 약 6분 소요. `OR-OPT-001 목적함수와 제약조건`(기초), `AI-EMB-001 임베딩`(실무)을 공개하고 `main`에 `59a974e daily: OR-OPT-001, AI-EMB-001` 커밋, 아티팩트 재게시. 라이브 페이지에서 설명집 7편과 실행 기록 success 확인.
- 내용 점검: 두 편의 계산 예제를 직접 검산함. LP 꼭짓점·최적해·잠재가격·쌍대값·민감도 범위, 내적/코사인 순위 역전, InfoNCE 온도별 손실, 벡터 저장 용량 모두 일치. 출처는 서지 정보 중심이고 URL은 공식 문서(Boyd 교재 페이지, OR-Tools, sbert.net)만 사용. 이 3개 URL은 네트워크 제약으로 링크 확인은 하지 못함.
- 실행 메모의 제안: 선형계획 실행가능영역 2D 시각화(lp2d)는 아직 없음.

**학습 기능 보강 (2026-11-24, 사용자 요청 1~6번)**
1. 후보 선정 규칙: 공개된 설명집의 빠진 선행 개념을 최우선으로 채운다(`scripts/next-candidates.mjs`의 `pick`). 다음 순서: CS-ALG-001 → STAT-PROB-001 → 관계형 모델링 → ANN·HNSW.
2. 간격 복습: 모든 이해 확인 문항에 "맞힘·헷갈림·틀림" 자가 채점. 1·3·7·21·60일 간격(Leitner). 오늘의 읽기 상단에 복습 카드, `#review`(오늘의 복습) 화면, 설명집별 채점 통계. "이해 완료"를 눌렀는데 안 맞힌 문항이 있으면 알려 줌(강제하지 않음).
3. 분량: 하루 1편(사용자 지시: 목차가 쌓일 때까지).
4. 30초 설명: 설명집마다 자기 말로 쓰는 칸 + Claude 피드백 버튼. 아티팩트의 `sample` 기능을 쓰며, 그 기능이 없는 곳(GitHub Pages 등)에서는 버튼을 숨기고 글만 저장. 피드백은 학습 목표·핵심 요약에 근거하도록 지시. 호출마다 사용량 발생. → **2026-12-09 변경(ADR-006, `feature/feedback-artifact`)**: GitHub Pages에서는 사용자가 학습 설정에 넣은 Gemini API 키(브라우저 localStorage `ekb.gemini.v1`에만 저장)로 피드백. 아티팩트 안에서는 계속 Claude `sample`.
5. 프로젝트 프로필: `content/profile.json`. 사용자가 직접 사실을 적고 `verified_by_user`를 true로 바꾼 프로젝트만 설명집에서 사실로 인용. 현재 비어 있음.
6. 주간 검수: 일요일 실행은 새 글 대신 그 주 글의 계산 예제 재검산·사실 점검·링크 확인(AUTOMATION.md §8). 링크 확인은 환경 네트워크에 문서 사이트가 허용되어야 동작.
- 발견해 고친 결함: `.btn`의 display 규칙이 `hidden` 속성을 덮어써 GitHub Pages 판에서 숨긴 요소가 보이던 문제 → `[hidden]{display:none!important}` 추가.
- 테스트: 단위 18/18, E2E 37/37.

**프로젝트 프로필 채움 (2026-11-24, 사용자 지시)**
- 사용자 지시("깃 저장소나 포트폴리오를 보면 된다")에 따라 공개 저장소 `Navv6/portfolio`의 케이스 스터디 원문에서 사실 33개를 옮김: Preflight 18, DeepVi 7, STT 평가(MarkCloud 인턴) 8. 사실마다 근거 파일 경로를 달고, 성과 수치는 "포트폴리오 기재"로 표시. 고용주명 같은 개인 정보와 추정은 넣지 않음.
- 정정(사용자 확인, 같은 날): DeepVi RAG는 **하이브리드**였음. 매일 수집한 뉴스는 Pinecone 벡터 검색(multilingual-e5-large, k=5), 재무 수치는 API 응답 데이터. 처음에는 포트폴리오에 Pinecone 기재가 없어 "벡터 검색 없음"으로 잘못 적었고, 사용자 정정 후 비공개 저장소 `Navv6/deepvi`(README·pages/stream.py)로 세부를 확인해 프로필과 AI-RAG-001·MATH-LA-001·AI-EMB-001의 10절을 다시 씀(각 version 3). 추가 확인: 질문은 기업별 분석 화면 안에서만 가능해 기업 필터가 따로 필요 없었음(사용자 확인). 기업 조건 없는 벡터 검색은 거시·종합 질문 경로에만 해당.
- 기존 설명집 6편(CS-ALG-002, MATH-LA-001, STAT-INF-001, DE-DB-001, AI-RAG-001, AI-EMB-001)의 "기존 프로젝트와의 연결" 절을 이 사실 기반으로 다시 씀(각 version 2). 포트폴리오에 없는 내용은 점검 질문으로 유지. OR-OPT-001은 관련 프로젝트 사실이 없어 그대로 둠.
- 비공개 저장소(Deepvi, STT 등)는 열지 않음. 포트폴리오로 충분했고, 필요하면 추가 확인 가능.

**단계별 학습 (2026-11-24, 사용자 요청: "비전공자라 어렵다, 선행 위주로, 프로젝트 어디에 쓰이는지 알고 싶다")**
- 설명집을 3단계로 표시: 1 입문 / 2 기본 / 3 심화. 설명집 상단의 단계 버튼, 기본값은 1(설정에서 변경 가능), 설명집별로 마지막 단계를 기억. 목차도 단계에 맞춰 접힘.
- 기존 7편 모두에 `## 0. 한눈에 보기 (입문)` 추가: 수식 없는 비유 설명, "내 프로젝트에서는"(확인된 사실 기반으로 어디서 어떤 원리로 작동했는지), 먼저 알면 좋은 것, 쉬운 확인 질문 2개(간격 복습 대상, qid `#e0`·`#e1`). 기존 내용은 그대로 2·3단계에 유지.
- 수학·통계 다리 놓기 개념 5개를 커리큘럼 맨 앞에 추가: 함수와 그래프 읽기(MATH-BASE-001), 지수와 로그(-002), 합 기호(Σ)와 수식 읽기(-003), 좌표와 거리(-004), 평균·분산·표준편차(STAT-BASE-001). 선행 우선 규칙에 따라 다음 실행부터 이 순서로 작성됨.
- 검증 게이트: `한눈에 보기` 절과 쉬운 문항 2개 이상을 필수로 검사.
- 테스트: 단위 18/18, E2E 38/38(단계 전환·기억 테스트 추가).

**빠진 주제 채우기 (2026-11-25, 사용자 요청 "세션이 끝날 때까지 채워 달라")**
- 이 세션에서 직접 작성·공개: MATH-BASE-003 합 기호(Σ), CS-ALG-001 알고리즘과 자료구조, MATH-BASE-004 좌표와 거리, DE-MODEL-001 관계형 데이터 모델링, MATH-BASE-002 지수와 로그, STAT-BASE-001 평균·분산·표준편차, STAT-PROB-001 확률·조건부확률·확률분포, AI-ANN-001 근사 최근접 이웃 탐색. 예약 실행이 MATH-BASE-001(함수와 그래프)을 작성. 공개 설명집 총 16편, 선행 개념 구멍 0개.
- 모든 계산 예제는 node로 수치 재확인, 새 출처 URL은 접속해 제목 확인.
- 사고 1건: AI-ANN-001을 검증 실패 상태로 커밋·푸시함(명령을 grep으로 연결해 실패가 다음 단계를 막지 못함). 원인은 수식 안 가운뎃점(·)이 KaTeX에서 \cdotp로 해석되어 렌더링 실패. 다음 커밋에서 수정, 학습 페이지는 깨진 버전으로 게시되지 않음. 이후 커밋은 build·unit·e2e 종료 코드를 모두 확인한 뒤에만 진행.
- 다음 우선순위(next-candidates): 선행 구멍이 없어 공개 편수가 적은 engineering 트랙부터. KE-ONT-001 온톨로지와 Knowledge Graph → 이후 트랙 균형 규칙.
- 2차(같은 날 이어서): KE-ONT-001, MATH-DM-001 집합과 명제논리, MATH-GRAPH-001 그래프 이론, CS-GEN-001 상태 머신, SE-TEST-001 소프트웨어 테스트, AI-AGENT-001 AI Agent 설계, AI-NATIVE-001 Context·Harness Engineering, DE-DB-002 트랜잭션과 ACID, STAT-INF-002 가설검정, STAT-SPC-001 통계적 공정관리, OR-OPT-002 휴리스틱과 솔버, CS-OS-001 프로세스·스레드·동시성, KE-RDF-001 RDF·OWL·SPARQL, PE-FDE-001 FDE와 솔루션 설계. **계획 개념 30개 전부 공개(설명집 30편)**. 공개된 ID에 남아 있던 "준비 중" 표기 정리.
  - 계산값은 python으로 재계산(가설검정 p값, 관리 한계, 분기한정법 등). W3C·FDE 관련 사이트는 이 환경에서 접속 불가라 서지 정보만 넣고 본문에 "확인 필요" 표시.
  - 프로젝트 연결은 profile.json 사실만 인용. 기록 없는 구현(Preflight의 관리도·트랜잭션 범위·워커 사용 등)은 "점검 질문/적용 아이디어"로만 씀.
- 3차(2차 커리큘럼 착수): CS-ALG-003 편집 거리, AI-ASR-001 음성 인식 평가(STT 결과 표·RTF·집계 방식), AI-EVAL-001 분류 평가 지표(Preflight 검토 대기열을 분류기로 해석), DE-PIPE-001 데이터 파이프라인과 ETL, MATH-CALC-001 미분과 경사하강법, STAT-REG-001 회귀분석, CS-NET-001 네트워크와 HTTP. **공개 설명집 37편.** (이후 4차에서 모두 작성)
  - E2E 1건(공고 매칭 개수 3 고정)이 새 개념 별칭 'LLM' 때문에 실패 → 개수 대신 기대 개념 포함 + 저장 건수 = 매칭 수로 검사하도록 수정.
- 4차: SE-API-001 REST API 설계, OPS-DEPLOY-001 배포와 환경 분리, MATH-LA-002 행렬과 선형변환, AI-LLM-001 LLM과 트랜스포머. **2차 커리큘럼 11편 완료, 공개 설명집 41편, 남은 '준비 중' 표기 0개.**
- 3차 커리큘럼 개념 7개 추가(후보가 0개가 되지 않도록): SE-GIT-001 Git, MATH-INFO-001 엔트로피, STAT-TS-001 시계열, CS-CACHE-001 캐시, SE-SEC-001 웹 보안, AI-PROMPT-001 프롬프트·구조화 출력(STT JSON 스키마 연결), OPS-OBS-001 관측성. 'SQL 실행 계획'은 B-Tree 설명집 별칭과 겹쳐 제외. 다음 예약 실행 후보: SE-GIT-001.
- 5차: AI-PROMPT-001 프롬프트 설계와 구조화 출력(STT JSON 스키마 필드·과교정 통제·재시도 확률), MATH-INFO-001 정보 이론과 엔트로피(교차 엔트로피 손실·퍼플렉서티·temperature와 엔트로피). **공개 설명집 43편.** 남은 3차 후보 5개(SE-GIT-001, STAT-TS-001, CS-CACHE-001, SE-SEC-001, OPS-OBS-001)는 예약 실행이 하루 1편씩 작성.
- 6차(2026-11-25 낮, 사용자 "이어서 작업해"): SE-GIT-001 Git, CS-CACHE-001 캐시, OPS-OBS-001 관측성, SE-SEC-001 웹 보안, STAT-TS-001 시계열 → 3차 후보 모두 작성. **공개 설명집 48편.**
- 4차 커리큘럼 개념 6개 추가: DE-DQ-001 데이터 품질, AI-LLMEVAL-001 LLM 응용 평가, STAT-BAYES-001 베이즈 추론, SE-QUEUE-001 메시지 큐, MATH-LA-003 차원 축소, STAT-VIZ-001 데이터 시각화. 'Graph RAG'는 온톨로지 설명집 별칭과 겹쳐 제외. 다음 후보: DE-DQ-001.
- 7차: AI-LLMEVAL-001 LLM 응용 평가(카파·맥니마·평가 세트), DE-DQ-001 데이터 품질 관리(Preflight 품질 사고를 차원별로 정리, 3의 규칙). **공개 설명집 50편.** 남은 4차 후보 4개(SE-QUEUE-001, STAT-BAYES-001, MATH-LA-003, STAT-VIZ-001)는 예약 실행이 하루 1편씩 작성.
- 후보가 0개가 되어 단위 테스트 1건 실패(후보 존재를 가정) → 커밋 전 게이트에서 막힘. 조치: ① AUTOMATION.md 절차대로 다음 커리큘럼 11개 개념 추가(MATH-CALC-001 미분과 경사하강법, MATH-LA-002 행렬, STAT-REG-001 회귀, CS-ALG-003 편집 거리, CS-NET-001 네트워크·HTTP, AI-EVAL-001 분류 평가 지표, AI-ASR-001 음성 인식 평가(STT 프로젝트 연결), AI-LLM-001 트랜스포머, DE-PIPE-001 ETL, SE-API-001 REST API, OPS-DEPLOY-001 배포·환경 분리), 선행 관계 17개. ② next-candidates가 트랙 안에서 선행이 갖춰진 후보를 먼저 고르게 수정(선행 없는 AI-ASR-001을 먼저 고르던 문제). ③ 테스트가 후보 0개 상황도 처리.

**변경 방법**: 시각·분량·중지는 Claude에게 요청 → 예약 작업 설정(update_trigger) 변경. 페이지에서 직접 바꾸는 기능은 없음(페이지가 예약 작업 설정 권한을 갖지 않도록 의도적으로 제외).

**알려진 제약**
- 실행 세션의 네트워크도 이 세션과 같은 정책이라 외부 문서 사이트 대부분에 접근 불가 → 새 설명집의 URL 출처는 "링크 미확인"으로 표시됨. 서지 정보 중심으로 작성하도록 지시함.
- 공고 근거(Skill Gap)는 사용자 개인 저장소에 있어 자동화가 읽을 수 없음 → 실무 후보는 목표 직무 가중치만으로 선정.
- 회당 비용·시간: 설명집 2편 작성 + E2E로 실행당 수십 분 소요 예상.

**2026-11-26 예약 실행 확인과 추가 작성**
- 사용자 "예약 작업이 실행되지 않은 것 같다" → 확인 결과 정상 실행: 05:44 KST 실행, SE-QUEUE-001 작성·커밋(4b279cb), 05:49 아티팩트 게시(기록 content/runs/2026-11-26T0544.json, status success). 이후 수동 게시는 라이브 버전의 설명집 목록이 로컬 빌드에 모두 포함됨을 확인한 뒤 진행.
- 추가 작성: STAT-BAYES-001 베이즈 추론, MATH-LA-003 차원 축소와 PCA, STAT-VIZ-001 데이터 시각화(4차 완료), 5차 개념 7개 추가 후 CS-REGEX-001 정규 표현식(DeepVi classify_question 실제 패턴 재현: 소문자 변환 뒤 대문자 패턴 ROE·PER·GDP 불일치, '변화' 우선순위로 거시 질문이 meta로 감), CS-DATA-001 파일 형식과 인코딩. 공개 56편.
- 이어서: DE-SQL-001 SQL(DeepVi pandas pivot·groupby().first()와 대응, first()의 칸별 혼합을 pandas 3.0.5로 재현), KE-KGB-001 지식 그래프 구축, KE-DES-001 온톨로지 설계(Preflight 도메인 설계 연습, 역량 질문), STAT-CAUSAL-001 인과 추론(심슨의 역설, DiD), AI-FT-001 미세조정·LoRA(STT 미세조정 모델 비교 점검), 6차 개념 6개 추가 후 AI-TREE-001 의사결정나무(DeepVi 재무 지표 판정 기준값 50/100/150 등을 사람 나무로). 공개 62편.
- 사고·개선: CS-DATA-001 예시의 대체 문자(U+FFFD) 때문에 아티팩트 게시가 거부됨 → ◆ 표기로 바꾸고 validate에 U+FFFD 검출 추가(예약 실행 재발 방지).
- 6차 완료: AI-CLUST-001 군집 분석, MATH-MARKOV-001 마르코프 연쇄(이 사이트 gradeCard 상자 규칙 연결), CS-ALG-004 재귀와 분할 정복(detectCycles 재귀 DFS), SE-AUTH-001 인증과 OAuth, DE-DW-001 데이터 웨어하우스. **공개 67편.**
- 7차 개념 5개 추가(예약 실행용): SE-EVENT-001 이벤트 소싱, SE-RULE-001 규칙 엔진과 정책 분리(Preflight 공통 엔진+정책), CS-HASH-001 해시와 파일 지문, STAT-SURV-001 생존 분석, AI-REC-001 추천 시스템. 'LP 쌍대성·민감도'는 OR-OPT-001과 중복이라 제외.
- 이어서 SE-RULE-001 규칙 엔진과 정책 분리(Preflight 공통 엔진+정책, 결정표) 작성. **공개 68편**, 아티팩트 Version 32. 남은 7차 후보 4개(SE-EVENT-001, CS-HASH-001, STAT-SURV-001, AI-REC-001)는 예약 실행이 하루 1편씩.

## 7. 데이터 모델 매핑 (명세 6장)

| 명세 엔터티 | 구현 위치 |
|---|---|
| Concept, ConceptRelation | `content/concepts.json` (canonical_key = `id`, aliases, discipline, tags, planned_article) |
| Article, Source, InterviewQuestion | `content/articles/<ID>.md` 프론트매터 + 본문 12절의 `<details class="qa">` (빌드 시 추출) |
| JobSkillEvidence | 사용자 상태 `evidence[]` (job_id=dedup_key, requirement_type, evidence_text, observed_at, posting_status) |
| LearningProgress | 사용자 상태 `progress[articleId]` (status, bookmarked, last_read_at, notes, review_due_at) |
| LearningSettings | 사용자 상태 `settings` |
| RefreshRun | `content/runs/<YYYY-MM-DD>T<HHMM>.json` (자동화가 기록, 학습 설정 화면에 최근 10건 표시) |
| (역할 가중치) | `content/roles.json` — 명세의 목표 직무 기준 수동 값이며 공고 근거 아님 |

**마이그레이션·롤백**: 사용자 상태는 `v: 1` 스키마이며 `sanitizeState`가 모르는 필드를 버리고 값 범위를 검사한다. 콘텐츠 롤백은 git으로 이전 커밋 빌드를 재배포하면 되고, 학습 상태는 문서 ID 기준이라 영향받지 않는다(삭제된 문서의 상태는 보존되지만 표시되지 않음). 사용자 측 백업은 설정 화면의 내보내기 JSON.

## 8. 파일 구조

```
content/            설명집(md), 개념 그래프, 직무 가중치, 출처 확인 기록
scripts/lib.mjs     파싱·수식 렌더링·검증(공용)
scripts/validate.mjs, build-data.mjs, build.mjs(빌드 후처리), new-article.mjs
src/core.js         순수 로직(검색, 우선순위, 오늘의 읽기, 공고 매칭, IR 지표, 통계 분위수, B-Tree)
src/store.js        저장소 어댑터(계정 서버 / localStorage / memory)
src/viz.js          시각화 5종(레거시) + 3D 지식 지도
src/visualization/  Interactive Knowledge Engine: models(순수 계산), catalog(8 기반·48 유형), schema(빌드 검증), svg, types(렌더러), runtime
schemas/            viz 블록 JSON Schema
docs/               IKE 현황·ADR·카탈로그(자동 생성)·기획 원본(docs/ike)
src/ui/             Curio 화면(React): main.jsx, App.jsx, pages/, Palette.jsx, prefs.js(글꼴·테마), router.js, tokens.css·app.css·content.css
index.html, vite.config.js
scripts/build-data.mjs  public/data/*.json(index·a/<ID>·questions·search) 생성
tests/unit.test.mjs, tests/visualization.test.mjs, tests/e2e.mjs
dist/               빌드 결과(커밋하지 않음)
.github/workflows/pages.yml
```

## 8-1. 커리큘럼 8차 (2026-11-28)

- 개념 17개 추가(총 89개): 수의 표현과 부동소수점, 운영체제와 메모리, 분산 시스템과 일관성, 경우의 수와 조합, 상관과 공분산, 재표본추출과 부트스트랩, 대기행렬 이론, 신경망과 역전파, 과적합과 교차검증, 로지스틱 회귀, 이상 탐지, 데이터프레임과 pandas, 컬럼 저장과 Parquet, 스트림 처리, 워크플로 오케스트레이션, 리눅스와 셸, 클라우드 기초. 선행·관련 관계도 함께 추가.
- 같은 날 직접 작성: STAT-CORR-001, CS-NUM-001, AI-NN-001, AI-VAL-001, DE-PANDAS-001, AI-LOGIT-001, OR-QUEUE-001. 나머지는 예약 실행이 next-candidates 순서로 작성.
- 네트워크 제한으로 직접 열지 못한 출처 URL: scikit-learn 교차검증 문서(AI-VAL-001), pandas 문서 2개(DE-PANDAS-001). 본문에 "일요일 검수에서 확인 필요"로 표시.
- **보류된 결정(사용자 지시 "일단은 학습목차를 늘리는 데 집중")**: 브라우저 SQL·Python 실습(PGlite, Pyodide, CodeMirror)은 보류. 재개 시 먼저 아티팩트 안에서 WASM·Worker 로딩이 되는지 시험 페이지로 확인한다. 판단 근거와 선택지는 2026-11-28 대화 기록 참고: ① 설명집 안 실행 칸 중심, ② 가벼운 SQL 연습장, ③ 실무형 환경은 Colab·Codespaces 같은 외부 도구.

## 8-2. Interactive Knowledge Engine M0~M2 (2026-12-07)

- 사용자 지시: 첨부 패키지(`docs/ike/`) 기준으로 기존 구조를 유지하며 엔진을 증분 구현, M0~M2 실제 구현·검증, 작성 규칙 확장, 모든 결정 문서화.
- 결과 요약: Registry(8 기반·48 유형 카탈로그), JSON Schema(Ajv)+의미 검증+검산, 순수 모델 7개, enabled 유형 7개, 레거시 5종 어댑터, 새 글 3편(ME 기계공학 신설) + MATH-LA-002 적용. 단위 38/38, E2E 56/56. 상세: `docs/IKE_STATUS.md`, 결정: `docs/decisions/ADR-001~005`.
- 새 devDependency: ajv 8.20.0(빌드 검증), axe-core 4.14.1(E2E 접근성). 런타임 번들에는 둘 다 들어가지 않음.
- 작업 브랜치 `feature/interactive-knowledge-engine`. main 병합·Artifact 게시·예약 작업 프롬프트 변경은 사용자 확인 대상(작업 지시서).
- 중요 위험: 단일 HTML 13.87 MB(Artifact 한도 16 MB). 크기 대책이 필요(`docs/IKE_STATUS.md` 5절).
- 메모: 저장소는 현재 GitHub에서 public으로 표시된다(이 문서 앞부분과 예약 작업 프롬프트의 "비공개" 표기와 다름).

### 8-3. 30초 설명 피드백 엔진 변경 (2026-12-09, 브랜치 `feature/feedback-artifact`)

- 배경: 단일 HTML 크기(Artifact 16 MB 한도), 사용자 결정 "학습 내용은 공개되어도 괜찮다", "Gemini 무료 API로".
- 결과: Pages = 학습 + Gemini 피드백(BYOK), 아티팩트 = Claude 피드백(기존). 공통 프롬프트 `src/feedback-prompt.js`, REST 클라이언트 `src/gemini.js`(의존성 추가 없음), 학습 설정에 "AI 피드백(Gemini API)" 절. 결정·근거·미검증: `docs/decisions/ADR-006-feedback-engine.md`.
- 중간 시안(피드백 전용 아티팩트)은 기록이 두 곳으로 나뉘어 폐기했다(커밋 기록에만 남음).
- 사용자 할 일: Google AI Studio에서 키 발급 → Pages 학습 설정에 입력 → "연결 시험". 기존 아티팩트 기록은 내보내기 → Pages 가져오기.
- main 병합, 예약 작업에서 아티팩트 게시 제거는 사용자 확인 대상.

### 8-4. 기본 피드백 엔진: Workers AI (2026-12-09, ADR-007)

- 사용자 결정: 키 입력 없이 사이트에서 피드백. Cloudflare 무료 플랜의 Workers AI(`@cf/google/gemma-4-26b-a4b-it`, 하루 10,000 Neurons, 요금 위험 없음).
- 배포 구성은 8-5(ADR-008)로 바뀜: 별도 Worker·`content/feedback.json` 폐기, 같은 주소의 `/api/feedback`.

### 8-5. 학습 노트 서버: Worker 하나로 페이지 + API + 로그인 + 동기화 (2026-12-09, ADR-008)

- 사용자 요청: "한 번 만들어 놓으면 배포도 자동인 상시 가동 학습 노트, 4단계까지 준비".
- 코드: `worker/src/index.js`(정적 자산 + `/api/me`·`/api/state`·`/api/feedback`, Access JWT 검증, D1), `worker/wrangler.jsonc`, 사이트 `src/server.js`·`src/store.js`(`connectRemote`)·`src/ai-worker.js`.
- 엔진 순서: 아티팩트 Claude → 서버(로그인 회원) → 로그인 안내. 저장: 아티팩트 db → 서버 D1(로그인 시) → localStorage.
- 테스트: `tests/worker.test.mjs`(Node 내장 SQLite로 D1, jose로 실제 RS256 토큰), E2E 서버 흉내 6건.
- 배포 현황(2026-12-10): Worker 이름 `curio`, PC 첫 배포 완료(D1 `ekb-state` 자동 생성·ID 커밋), Workers Builds 연결(root `worker`, main), 계정 workers.dev 하위도메인 변경.
- **2026-12-10 변경(사용자 "일반 웹처럼, 학습 내용은 공개·AI는 로그인 회원만")**: Access는 `/api`만 보호(self-hosted 앱, 이메일 일회용 코드), 사이트에 "로그인 / 가입"·로그아웃·오늘 사용량 표시, 사용자별 하루 AI 30회(`DAILY_LIMIT`), Gemini BYOK 제거(ADR-006 폐기). 상세는 ADR-008 변경 기록.
- **남은 일(사용자)**: `worker/README.md` §3대로 Access 앱(`curio.<하위도메인>.workers.dev/api`) 생성 → 팀 도메인·AUD 태그를 `wrangler.jsonc`에 커밋. 기존 기록 내보내기→가져오기. 배포 후 한국어 피드백 품질 확인.
- **사용자 확인 대상**: 예약 작업에서 아티팩트 게시 단계 제거, GitHub Pages 유지 여부.

### 8-6. 도메인 노트 + 두 에이전트 분담 + 커리큘럼 확장 (2026-12-10)
- 사용자 결정: 공학 설명집은 Claude 예약 작업, 공학 밖 도메인 노트(산업·경제·심리·역사·교양·생활)는 GPT(ChatGPT Plus 예약 작업, PR 제출). 목적은 Claude 사용량 절약과 지식 범위 확장(FDE 목표).
- 구조: 도메인 개념 `content/domain-concepts.json`, 노트 `content/domain/`(track `domain`), 실행 기록 `content/domain-runs/`. 두 작업이 같은 파일을 고치지 않도록 분리. 규칙의 단일 기준은 `guides/`(분야별 가이드 = 분야 라우팅), `AGENTS.md`는 그곳을 가리킨다.
- 검증: 도메인 노트 필수 절(한눈에 보기·핵심 요약·배경과 맥락·확실한 것과 논쟁 중인 것·다른 지식과의 연결·이해 확인), 문항 easy 2 + 일반 2, 폴더·개념·트랙 짝, LIFE 분야 전문가 안내, `related_articles`는 공개 문서만.
- 교차 검수: `content/reviews/RV-*.json`(guides/REVIEWS.md). 상대 영역은 고치지 않고 근거를 붙인 요청만 남기며, 담당이 직접 검증해 accepted/rejected/needs-human으로 처리. `next-candidates`의 `open_reviews`로 확인.
- 화면: 메뉴 "도메인 노트"(분야별 목록·준비 중 주제), 오늘의 읽기에 최근 노트, 노트 ↔ 공학 설명집 양방향 링크, Library 트랙 필터.
- 커리큘럼: INT 7 · OPS 8 · AI 5 · PE 5 · SEC 7 = 32개 개념 추가(FDE 가중치로 우선순위). 겹치던 별칭 정리(DNS는 CS-NET-001 소관이라 새 개념은 TLS와 인증서로, Docker·CI/CD 별칭은 새 개념으로 이동).
- 예시 노트: IND-ERP-001(GPT가 형식을 맞출 기준). PR 확인용 GitHub Actions `check`(build + unit) 추가.

### 8-7. 도메인 노트 품질 하한 (2026-12-11)
- GPT가 올린 첫 노트 12편(PR #1~#7, 사용자 병합)은 형식은 맞지만 공학 설명집 대비 본문 약 1/3, 교재·논문 출처 0, 프로젝트 연결 0이었다(한 실행에 8편을 약 8분에 작성). 사용자 판단: 학습·교양용으로 쓰기 어려운 품질 → GPT 절차를 고쳐 두 에이전트 품질을 맞춘다.
- `scripts/lib.mjs#DOMAIN_QUALITY`: 본문 7,000자, 쉬운 설명 350자, 배경 400자, `### 내 프로젝트에서는` 소절, 출처 3개(교재·논문 1개 이상), 이해 확인 3문항, 읽기 12분. 공학·기초 설명집 92편 실측 기준.
- 기존 12편은 `quality_pending: true`(경고만, 화면에 "보강 예정" 표시). `next-candidates --domain`이 `mode: "upgrade"`로 이들을 먼저 하루 1편씩 보강시키고, 보강이 끝나면 플래그를 지운다. 2026-12-12 이후 작성 노트에는 플래그를 쓸 수 없다.
- `guides/DOMAIN_AUTOMATION.md` 전면 개정: 한 실행 1편, 기준 글 두 편 정독, 절별 작성 지침, 자체 검수 체크리스트, PR 본문에 품질 지표. GPT가 서재 UI(서재·업종·목차 태그)를 추가한 것은 사용자 결정으로 유지(주말 재디자인 예정).

### 8-8. 분야 재편 + 관계 그래프 + 산업 중심 순서 (2026-12-12, 브랜치 `claude/field-graph`)

- 사용자 결정: 공부해 온 분야를 0~100(입문 → 자격 수준 → 전문가 수준)으로 채운다. 산업 노트가 중심이고 학습 노트는 각자 분야에 쌓여 그래프로 연결된다. 순서는 산업 1편 → 학습 1~2편. 출처는 소장 도서로 한정하지 않는다. 항해사·수상레저 제외.
- 분야: IND(허브, 서재 7개) · ACC(재무회계, 원가·관리회계, 세무, 감사, 재무관리) · ECON(미시·거시, 국제경제·무역) · MGT(조직·인사, 마케팅, 전략·기업과 사회) · MED(공중보건, 의료 체계·보건행정, 의학 교양, 의료 데이터) · HUM(역사, 철학·사상, 문학, 심리, 과학 교양). 옛 PSY/HIST/GEN/LIFE 개념은 HUM·MED로 옮기고 계획 ID도 바꿈(공개된 ECON-ACC-001은 링크 유지를 위해 ID 유지).
- 커리큘럼 등록: 재무회계 23개(ACC-FA), 원가·관리회계 15개(ACC-CM), 산업 허브 5개(유통, 은행, SaaS, 공공, 병원). 도메인 개념 64 · 관계 116.
- 검증(`scripts/lib.mjs`): 분야별 `subfields`, 학습 개념 `stage` 필수, `application`은 학습 → 산업(IND)만, 학습 노트 difficulty = 단계, ACC·ECON·MGT·MED 노트는 `실무에서는` 절 + application 관계 필수(보강 대기 노트는 경고), MED는 전문가 상담 안내.
- 순서(`planDomainNext`): 보강 대기 → 산업/학습 교대. `next-candidates --domain`이 `content/domain-runs/*.json`의 `created`로 직전 산업 노트를 찾는다.
- 화면: 학습 분야는 세부 분야 × 단계 사다리(공개 링크·준비 중 표시), 산업은 GPT가 만든 서재 그대로(주말 재디자인 예정). 글 상세에 그래프 기반 "연결된 지식"(먼저 읽을 것 · 다음 단계 · 쓰이는 곳 · 이 현장에서 쓰이는 지식 · 함께 보면 좋은 것 · 공학 설명집 연결). 공학 설명집에는 도메인 쪽 연결만 보임.
- 가이드: `guides/fields/` 재편(accounting-finance, economics, management, medicine-health, humanities, industry), `DOMAIN_AUTOMATION.md` §0-1·§2 모드·실무에서는 절.

### 8-9. Curio 재디자인 (2026-12-12, 브랜치 `claude/redesign`, ADR-009)

- 이름: **Curio · 탐구의 서재**(처음엔 '호기심 저장소', 사용자 결정으로 변경). 슬로건: "호기심에서 이해로, 이해에서 통찰로.". 화면을 React + Vite로 다시 짰다. 메뉴 12개 → 5개(오늘·서재·지도·복습·나), 모바일은 하단 탭.
- 읽기 화면·서재 교과서형 개편(GPT 목업 기준): 목차 | 본문 680px | 여백(이 절의 핵심 용어). 목차는 본문 절 번호(00~14)를 그대로 쓰고 시작하며·원리·실험과 풀이·실무와 복습으로 묶음. 접힌 절은 흐리게, 누르면 그 단계로 펼침. 제목·본문 왼쪽 정렬 일치, 모바일 첫 화면에 본문(108편 측정: 본문 시작 중앙값 1288px → 463px). 책갈피·학습 도구(상태·복습 예약)는 상단 막대로, 학습 정보·읽기 설정은 접힘. 서재는 왼쪽 분야 목록 + 번호 행 목록, 상세 조건은 접힘. 절 번호는 표시만 바뀌고 문항 qid·저장 키는 그대로. 서재 한 줄은 첫 학습 목표, 글 ID는 숨김. 예약 작업 글도 같은 화면 규칙을 따르도록 검증기에 추가: 절 번호 0부터 연속, 첫 목표 15~90자 완결 문장(오류), 목차 묶음 미분류 절 제목(경고). 목차 묶음 규칙은 `src/reader.js` 한 곳(화면·검증 공용). 글쓰기 안내: AUTOMATION.md·guides/DOMAIN_AUTOMATION.md "읽기 화면 규칙".
- 서재 탭별 배치: 전체 = 분야별 색인, 기초 학문 = 선행 깊이 단계(교과서 목차), 실무 기술 = 직무 우선순위 순위표 + 책 없는 개념 표, 기술 동향 = 기준월 타임라인 + 이어 읽기, 도메인 노트 = 산업 서가→업종→목차 행 / 학습 분야 입문·자격·전문가 3열 사다리. 검색어가 있거나 정렬을 바꾸면 평면 목록. 다른 탭에서 고른 분야는 그 탭에 없으면 풀림.
- 다른 화면 검토(같은 날): 문항 목록·지도 분야·나 진행을 상자 대신 얇은 선 행으로, 페이지 제목 크기 통일, 지도 개념 단계를 1부터(서재와 같게), "문항 전체(Interview)" → "문항 전체", 계정 화면 모바일 가로 넘침 수정.
- 방향 정리(2026-12-12, 사용자 지시 "직무도 이젠 필요없고 나 탭도 대부분 쓸모없다"): 직무·채용공고 기능 전부 제거 — Skill Gap 화면, 서재 직무 필터, 공고 매칭(`matchJobText`), 직무 우선순위(`computePriorities`), `content/roles.json`, 글 앞머리 `roles`. 실무 기술 순서는 `core.conceptOrder`(선행 깊이 → 그 개념에 기대는 개념 수)로 바꿨고 홈 오늘의 읽기·서재 실무 기술 탭·`next-candidates.mjs`가 함께 쓴다. 면접 문구 제거: 절 제목 "이해 확인 및 면접 질문" → "이해 확인"(검증은 "이해 확인"으로 시작하면 통과하므로 옛 제목도 통과). '나' 탭은 '설정' 한 화면(계정·매일 읽기·화면)으로 줄임: 진행 통계·히트맵·백업/가져오기/초기화·자동 작성 실행 기록 화면 제거, 시간대는 한국 시간 고정, 글꼴은 본문·코드 두 가지, 홈 서재 보기는 점 격자 하나. 저장 구조(`ekb.state.v1`의 evidence·manualPriority·selected_roles·timezone 등)는 그대로 둔다.
- 오늘(홈) 재구성: 오늘의 읽기 배너 + 이번 주 소식 + 질문하기·최근 답변(+기록 있을 때 내 진도 한 줄). 서재 점 격자는 서재 탭 '전체' 맨 위(서재 한눈에)로 옮김(2026-12-31 사용자 결정으로 삭제: 아래 분야별 목록과 중복). 질문 게시판 `#/ask`·`#/ask/ID`, 상단 메뉴 '질문'.
- 질문 게시판(ADR-011 승인): `POST/GET /api/questions`(로그인, D1 `questions`), 예약 작업용 `GET /feed/questions`(Bearer `QUESTIONS_TOKEN`), 답은 `content/answers/*.json`(`validateAnswers`) → `index.json`의 `answers`·`answeredRefs`. 절차 `AUTOMATION.md` §3-5. **남은 일(사용자)**: Access 설정, `QUESTIONS_TOKEN` 등록(Worker Secret + 예약 작업 환경 자격 증명), `automation.json`의 `questions_feed`, 예약 작업 프롬프트 변경 승인.
- 카드뉴스(ADR-010): `content/news/*.json` → 오늘 화면 첫 구획(오늘의 읽기 배너 옆)에 표지 한 장(이번 주 소식이 둘 이상이면 3초 자동 넘김), 누르면 매거진형 상세 `#/news/ID`, 지난 소식 목록 `#/news`. 예약 작업이 월·수·금에 설명집과 함께 작성(AUTOMATION.md §3-4). 책 표지 그림 제거, 홈 서재 보기는 톱니바퀴 메뉴.
- 홈(같은 날 3차, NAVV6 원칙 v2.0): 서재 = 큰 분류(기초 학문·실무 기술·도메인 지식) → 분야 → 학습 순서 목차. 보기 방식 4가지(점 격자·진도 막대·면적 타일·진도 링)를 설정(`curio.ui.v1`의 `shelfView`)과 홈 전환 버튼에서 고름. 책등 표현은 모두 폐기(세로 제목 잘림). 목차 줄 → 글 표지 화면 전환만 유지. 방향 기록: `docs/PROJECT_DIRECTION.md`.
- 시각 언어: 모노크롬 + 코발트 한 색, 작은 라운드, 얇은 선 구획, 알약 대신 상태 기호(○◐●↻).
- 글: 넓은 화면 3단(목차 | 본문 72ch | 내 학습·연결된 지식), 1024~1279px 2단, 그 아래 1단. 콘텐츠 최대 폭 1440px 가운데 정렬.
- 지도: 분야 지도(진행 고리) + 개념 탐색, 분야별 노선(`#/field/ACC` 등: 세부 분야 = 선, 단계 순 정거장, 다른 분야 연결 = 환승).
- 복습: 오늘 복습 · 문항 전체(Interview) · 주간 복습. 나: 진행(읽은 날 히트맵·분야별 막대) · Skill Gap · 설정(학습 + 화면: 테마·글자 크기·줄 간격·자리별 글꼴 4곳) · 계정·백업·자동 작성 기록.
- `/` 또는 Ctrl/⌘+K: 검색 팔레트. 예전 주소(`#a-ID` 등)는 새 주소로 바뀐다.
- 학습 기록 스키마·저장 키(`ekb.state.v1`) 변경 없음. 화면 설정은 `curio.ui.v1`.
- 검증: unit 62 통과, e2e 74 통과(주요 화면 axe 밝게·어둡게 위반 0, 외부 요청 0건, 모바일 390·320px 넘침 없음).
- 남은 일: 예약 작업 프롬프트의 아티팩트 게시 문구 정리(사용자 승인 필요), main 병합(사용자 확인).

## 9. 다음 우선순위 제안

1. 출처 링크 확인(§5) — 정확성 기준 충족에 필요
2. 설명집 추가: 계획 개념 30개는 모두 공개됨. 2차 커리큘럼 11개는 next-candidates 순서(선행 구멍 → 트랙 균형 → 선행이 갖춰진 후보)로 예약 실행이 하루 1편씩 작성
3. 첫 예약 실행 결과 확인 후 작성 기준·분량 조정(§6)
4. 실기기·다른 브라우저에서 3D 확인, 접근성 도구 감사
