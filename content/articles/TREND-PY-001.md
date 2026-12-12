---json
{
  "id": "TREND-PY-001",
  "concept": "file-formats-encoding",
  "scope": "python-3-15",
  "track": "trends",
  "title": "Python 3.15: 무엇이 바뀌었나",
  "title_en": "Python 3.15: What Changed",
  "difficulty": "입문",
  "depth": ["L1", "L2"],
  "reading_minutes": 13,
  "objectives": [
    "Python 3.15(2026-10-09 출시)의 지원 일정과, 기준일 현재 최신 수정판(3.15.3, 2026-12-08)을 말할 수 있다.",
    "가장 영향이 큰 변화인 'UTF-8 기본 인코딩'이 어떤 코드에서 무엇을 바꾸는지, 한글 파일 예로 설명할 수 있다.",
    "지연 import(lazy), frozendict, 새 프로파일러, JIT 개선을 '누가 신경 써야 하는가' 관점으로 나눠 말하고, 업그레이드 점검 항목을 정리할 수 있다."
  ],
  "prerequisites": ["파일 형식과 문자 인코딩(CS-DATA-001)", "배포와 환경 분리(OPS-DEPLOY-001)"],
  "tags": ["기술 동향", "Python", "런타임", "릴리스", "UTF-8", "인코딩"],
  "related_articles": ["CS-DATA-001", "OPS-DEPLOY-001", "SE-TEST-001", "CS-HASH-001", "CS-OS-001", "OPS-OBS-001"],
  "as_of": "2026-12-12",
  "valid_until": "2027-03-12",
  "status": "published",
  "version": 2,
  "created_at": "2026-12-12",
  "updated_at": "2026-12-13",
  "verified_at": "2026-12-12",
  "sources": [
    { "title": "Python Software Foundation. What's new in Python 3.15 (CPython 3.15 브랜치 문서 원문, 편집 Hugo van Kemenade)", "url": "https://raw.githubusercontent.com/python/cpython/3.15/Doc/whatsnew/3.15.rst", "source_type": "official-doc" },
    { "title": "PEP 790 – Python 3.15 Release Schedule (Hugo van Kemenade)", "url": "https://raw.githubusercontent.com/python/peps/main/peps/pep-0790.rst", "source_type": "official-doc" },
    { "title": "PEP 686 – Make UTF-8 mode default (Inada Naoki, Final, Python 3.15)", "url": "https://raw.githubusercontent.com/python/peps/main/peps/pep-0686.rst", "source_type": "official-doc" },
    { "title": "PEP 597 – Add optional EncodingWarning (Inada Naoki, Python 3.10)", "url": "https://raw.githubusercontent.com/python/peps/main/peps/pep-0597.rst", "source_type": "official-doc" },
    { "title": "PEP 810 – Explicit lazy imports", "url": "https://raw.githubusercontent.com/python/peps/main/peps/pep-0810.rst", "source_type": "official-doc" },
    { "title": "PEP 619 – Python 3.10 Release Schedule (3.10 지원 종료 2026-10-01)", "url": "https://raw.githubusercontent.com/python/peps/main/peps/pep-0619.rst", "source_type": "official-doc" }
  ]
}
---

## 0. 한눈에 보기 (입문)

### 한 줄 요약
2026년 10월 9일 Python 3.15가 나왔다. 가장 크게 체감될 변화는 **"따로 말하지 않으면 글자를 UTF-8로 읽고 쓴다"**는 기본값 변경이고, 그 밖에 **필요할 때만 불러오는 import(lazy)**, **고칠 수 없는 사전(frozendict)**, **새 성능 측정 도구(프로파일러)**, **실험용 JIT 개선**(JIT: 실행 중에 자주 도는 코드를 컴퓨터가 바로 실행하는 기계어로 바꿔 빠르게 하는 장치)이 들어왔다.

### 쉬운 설명
Python은 DeepVi 스택에 있는 언어다(백엔드 FastAPI와 Streamlit 화면. 백엔드는 화면 뒤에서 데이터를 처리하는 서버다). 1년에 한 번 큰 버전이 나오고, 이번이 3.15다.

