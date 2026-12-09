# Engineering Knowledge Base

기초 학문(Foundations)과 실무 기술(Engineering)을 매일 읽는 공학 설명집 라이브러리. 코딩 과제 없이 설명집·수식·시각화·이해 확인 문항으로 학습한다.

## 명령

```bash
npm install          # katex, marked, three(테스트용 로컬 사본)
npm run validate     # 콘텐츠 검증 게이트
npm run build        # 검증 + dist/index.html, dist/artifact.html 생성
npm run test         # 빌드 + 단위 + 브라우저 E2E
npm run new -- CS-ALG-001 algorithms-data-structures foundations   # 초안 생성(중복이면 거부)
npm run catalog      # 시각화 카탈로그 문서(docs/VISUALIZATION_CATALOG.md) 갱신
```

## 인터랙티브 시각화 엔진

설명집 안의 ```` ```viz ```` JSON 블록을 등록된 순수 계산 모델과 SVG 렌더러로 그린다(변수 슬라이더, 계산 결과, 그래프, 가정·한계, 정적 대체). 작성 규칙은 [AUTOMATION.md](AUTOMATION.md) §3-3, 구현 현황은 [docs/IKE_STATUS.md](docs/IKE_STATUS.md), 결정 기록은 `docs/decisions/`.

## 배포

- **GitHub Pages**: 저장소에 푸시하고 Settings → Pages → Source를 "GitHub Actions"로 지정하면 `.github/workflows/pages.yml`이 `dist/`를 배포한다.
- **GitHub Pages의 AI 피드백**: 기본은 키 없는 피드백 Worker(Cloudflare Workers AI, `worker/README.md`로 배포 후 `content/feedback.json`에 주소 입력, ADR-007). 선택으로 학습 설정에 본인 Gemini API 키를 넣으면 그 브라우저에서는 Gemini가 평가한다(ADR-006).
- **Claude 아티팩트**: `dist/artifact.html`을 `db`, `user` 기능과 함께 게시한다(학습 상태가 계정에 저장됨). 아티팩트 안에서는 Claude가 피드백한다.

자세한 결정 사항·검증 결과·미완료 항목은 [HANDOFF.md](HANDOFF.md) 참고.
