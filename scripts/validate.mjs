// 콘텐츠 검증 게이트. 실패 시 종료 코드 1 → 빌드 중단.
import { loadContent, validateAll, sectionChars, planRefill } from './lib.mjs';

const content = loadContent();
const { errors, warnings, rendered } = validateAll(content);
const published = content.articles.filter((a) => a.meta.status === 'published').length;
console.log(`검증 대상: 개념 ${content.graph.concepts.length}개, 관계 ${content.graph.relations.length}개, 설명집 ${content.articles.length}개(공개 ${published}), 카드뉴스 ${content.news.length}묶음`);
const byId = new Map(content.articles.map((a) => [a.meta.id, a]));
for (const [id, r] of rendered) {
  const a = byId.get(id);
  // 도메인 노트는 품질 지표를 함께 출력(PR 본문에 붙여 넣는 용도, guides/DOMAIN_AUTOMATION.md §6)
  const q = a?.meta.track === 'domain' ? ` | 본문 ${a.body.replace(/\s+/g, ' ').length}자, 쉬운 설명 ${sectionChars(a.body, /쉬운 설명/, 3)}자, 배경 ${sectionChars(a.body, /배경과 맥락/, 2)}자, 출처 ${(a.meta.sources || []).length}(교재·논문 ${(a.meta.sources || []).filter((x) => ['textbook', 'paper'].includes(x.source_type)).length})${a.meta.quality_pending ? ', 보강 예정' : ''}` : '';
  console.log(`  ✓ ${id}: 절 ${r.toc.length}, 수식 ${r.mathCount}, 문항 ${r.questions.length}, 시각화 [${[...r.vizUsed, ...r.vizBlocks.map((b) => `viz:${b.type}`)].join(', ')}]${q}`);
}
for (const w of warnings) console.log(`  경고: ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`  오류: ${e}`);
  console.error(`검증 실패: 오류 ${errors.length}건`);
  process.exit(1);
}
const refill = planRefill(content);
if (refill.needed) console.log(`  주제 보충 필요: ${refill.action}`);
console.log('검증 통과');