- **글자 약속을 하나로 통일:** 컴퓨터는 글자를 숫자(바이트)로 저장하는데, "어떤 숫자가 어떤 글자인지"의 약속을 **인코딩(encoding)**이라고 한다(CS-DATA-001). 지금까지 Python은 파일을 열 때 인코딩을 따로 적지 않으면 **컴퓨터 설정(로캘, locale)**에 따랐다. 그래서 같은 코드가 리눅스 서버에서는 UTF-8로, 한국어 윈도 PC에서는 다른 약속(예: CP949)으로 파일을 읽을 수 있었다. 3.15부터는 어디서든 UTF-8(전 세계 글자를 담을 수 있어 가장 널리 쓰이는 약속)이 기본이다. 비유하면, 지사마다 다른 양식으로 쓰던 장부를 본사 양식 하나로 통일한 것이다. 대신 옛 양식(CP949)으로 쓴 장부를 "양식 표시 없이" 읽던 코드는 이제 글자가 깨지거나 오류가 날 수 있다.
- **필요할 때만 불러오기:** 프로그램이 시작할 때 쓰지도 않을 도구까지 모두 불러오면 시작이 느리다. `lazy import`라고 적으면 그 도구를 **실제로 처음 쓰는 순간**에 불러온다. 식당이 모든 메뉴 재료를 아침에 다 손질하지 않고 주문이 들어온 메뉴만 손질하는 것과 같다.
- **고칠 수 없는 사전:** 설정값처럼 "만든 뒤에는 바뀌면 안 되는" 이름-값 묶음을 담는 `frozendict`가 생겼다.
- **어디가 느린지 재는 도구:** 실행 중인 프로그램을 멈추지 않고 "지금 어느 함수에 있나"를 아주 자주 엿봐서 느린 곳을 찾는 도구(샘플링 프로파일러, 이름 Tachyon)가 표준에 들어왔다.

### 내 프로젝트에서는
- **DeepVi:** 스택에 Python·FastAPI·Streamlit이 있고, 매일 기업 뉴스를 수집해 PostgreSQL과 Pinecone(벡터 검색용 데이터베이스)에 저장했다(README·저장소 기재). 한국어 뉴스와 재무 자료를 파일로 읽고 쓰는 코드에 `encoding`을 적지 않은 곳이 있다면, 3.15로 올릴 때 결과가 달라질 수 있는 바로 그 지점이다. 다만 DeepVi가 어떤 Python 버전과 운영체제에서 돌았는지, 파일 읽기 코드에 인코딩을 적었는지는 **기록 없음**이라 점검 질문으로 남긴다(5절).
- **STT 평가:** 한국어 정답 텍스트를 특수 태그·구두점 제거와 정규화로 전처리했다(포트폴리오 기재). 평가 스크립트의 언어·버전은 기록 없음이지만, 한국어 텍스트 파일을 읽어 WER·CER(단어·글자 오류율)을 계산하는 흐름은 인코딩 기본값이 결과에 영향을 줄 수 있는 전형적인 경우다.
- **Preflight:** Node.js·TypeScript 프로젝트라 Python 3.15와 직접 관련은 없다(기록 없음). 다만 "입력 파일의 형식을 가정하지 말고 명시하라"는 교훈은 비표준 엑셀 파일을 보정하는 Preflight의 정규화 모듈에도 똑같이 적용된다(CS-DATA-001).

### 먼저 알면 좋은 것
- 파일 형식과 문자 인코딩(CS-DATA-001): UTF-8, CP949, 한글이 깨지는 이유
- 배포와 환경 분리(OPS-DEPLOY-001): 런타임 버전을 개발에서 먼저 올리고 시험하는 순서

### 쉬운 확인 질문

<details class="qa" data-type="easy"><summary>Q1. Python 3.15에서 `open('memo.txt')`처럼 인코딩을 적지 않고 파일을 열면 어떤 인코딩으로 읽는가?</summary>

**정답.** 운영체제·로캘 설정과 상관없이 UTF-8로 읽는다.

