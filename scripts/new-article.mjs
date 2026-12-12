// 새 설명집 초안 생성: npm run new -- <ID> <concept-id> <track>
// 같은 개념·트랙 문서가 있거나 ID가 이미 있으면 거부(중복 생성 방지). 초안은 status "draft"로 만들어져 공개되지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { CONTENT, loadContent, TRACKS, DOMAIN_DIR, STAGE_DIFFICULTY, PRACTICE_DISCS } from './lib.mjs';

const [id, concept, track = 'foundations'] = process.argv.slice(2);
if (!/^[A-Z]{2,6}-[A-Z]{2,6}-\d{3}$/.test(id || '') || !concept || !TRACKS.includes(track)) {
  console.error('사용법: npm run new -- <ID 예: CS-ALG-001> <concept-id> <foundations|engineering|trends|domain>'); process.exit(1);
}
const { graph, articles } = loadContent();
const c = graph.concepts.find((x) => x.id === concept);
if (!c) { console.error(`개념 ${concept}이 concepts.json(도메인은 domain-concepts.json)에 없습니다. 먼저 개념과 관계를 추가하세요.`); process.exit(1); }
const isDomain = (graph.domainDisciplines || []).includes(c.discipline);
if (isDomain !== (track === 'domain')) { console.error(isDomain ? `${concept}은 도메인 개념이라 track은 domain이어야 합니다.` : 'track domain은 domain-concepts.json의 개념에만 씁니다.'); process.exit(1); }
const dirName = track === 'domain' ? DOMAIN_DIR : 'articles';
const file = path.join(CONTENT, dirName, `${id}.md`);
if (articles.some((a) => a.meta.id === id)) { console.error(`${id}가 이미 있습니다.`); process.exit(1); }
if (fs.existsSync(file)) { console.error(`${id}.md가 이미 있습니다.`); process.exit(1); }
const dup = track !== 'trends' && articles.find((a) => a.meta.concept === concept && a.meta.track === track && !a.meta.scope);
if (dup) { console.error(`같은 개념·트랙의 문서 ${dup.meta.id}가 이미 있습니다. 심화 문서라면 scope 필드로 범위를 구분하세요.`); process.exit(1); }
const today = new Date().toISOString().slice(0, 10);
const meta = { id, concept, track, title: c.title_ko, title_en: c.title_en, difficulty: '입문', depth: ['L1', 'L2'], reading_minutes: track === 'foundations' ? 20 : 10, objectives: [], prerequisites: [], roles: [], tags: [], status: 'draft', version: 1, created_at: today, updated_at: today, verified_at: null, sources: [] };
if (track === 'domain') { meta.reading_minutes = 12; delete meta.roles; meta.related_articles = []; if (c.stage) meta.difficulty = STAGE_DIFFICULTY[c.stage]; }
if (track === 'trends') { meta.reading_minutes = 12; Object.assign(meta, { scope: '', as_of: today, valid_until: '', related_articles: [] }); }
const sections = ['핵심 요약', '개념과 등장 배경', '직관적 설명 및 기초 이론', '엄밀한 정의와 작동 원리', '수식 및 기호 설명', '단계별 계산 또는 동작 예제', '시각화와 해석', '기술 비교 및 선택 기준', '실무 사례', '기존 프로젝트와의 연결', '가정·한계·흔한 오해·트레이드오프', '이해 확인 및 면접 질문', '선행·후속 학습', '참고 자료'];
if (track === 'trends') sections.splice(0, sections.length, '핵심 요약', '무엇이 바뀌었나', '기초 설명집과의 연결', '직접 해보기', '내 프로젝트와의 연결', '한계·확인 필요', '이해 확인 및 면접 질문', '선행·후속 학습', '참고 자료');
// 학습 노트(회계·경제·경영·의료)는 '실무에서는' 절이 필수(이 지식이 산업 현장 어디에 쓰이는지)
if (track === 'domain') sections.splice(0, sections.length, '핵심 요약', '배경과 맥락', '자세히 보기', '확실한 것과 논쟁 중인 것', ...(PRACTICE_DISCS.includes(c.discipline) ? ['실무에서는'] : []), '흔한 오해', '다른 지식과의 연결', '이해 확인 질문', '참고 자료');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, `---json\n${JSON.stringify(meta, null, 2)}\n---\n\n${track === 'trends' || track === 'domain' ? '## 0. 한눈에 보기 (입문)\n\n' : ''}${sections.map((s, i) => `## ${i + 1}. ${s}\n\n`).join('')}`);
console.log(`초안 생성: content/${dirName}/${id}.md (status: draft). 작성 후 status를 published로, verified_at을 채우고 npm run validate를 통과시키세요.`);
