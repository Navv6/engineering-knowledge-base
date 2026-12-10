// 시각화 카탈로그 문서 생성: src/visualization/catalog.js + models.js → docs/VISUALIZATION_CATALOG.md
// 사용: npm run catalog (문서가 코드와 어긋나면 단위 테스트가 실패한다)
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { FOUNDATIONS, TYPES } from '../src/visualization/catalog.js';
import { MODELS } from '../src/visualization/models.js';

export function catalogMarkdown() {
  const count = (st) => TYPES.filter((t) => t.status === st).length;
  const L = [];
  L.push('# 시각화 카탈로그 (자동 생성)', '');
  L.push('`npm run catalog`가 `src/visualization/catalog.js`와 `models.js`에서 만든다. 직접 고치지 않는다.', '');
  L.push(`- 전문 유형 ${TYPES.length}종: enabled ${count('enabled')} · legacy ${count('legacy')} · planned ${count('planned')}`);
  L.push(`- 사용 가능(enabled + legacy): ${count('enabled') + count('legacy')}종 / P1 목표 ${TYPES.filter((t) => t.priority === 'P1').length}종 중 ${TYPES.filter((t) => t.priority === 'P1' && t.status !== 'planned').length}종`);
  L.push('- enabled = 엔진 렌더러 + 등록 모델 + 독립 단위 테스트 + E2E. legacy = 기존 data-viz를 어댑터로 연결. planned = 콘텐츠에서 사용 불가(검증기가 거부).', '');
  L.push('## 공통 기반 8개', '', '| ID | 기반 | 역할 | 상태 | 위치 |', '|---|---|---|---|---|');
  for (const f of FOUNDATIONS) L.push(`| ${f.id} | ${f.name} | ${f.role} | ${f.status} | ${f.where} |`);
  L.push('', '## 전문 유형 48종', '', '| 분야 | type | 내용 | 우선 | 상태 | 모델 / 레거시 이름 |', '|---|---|---|---|---|---|');
  for (const t of TYPES) L.push(`| ${t.field} | \`${t.id}\` | ${t.title} | ${t.priority} | ${t.status} | ${t.models.map((m) => `\`${m}\``).join(', ') || (t.legacyAlias ? `data-viz="${t.legacyAlias}"` : '-')} |`);
  L.push('', '## 등록 모델', '');
  for (const [id, m] of Object.entries(MODELS)) {
    L.push(`### \`${id}\` — ${m.title}`, '');
    L.push('| 입력 | 단위 | 유효 범위 | 기본값 |', '|---|---|---|---|');
    for (const [k, v] of Object.entries(m.vars)) L.push(`| \`${k}\` ${v.label} | ${v.unit || '-'} | ${v.min} ~ ${v.max}${v.integer ? ' (정수)' : ''} | ${v.default} |`);
    L.push('', '| 출력 | 단위 |', '|---|---|');
    for (const [k, v] of Object.entries(m.outputs)) L.push(`| \`${k}\` ${v.label} | ${v.unit || '-'} |`);
    L.push('', `가정: ${m.assumptions.join(' / ')}`, '');
  }
  return `${L.join('\n')}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/VISUALIZATION_CATALOG.md');
  fs.writeFileSync(out, catalogMarkdown());
  console.log(`작성: ${out}`);
}