**해설.** 3.14까지는 로캘 설정을 따랐다. 3.15는 PEP 686에 따라 "UTF-8 모드"가 기본으로 켜진다. 예전 동작이 필요하면 환경 변수 `PYTHONUTF8=0`이나 `-X utf8=0` 옵션으로 끌 수 있다. 가장 안전한 방법은 언제나 `encoding='utf-8'`처럼 직접 적는 것이다.

</details>

<details class="qa" data-type="easy"><summary>Q2. `lazy import json`이라고 쓰면 json 모듈은 언제 실제로 불러와지는가?</summary>

**정답.** 프로그램이 `json`이라는 이름을 처음 사용하는 순간(예: `json.loads(...)`를 처음 부를 때).

**해설.** 그 전까지는 가벼운 대리 객체(proxy)만 있다. 그래서 그 실행에서 json을 한 번도 쓰지 않으면 불러오는 시간이 아예 들지 않는다. 대신 모듈이 없을 때 나는 오류도 처음 쓰는 순간에 난다.

</details>

## 1. 핵심 요약

- **출시:** Python 3.15.0 최종판 2026-10-09(PEP 790). 이후 수정판 3.15.1(2026-10-21), 3.15.2(2026-10-26), 3.15.3(2026-12-08)이 나왔다. 다음 수정판 3.15.4는 2027-02-02 예정이다.
- **지원 기간:** 약 2개월마다 버그 수정판을 2년 동안 내고(마지막 정기 수정판 3.15.14는 2028-10-03 예정), 그 뒤 소스 형태의 보안 수정만 2031년 10월 무렵까지 낸다(PEP 790). 참고로 **Python 3.10은 2026-10-01에 지원이 끝났다**(PEP 619).
- **UTF-8 기본(PEP 686):** 인코딩을 적지 않은 파일·표준 입출력·파이프가 UTF-8을 쓴다. PEP는 "유닉스 계열은 대부분 이미 UTF-8 로캘이라 주로 **윈도 사용자**가 영향을 받는다"고 적고 있다.
- **지연 import(PEP 810):** `lazy import`, `lazy from ... import` 문법. 모듈 맨 위(모듈 범위)에서만 쓸 수 있고, 함수·클래스 안이나 `try` 블록 안에서는 문법 오류다. `-X lazy_imports`·`PYTHON_LAZY_IMPORTS`로 전체에 적용할 수도 있다.
- **새 내장 타입:** `frozendict`(PEP 814, 바꿀 수 없는 사전), `sentinel`(PEP 661, "값 없음"을 나타내는 고유한 표시 값).
- **도구:** `profiling` 패키지(PEP 799) — `profiling.tracing`(기존 cProfile 위치 이동, `cProfile` 이름은 계속 사용 가능)과 새 샘플링 프로파일러 `profiling.sampling`(Tachyon). 옛 `profile` 모듈은 폐기 예정이며 3.17에서 제거된다.
- **성능:** 실험용 JIT 컴파일러 개선. CPython 문서가 인용한 pyperformance 결과로 x86-64 리눅스에서 기하평균 7~8%, AArch64 macOS에서 11~12% 빨라졌다(벤치마크별로 약 15% 느려짐부터 100% 넘게 빨라짐까지 편차가 크다). 공식 윈도 64비트 배포판은 tail-calling 인터프리터를 쓴다.
- **기타:** 컴프리헨션 안의 `*`·`**` 풀기(PEP 798), 프리스레딩 빌드용 안정 ABI(`abi3t`, PEP 803 — C 확장 제작자 대상), 오류 메시지·명령줄 출력 색상 개선.

## 2. 무엇이 바뀌었나

