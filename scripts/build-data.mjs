// 콘텐츠 데이터 빌드: 검증 → 마크다운·수식 사전 렌더링 → 화면이 나눠 불러올 JSON 파일(ADR-009)
//  public/data/index.json      : 첫 화면에 필요한 메타데이터(개념·관계·글 목록·요약·목차)
//  public/data/search.json     : 본문 검색용 평문(검색을 열 때 불러옴)
//  public/data/questions.json  : 이해 확인 문항(복습 화면에서 불러옴)
//  public/data/a/<ID>.json     : 글 본문 HTML(글을 열 때 불러옴)
// Vite가 public/을 dist/로 복사한다. public/data는 빌드 산출물이라 저장소에 넣지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { docTitles, hideIdsDeep, makeIdHider } from './hide-ids.mjs';
import { ROOT, CONTENT, loadContent, validateAll, profileSummary } from './lib.mjs';

const content = loadContent();
const { errors, rendered } = validateAll(content);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const checksPath = path.join(CONTENT, 'source-checks.json');
const sourceChecks = fs.existsSync(checksPath) ? JSON.parse(fs.readFileSync(checksPath, 'utf8')).checks : {};
const pub = content.articles.filter(({ meta }) => meta.status === 'published');
const runsDir = path.join(CONTENT, 'runs');
const runs = fs.existsSync(runsDir) ? fs.readdirSync(runsDir).filter((f) => f.endsWith('.json')).sort().reverse().slice(0, 30).map((f) => JSON.parse(fs.readFileSync(path.join(runsDir, f), 'utf8'))) : [];
const automation = JSON.parse(fs.readFileSync(path.join(CONTENT, 'automation.json'), 'utf8'));

const out = path.join(ROOT, 'public', 'data');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'a'), { recursive: true });
const hide = makeIdHider(docTitles(content));
const write = (rel, obj) => fs.writeFileSync(path.join(out, rel), JSON.stringify(obj));

const articles = pub.map(({ meta }) => {
  const r = rendered.get(meta.id);
  write(`a/${meta.id}.json`, { id: meta.id, html: r.html });
  return { ...meta, toc: r.toc, summaryHtml: r.summaryHtml, summaryText: r.summaryText, qids: r.questions.map((q) => q.qid) };
});
const questions = pub.flatMap(({ meta }) => rendered.get(meta.id).questions);
write('index.json', hideIdsDeep({
  generatedAt: new Date().toISOString(),
  disciplines: content.graph.disciplines, concepts: content.graph.concepts, relations: content.graph.relations,
  domainDisciplines: content.graph.domainDisciplines || [],
  articles, sourceChecks, draftCount: content.articles.length - pub.length,
  questionCount: questions.length, runs, automation, profile: profileSummary(content.profile),
  // 카드뉴스: 최근 작성일 순 60묶음까지(화면은 이번 주 것을 위에, 나머지는 지난 소식 목록에)
  // 질문 답변(ADR-011): 공개 목록은 답한 것만 최근 순. answeredRefs는 서버가 '답변 대기'에서 뺄 질문 ID(거절 포함, 질문 원문 없음)
  answers: content.answers.filter((x) => x.status === 'answered').map(({ file, question_ref, ...x }) => x).sort((a, b) => b.answered_at.localeCompare(a.answered_at) || a.id.localeCompare(b.id)),
  answeredRefs: Object.fromEntries(content.answers.filter((x) => x.question_ref).map((x) => [x.question_ref, x.status === 'answered' ? x.id : x.status])),
  news: content.news.map(({ file, ...n }) => n).sort((a, b) => b.published_at.localeCompare(a.published_at) || b.date.localeCompare(a.date) || a.id.localeCompare(b.id)).slice(0, 60),
}, hide));
write('search.json', pub.map(({ meta }) => ({ id: meta.id, plain: rendered.get(meta.id).plain })));
write('questions.json', questions);

const kb = (f) => (fs.statSync(path.join(out, f)).size / 1024).toFixed(0);
console.log(`데이터 빌드 완료: 글 ${articles.length} · 문항 ${questions.length} · index ${kb('index.json')} KB · search ${kb('search.json')} KB · questions ${kb('questions.json')} KB`);
