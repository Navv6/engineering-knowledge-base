// 콘텐츠 데이터: public/data/*.json을 나눠 불러온다(ADR-009).
//  index.json은 시작할 때 한 번, 글 본문·문항·검색 평문은 필요할 때 불러와 캐시한다.
import { buildSearchIndex, prerequisiteDepth, curriculumOrder, conceptOrder } from '../core.js';

const url = (p) => new URL(`data/${p}`, document.baseURI).toString();
async function getJSON(p) {
  const r = await fetch(url(p), { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`데이터를 불러오지 못했습니다(${p}, HTTP ${r.status})`);
  return r.json();
}

export const FOUNDATION_DISC = ['CS', 'MATH', 'STAT', 'OR'];
export const TRACK_KO = { foundations: 'Foundations', engineering: 'Engineering', trends: '기술 동향', domain: '도메인 노트' };
export const STAGE_KO = { 1: '입문', 2: '자격 수준', 3: '전문가 수준' };
export const TYPE_KO = { easy: '입문 확인', concept: '개념 설명형', judgment: '선택 근거형', applied: '실무 응용형' };
export const LEVEL_KO = { 1: '입문', 2: '기본', 3: '심화' };
/** 날짜 기준 시간대(한국 시간 고정) */
export const TZ = 'Asia/Seoul';
export const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 전역 KB(불러온 뒤 채워짐). 화면 코드는 loadIndex()가 끝난 뒤에만 읽는다. */
export const KB = {};

export async function loadIndex() {
  const raw = await getJSON('index.json');
  Object.assign(KB, raw);
  const ARTICLES = raw.articles.filter((a) => a.status === 'published');
  KB.ARTICLES = ARTICLES;
  KB.ART = Object.fromEntries(ARTICLES.map((a) => [a.id, a]));
  KB.CON = Object.fromEntries(raw.concepts.map((c) => [c.id, c]));
  KB.ART_BY_CONCEPT = {};
  // 동향 브리프는 개념의 대표 설명집이 아님
  for (const a of ARTICLES) if (a.track !== 'trends') (KB.ART_BY_CONCEPT[a.concept] ||= []).push(a);
  KB.FIRST_ART = Object.fromEntries(Object.entries(KB.ART_BY_CONCEPT).map(([k, v]) => [k, v[0]]));
  KB.DISC_ORDER = Object.keys(raw.disciplines);
  KB.DEPTH = prerequisiteDepth(raw.concepts.map((c) => c.id), raw.relations);
  KB.CONCEPT_ORDER = conceptOrder({ concepts: raw.concepts, relations: raw.relations });
  KB.ORDER = curriculumOrder(ARTICLES, KB.DEPTH, KB.DISC_ORDER, KB.CON);
  KB.DOMAIN_DISC = KB.DISC_ORDER.filter((d) => raw.disciplines[d].group === 'domain');
  KB.NOTES = ARTICLES.filter((a) => a.track === 'domain').sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id));
  KB.NEWS = raw.news || [];
  // 질문 답변(ADR-011): 답한 질문(최근 순)과 서버 질문 ID → 답 ID | 'declined'
  KB.ANSWERS = raw.answers || [];
  KB.ANSWERED_REFS = raw.answeredRefs || {};
  KB.BRIEFS = ARTICLES.filter((a) => a.track === 'trends').sort((a, b) => (b.as_of || '').localeCompare(a.as_of || ''));
  // 본문 검색 평문을 불러오기 전에는 요약문으로 검색한다(제목·별칭·태그 검색은 그대로 정확)
  KB.INDEX = buildSearchIndex(ARTICLES.map((a) => ({ ...a, plain: a.summaryText || '' })), KB.CON);
  KB.fullText = false;
  return KB;
}

let searchP = null;
/** 본문 전체 검색 색인으로 교체(한 번만) */
export function loadFullSearch() {
  searchP ||= getJSON('search.json').then((rows) => {
    const plain = Object.fromEntries(rows.map((r) => [r.id, r.plain]));
    KB.INDEX = buildSearchIndex(KB.ARTICLES.map((a) => ({ ...a, plain: plain[a.id] || a.summaryText || '' })), KB.CON);
    KB.fullText = true;
    return KB.INDEX;
  }).catch((e) => { searchP = null; throw e; });
  return searchP;
}

let questionsP = null;
export function loadQuestions() {
  questionsP ||= getJSON('questions.json').then((qs) => {
    KB.questions = qs;
    KB.QBYID = Object.fromEntries(qs.map((q) => [q.qid, q]));
    return qs;
  }).catch((e) => { questionsP = null; throw e; });
  return questionsP;
}

const bodies = new Map();
export function loadArticleBody(id) {
  if (!bodies.has(id)) bodies.set(id, getJSON(`a/${encodeURIComponent(id)}.json`).then((b) => b.html).catch((e) => { bodies.delete(id); throw e; }));
  return bodies.get(id);
}

export const todayYMD = () => new Date().toISOString().slice(0, 10);
export const briefStale = (a) => a.valid_until && todayYMD() > a.valid_until;

/** 도메인 노트의 서재·업종·목차(태그 '서재:…' 등) */
export function notePlacement(a) {
  const tags = [...(a.tags || []), ...(KB.CON[a.concept]?.tags || [])];
  const read = (prefix) => tags.find((tag) => tag.startsWith(prefix) && tag.slice(prefix.length).trim())?.slice(prefix.length).trim();
  return { shelf: read('서재:'), sector: read('업종:'), chapter: read('목차:') };
}
export const notesLinking = (id) => KB.NOTES.filter((n) => (n.related_articles || []).includes(id));

/** 분야 묶음: 기초 학문 · 실무 기술 · 도메인 */
export function discGroup(d) {
  if (FOUNDATION_DISC.includes(d)) return 'foundations';
  if (KB.DOMAIN_DISC.includes(d)) return 'domain';
  return 'engineering';
}