| 변화 | 무엇이 좋아지나 / 무엇을 조심하나 | 누가 신경 쓰나 |
|---|---|---|
| UTF-8 기본 인코딩 | 운영체제와 상관없이 같은 결과. 대신 로캘 인코딩(CP949 등) 파일을 인코딩 없이 읽던 코드는 오류·글자 깨짐 가능 | 윈도에서 한국어 파일을 다루는 스크립트, 오래된 CSV를 읽는 수집기 |
| `lazy import` | 시작 시간 단축(쓰는 모듈만 불러옴) | 명령줄 도구, 서버 시작이 느린 앱 |
| `frozendict` | 해시 가능(키·값이 모두 해시 가능할 때) → 집합 원소·캐시 키로 사용 가능 | 설정·캐시를 다루는 코드 |
| `sentinel` | `None`도 정상 값일 때 "값 없음"을 따로 표시 | 라이브러리 작성자 |
| `profiling.sampling`(Tachyon) | 실행 중인 프로세스를 코드 수정·재시작 없이 측정 | 운영 중 느려진 서버를 조사하는 사람 |
| JIT 개선(실험적) | 일부 코드에서 속도 향상. 기본 사용 여부와 켜는 방법은 빌드·플랫폼별 문서 확인 필요 | 순수 Python 계산이 많은 코드 |
| 컴프리헨션 `*` 풀기 | `[*L for L in lists]`로 중첩 리스트 펼치기 | 개발자 |
| `abi3t` | 프리스레딩 빌드에서도 한 번 빌드한 C 확장 사용 | 네이티브 확장 제작자 |
| 포팅 주의 항목 | `sqlite3.connect`는 첫 인자 외 모두 키워드 전용, `base64.urlsafe_b64decode`는 패딩 없이도 해독, `profile` 폐기 등 | 업그레이드를 준비하는 팀 |

