# ADR-004: 테스트·개발 도구 — axe-core(테스트 전용) 도입, 기존 Playwright 유지, MCP 가용성 기록

- 날짜: 2026-12-07 · 상태: 채택

## 도입한 것

| 도구 | 버전·라이선스 | 용도 | 근거 |
|---|---|---|---|
| axe-core | 4.14.1 (2026-11-16 배포), MPL-2.0 | E2E에서 `.ivz` 블록에 접근성 자동 검사(critical/serious 0 게이트) | 기획안 9장 접근성 기준. devDependency이며 배포 HTML에 포함되지 않음(MPL 파일 재배포 없음). 음성 대조: 라벨 없는 입력·대비 부족·대체 텍스트 없는 SVG를 넣은 페이지에서 `label`·`color-contrast`·`svg-img-alt` 위반을 실제로 검출함을 확인 |
| Ajv | ADR-002 참고 | | |

## 유지한 것

- Playwright: 컨테이너에 사전 설치된 Chromium·Playwright를 그대로 사용(`require('playwright')`). `package.json`에는 명시 의존성이 없다(기존 상태). 다른 버전을 설치하면 사전 설치 브라우저를 찾지 못하므로 추가 설치하지 않았다.
- Node 내장 `node --test`(단위), 기존 `tests/e2e.mjs`(E2E).

## 이 세션에서 확인한 MCP·플러그인 가용성 (2026-12-07)

| 도구 | 상태 | 대응 |
|---|---|---|
| Context7 | 이 세션의 도구 목록에 없음(ToolSearch로 확인) | 버전별 API는 설치된 패키지 소스·`npm view` 메타데이터로 확인 |
| GitHub MCP(plugin:engineering:github) | 연결 실패(프록시 403) | git CLI·`gh api`(REST)로 저장소 메타데이터 확인. GraphQL은 이 환경에서 차단 |
| Playwright MCP / 공식 Playwright skill | 미설치 | 로컬 Playwright 라이브러리로 실제 브라우저 조작·스크린샷 |
| Figma 등 디자인 MCP | 연결되어 있으나 이번 작업(기존 UI 보존, 블록 단위 개선)에 불필요 | 사용하지 않음 |

새 MCP·플러그인 설치, 토큰 등록, 권한 확대는 하지 않았다(작업 지시서 규칙).

## 남은 일

- GitHub Actions `pages.yml`은 `test:unit`까지만 실행하고 E2E는 배포 게이트가 아니다. CI에서 E2E를 돌리려면 Playwright 버전을 고정하고 브라우저 설치 단계를 추가해야 한다(워크플로 변경은 사용자 확인 후 별도 작업).
