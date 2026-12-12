# Curio · 탐구의 서재

> 호기심에서 이해로, 이해에서 통찰로.

기초 학문(Foundations)·실무 기술(Engineering)·도메인 지식을 서재처럼 꺼내 읽는 지식 저장소(저장소 이름: engineering-knowledge-base). 코딩 과제 없이 설명집·수식·시각화·이해 확인 문항으로 학습한다.

## 명령

```bash
npm install          # react, vite, katex, marked, three, 글꼴 패키지
npm run validate     # 콘텐츠 검증 게이트
npm run build        # 검증 + public/data/*.json + vite build → dist/
npm run dev          # 로컬 개발 서버(vite)
npm run test         # 빌드 + 단위 + 브라우저 E2E
npm run new -- CS-ALG-001 algorithms-data-structures foundations   # 초안 생성(중복이면 거부)
npm run catalog      # 시각화 카탈로그 문서(docs/VISUALIZATION_CATALOG.md) 갱신
```

## 인터랙티브 시각화 엔진

설명집 안의 ```` ```viz ```` JSON 블록을 등록된 순수 계산 모델과 SVG 렌더러로 그린다(변수 슬라이더, 계산 결과, 그래프, 가정·한계, 정적 대체). 작성 규칙은 [AUTOMATION.md](AUTOMATION.md) §3-3, 구현 현황은 [docs/IKE_STATUS.md](docs/IKE_STATUS.md), 결정 기록은 `docs/decisions/`.

## 배포

- **GitHub Pages**: 저장소에 푸시하고 Settings → Pages → Source를 "GitHub Actions"로 지정하면 `.github/workflows/pages.yml`이 `dist/`를 배포한다.
- **학습 노트 서버(Cloudflare 무료 플랜, 권장)**: `worker/` Worker 하나가 학습 페이지와 API를 제공한다. 학습 내용은 공개, AI 피드백(Workers AI)과 기기 간 기록 동기화(D1)는 이메일 일회용 코드로 가입·로그인한 회원 전용(Cloudflare Access, `/api`만 보호). GitHub 푸시 시 자동 배포. 절차는 [worker/README.md](worker/README.md), 결정은 ADR-007·008.
- Claude 아티팩트 판은 2026-12-12 제거했다(ADR-009).

자세한 결정 사항·검증 결과·미완료 항목은 [HANDOFF.md](HANDOFF.md) 참고.