(모든 항목은 CPython 3.15 브랜치의 What's New 원문과 각 PEP에서 확인한 내용이다.)

## 3. 기초 설명집과의 연결

- **UTF-8 기본 → 문자 인코딩(CS-DATA-001):** 같은 글자도 약속에 따라 바이트 수가 다르다. 손으로 세어 보자. 한글 한 글자는 UTF-8에서 3바이트, CP949에서 2바이트이고, 영문자·공백은 둘 다 1바이트다. 그래서 `"가나다 abc"`는
  - UTF-8: $3 \times 3 + 1 + 3 = 13$바이트
  - CP949: $3 \times 2 + 1 + 3 = 10$바이트
  
  "한글" 두 글자는 UTF-8로 `ED 95 9C EA B8 80`(6바이트), CP949로 `C7 D1 B1 DB`(4바이트)다. CP949로 저장된 파일을 UTF-8로 읽으면 첫 바이트 `C7` 뒤에 UTF-8 규칙에 맞지 않는 바이트가 와서 `UnicodeDecodeError`가 난다(이 실행에서 Python으로 직접 확인). 3.15로 올리면 이 일이 "인코딩을 적지 않은 코드"에서 새로 생길 수 있다는 것이 핵심이다.
- **변화 찾기 → 회귀 시험(SE-TEST-001):** 어느 코드가 영향을 받는지 사람이 다 찾기는 어렵다. PEP 686은 ① 먼저 UTF-8 모드를 끄고(`PYTHONUTF8=0`) ② `EncodingWarning`(Python 3.10부터, `-X warn_default_encoding` 또는 `PYTHONWARNDEFAULTENCODING`으로 켬)으로 인코딩을 안 적은 곳을 모두 찾아 `encoding="utf-8"`이나 `encoding="locale"`을 적고 ③ UTF-8 모드로 시험하라고 안내한다. "경고로 찾고, 고치고, 시험한다"는 회귀 시험의 정석이다.
- **버전 올리기 → 배포(OPS-DEPLOY-001):** 3.15.0의 수정(gh-83065)이 "여러 스레드가 동시에 처음 `import 패키지.하위모듈`을 할 때 교착(deadlock) 위험"이라는 새 문제(회귀)를 만들었고, 3.15.2에서 고쳐졌다(What's New "Notable changes in 3.15.2"). 큰 버전은 첫 수정판 몇 개가 나온 뒤 올리고, 개발 서버에서 먼저 시험한다는 원칙의 실제 사례다.
- **frozendict → 해시(CS-HASH-001):** 바뀔 수 있는 `dict`는 해시값을 가질 수 없어 집합 원소나 다른 사전의 키가 될 수 없다. `frozendict`는 바뀌지 않으므로 해시를 계산할 수 있다. 공식 예에서 `frozendict(x=1, y=2)`와 `frozendict(y=2, x=1)`은 넣은 순서가 달라도 같다고 비교되고 해시값도 같다. "같은 내용이면 같은 해시"라는 해시 함수의 기본 성질 그대로다.
- **샘플링 프로파일러 → 관측성(OPS-OBS-001):** 모든 함수 호출을 기록하는 방식(tracing)은 정확하지만 프로그램을 느리게 만든다. 샘플링은 일정 간격으로 "지금 어디 있나"만 본다. 예를 들어 1초에 1,000번 엿봐서 그중 300번이 함수 A였다면 A가 시간의 약 $300 / 1000 = 30\%$를 쓴다고 추정한다. 통계적 추정이라 아주 짧은 함수는 놓칠 수 있다.
- **프리스레딩 → 동시성(CS-OS-001):** GIL(한 번에 한 스레드만 Python 코드를 실행하게 하는 잠금)이 없는 "프리스레딩 빌드"는 여전히 별도 빌드다. 3.15에서는 공식 macOS 설치판이 프리스레딩 지원을 기본으로 함께 설치하고, C 확장이 이 빌드에서도 돌 수 있게 `abi3t`가 생겼다.

## 4. 직접 해보기

지연 import로 시작 시간이 얼마나 줄어드는지 단순한 모델로 계산해 봅니다. 모듈 4개의 불러오기 시간(120·80·50·30ms)은 **설명을 위한 가정값**이며 실제 측정값이 아닙니다. 대리 객체를 만드는 아주 작은 비용은 0으로 가정합니다. "이번 실행에서 실제로 쓰는 모듈 수"를 바꿔 보세요.

- 모두 즉시 import: 항상 $120 + 80 + 50 + 30 = 280$ms
- 지연 import, 첫 번째 모듈만 사용: $120$ms → 절약 $280 - 120 = 160$ms
- 두 개 사용: $120 + 80 = 200$ms → 절약 $80$ms
- 네 개 모두 사용: $280$ms → 절약 $0$ms (결국 다 불러오므로 이득 없음)

```runjs
// @title 지연 import: 쓰는 모듈만 불러오면 시작 시간이 얼마나 줄까
// @label 지연 import로 절약한 시작 시간(ms)
// @param used | 이번 실행에서 실제로 쓰는 모듈 수(앞에서부터) | 0 | 4 | 1 | 1
// @expect used=1 => 160
// @expect used=0 => 280
// @expect used=2 => 80
// @expect used=4 => 0
const modules = [
  ['분석 라이브러리', 120],
  ['그래프', 80],
  ['PDF 내보내기', 50],
  ['메일 발송', 30],
]; // 불러오기 시간(ms)은 설명용 가정값
const eager = modules.reduce((s, m) => s + m[1], 0);
const lazy = modules.slice(0, used).reduce((s, m) => s + m[1], 0);
table(modules.map((m, i) => [m[0], m[1], i < used ? '사용 → 불러옴' : '안 씀 → 안 불러옴']), ['모듈', '불러오기(ms)', '지연 import에서']);
log('모두 즉시 import:', eager, 'ms / 지연 import:', lazy, 'ms');
bars(['즉시 import', '지연 import'], [eager, lazy]);
result(eager - lazy);
```

## 5. 내 프로젝트와의 연결

아래 사실은 포트폴리오·저장소 원문(`content/profile.json`)에서 옮긴 것이다. 세 프로젝트 모두 Python 버전과 실행 운영체제는 기록이 없다.

- **DeepVi — 한국어 데이터와 인코딩:** 재무·주가·뉴스·ESG·거시지표를 수집해 PostgreSQL에 저장하고, 뉴스는 multilingual-e5-large로 임베딩해 Pinecone에 넣었다. 점검 질문: 수집·적재 코드에서 파일을 열 때 `encoding`을 모두 적었는가? 외부에서 받은 CSV 중 CP949(윈도 엑셀 기본 저장 형식에서 흔함, CS-DATA-001)로 된 것이 있는가? 있다면 3.15에서는 `encoding='cp949'`(또는 `'locale'`)를 명시해야 이전과 같은 결과가 나온다.
- **DeepVi — 시작 시간:** Streamlit 화면(pages/stream.py)은 LangChain과 임베딩 모델(HuggingFaceEmbeddings, multilingual-e5-large) 같은 무거운 라이브러리를 불러온다(저장소 기재). FastAPI 서버가 무엇을 불러오는지는 기록 없음. 일부 화면·경로에서만 쓰는 라이브러리를 `lazy import`로 바꾸면 시작이 빨라질 수 있다. 다만 실제 효과는 직접 재야 하며, 이 라이브러리들이 3.15를 지원하는지는 각 라이브러리의 문서를 확인해야 한다(확인 필요).
- **STT 평가 — 텍스트 정규화:** KsponSpeech 정답 텍스트를 정규화한 뒤 WER·CER을 계산했다. 점검 질문: 정답 파일과 모델 출력 파일을 같은 인코딩으로 읽었는가? 인코딩이 어긋나 일부 줄이 깨지면 오류율이 실제보다 높게 나올 수 있다. 평가 환경을 올릴 때는 같은 데이터로 이전 버전과 WER·CER이 똑같이 나오는지부터 비교한다(회귀 시험, SE-TEST-001).
- **Preflight — 해당 없음:** Node.js 기반이라 직접 관련은 없다. 다만 비표준 xlsx를 보정하는 정규화 모듈을 만든 경험(기재)은 "입력 파일의 형식·인코딩을 가정하지 말고 명시적으로 확인한다"는 이 브리프의 교훈과 같은 방향이다.

## 6. 한계·확인 필요

- **기준일 2026-12-12.** CPython 3.15 브랜치의 What's New 원문과 PEP 문서를 직접 열어 작성했다. python.org·docs.python.org는 이번 실행 환경에서 접속할 수 없어, 같은 내용의 원본 파일(GitHub의 CPython·PEP 저장소)을 출처로 썼다.
- **성능 수치:** JIT 7~8%·11~12%와 윈도 tail-calling 15~20%는 What's New가 인용한 pyperformance 측정 결과다(JIT는 doesjitgobrrr.com의 2026-09-25 실행 결과 링크, 윈도는 faster-cpython 저장소의 AMD Ryzen 7 5800X·Visual Studio 18.1.1 결과). 측정 주체의 세부는 링크된 원자료에서 확인 필요. 내 코드에서의 효과는 다를 수 있고, JIT를 기본으로 쓰는지·켜는 방법은 빌드·플랫폼별 문서를 확인해야 한다(확인 필요).
- **외부 라이브러리 지원:** pandas, LangChain, FastAPI, NeMo 등 의존 라이브러리가 3.15용 배포판(휠)을 냈는지는 각 프로젝트 문서에서 확인해야 한다(확인 필요). 특히 C 확장을 포함한 라이브러리는 안정 ABI(abi3)로 만든 것이 아니면 대개 새 버전용 빌드가 필요하다.
- **UTF-8 기본의 범위:** 이 변경은 `encoding`을 적지 않은 경우에만 해당한다. 표준 입출력·파이프의 세부 동작과 윈도 콘솔에서의 표시는 PEP 540·686과 공식 문서를 확인한다.
- **What's New 원문의 미래 항목:** 3.15 브랜치 문서에는 아직 나오지 않은 3.15.4의 예정 변경도 적혀 있다. 이 브리프는 출시된 판(3.15.0~3.15.3)의 내용만 다뤘다.

## 7. 이해 확인

<details class="qa" data-type="concept"><summary>Q1. PEP 686이 UTF-8 기본화의 영향을 "주로 윈도 사용자"라고 보는 이유는?</summary>

**정답.** 대부분의 유닉스 계열(리눅스·macOS)은 이미 UTF-8 로캘을 쓰고, C·POSIX 로캘에서는 Python이 원래 UTF-8 모드를 켰기 때문에 기본값이 바뀌어도 결과가 같다. 윈도는 로캘 인코딩이 UTF-8이 아닌 경우가 많아(한국어 윈도의 CP949 등) 인코딩을 적지 않은 코드의 동작이 달라진다.

**해설.** 같은 바이트를 다른 약속으로 읽으면 오류나 글자 깨짐이 생긴다(3절의 `C7 D1 B1 DB` 예). PEP는 이 변화가 `UnicodeError`, 글자 깨짐, 심지어 조용한 데이터 손상을 일으킬 수 있으니 널리 알려야 한다고 적었다.

</details>

<details class="qa" data-type="applied"><summary>Q2. 윈도에서 돌던 수집 스크립트가 CP949 CSV를 `open('data.csv')`로 읽고 있었다. 3.15로 올리기 전에 할 일을 순서대로 말하라.</summary>

**정답.** ① 3.15 이전 버전에서 `-X warn_default_encoding`(또는 `PYTHONWARNDEFAULTENCODING`)을 켜고 시험을 돌려 인코딩을 적지 않은 곳을 모두 찾는다. ② CP949 파일은 `encoding='cp949'`, UTF-8 파일은 `encoding='utf-8'`을 명시한다(현재 로캘을 의도한 경우 `encoding='locale'`). ③ 3.15에서 같은 입력으로 결과가 같은지 회귀 시험을 한다. 급하면 임시로 `PYTHONUTF8=0`으로 예전 동작을 유지할 수 있다.

**해설.** PEP 686의 안내와 같다. 임시 방법(`PYTHONUTF8=0`)은 문제를 미루는 것이므로, 명시적 인코딩으로 고치는 것이 근본 해결이다.

</details>

<details class="qa" data-type="concept"><summary>Q3. 지연 import를 쓰면 언제나 프로그램 전체가 빨라지는가?</summary>

**정답.** 아니다. 시작 시점에 불러오는 비용을 "처음 쓰는 순간"으로 옮길 뿐이다. 그 실행에서 결국 모든 모듈을 쓰면 총 불러오기 시간은 같고(4절에서 네 개 모두 쓰면 절약 0ms), 첫 사용 시점에 지연이 생긴다.

**해설.** 이득은 "많이 import하지만 실행마다 일부만 쓰는" 프로그램에서 크다. 또 모듈이 없을 때의 오류가 시작이 아니라 첫 사용 때 나므로, 시험이 그 경로를 실제로 지나가게 해야 문제를 놓치지 않는다.

</details>

<details class="qa" data-type="judgment"><summary>Q4. 운영 중인 Python 서비스(현재 3.12)를 3.15로 올릴지 판단하려 한다. 무엇을 확인하겠는가?</summary>

**정답.** 현재 버전의 지원 종료 일정, 의존 라이브러리의 3.15 지원(특히 C 확장 휠), What's New의 "Porting to Python 3.15"·제거 항목, 인코딩을 적지 않은 파일 입출력(UTF-8 기본), 개발 환경에서의 전체 시험과 성능 비교, 되돌릴 방법을 확인한다. 3.15.0 직후보다 수정판이 몇 개 나온 뒤(예: 3.15.2에서 고친 import 교착 회귀처럼) 올리는 선택도 합리적이다.

**해설.** 새 기능의 이점과 업그레이드 위험을 함께 보는 판단이다(OPS-DEPLOY-001, SE-TEST-001). 3.12의 지원 종료 시점은 해당 PEP(3.12 일정)에서 확인한다.

</details>

## 8. 선행·후속 학습

- 선행: 파일 형식과 문자 인코딩(CS-DATA-001), 배포와 환경 분리(OPS-DEPLOY-001)
- 함께 보기: 소프트웨어 테스트와 유지보수(SE-TEST-001), 해시 함수와 무결성(CS-HASH-001), 프로세스·스레드·동시성(CS-OS-001), 로깅·모니터링·관측성(OPS-OBS-001), Node.js 26 LTS 브리프(TREND-RT-001)
- 더 나아가기: What's New in Python 3.15 전체, PEP 686·810·814·799, 프리스레딩(GIL 없는) Python

## 9. 참고 자료

출처는 아래 패널에 있다. 모든 기능 설명과 날짜는 2026-12-12에 CPython 3.15 브랜치의 What's New 원문과 PEP 790·686·597·810·619 원문을 직접 열어(HTTP 200) 확인했다. 3절의 바이트 값과 `UnicodeDecodeError`는 이번 실행에서 Python으로 직접 확인했다. 4절 실행 블록의 모듈 불러오기 시간은 설명용 가정값이며 측정값이 아니다. 이 브리프는 2027-03-12까지 유효하며, 이후에는 최신 문서로 다시 확인해야 한다.
