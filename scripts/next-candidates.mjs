// 다음에 작성할 설명집 1편을 고른다(자동화 실행이 사용). 하루 1편 기준.
// 규칙(우선순위 순):
//  1) 이미 공개된 설명집의 선행 개념(직·간접) 중 아직 공개 설명집이 없는 것 — 커리큘럼 구멍 메우기.
//     선행 깊이가 낮은 것 → 그 개념에 기대는 공개 설명집이 많은 것 순.
//  2) 구멍이 없으면 공개 편수가 적은 트랙(동률이면 foundations)에서 고른다.
//     foundations: 선행이 갖춰진 것 → 기초 설명집이 적은 학문 → 선행 깊이
//     engineering: 목표 직무 우선순위 점수
// 초안(draft)은 '공개 설명집 있음'으로 세지 않는다. 초안이 있는 개념은 그 초안 ID를 이어서 쓰도록 제안한다.
// 출력: JSON { pick, reason, gaps[], foundations[], engineering[], remaining, open_reviews[] }
//
// --domain: 도메인 노트(GPT 예약 작업) 후보. 도메인 개념(content/domain-concepts.json)만 본다.
//   규칙: 선행이 갖춰진 것 → 공개 노트가 적은 분야 → 분야 순서(파일의 disciplines 순) → 선행 깊이.
//   보강 우선(2026-12-11): quality_pending 노트가 있으면 새 주제 대신 그 노트를 먼저 보강한다(mode: "upgrade").
//   출력: JSON { mode, pick, reason, upgrade_queue[], candidates[], remaining, by_field, open_reviews[] }
import { loadContent } from './lib.mjs';
import * as core from '../src/core.js';

const { graph, roles, articles, reviews } = loadContent();
const DOMAIN = new Set(graph.domainDisciplines || []);
const domainMode = process.argv.includes('--domain');
const pub = articles.filter((a) => a.meta.status === 'published');
const drafts = articles.filter((a) => a.meta.status !== 'published');
const covered = new Set(pub.filter((a) => a.meta.track !== 'trends').map((a) => a.meta.concept)); // 동향 브리프는 개념을 '다룬 것'으로 세지 않음
const byId = Object.fromEntries(graph.concepts.map((c) => [c.id, c]));
const ids = graph.concepts.map((c) => c.id);
const depth = core.prerequisiteDepth(ids, graph.relations);
const disc = Object.keys(graph.disciplines);
const FOUND = ['CS', 'MATH', 'STAT', 'OR'];
const trackOf = (cid) => (DOMAIN.has(byId[cid].discipline) ? 'domain' : FOUND.includes(byId[cid].discipline) ? 'foundations' : 'engineering');
const prereqsOf = (id) => graph.relations.filter((r) => r.type === 'prerequisite' && r.to === id).map((r) => r.from);
const ready = (id) => prereqsOf(id).every((p) => covered.has(p));
const usedIds = new Set(articles.map((a) => a.meta.id));
const discCount = (d) => pub.filter((a) => byId[a.meta.concept]?.discipline === d && a.meta.track === 'foundations').length;
const suggestId = (c) => {
  const draft = drafts.find((a) => a.meta.concept === c.id);
  if (draft) return draft.meta.id;
  if (c.planned_article && !usedIds.has(c.planned_article)) return c.planned_article;
  for (let i = 1; i < 999; i++) { const id = `${c.discipline}-GEN-${String(i).padStart(3, '0')}`; if (!usedIds.has(id)) { usedIds.add(id); return id; } }
  return null;
};
const describe = (c, extra = {}) => ({
  concept: c.id, title_ko: c.title_ko, discipline: c.discipline, track: trackOf(c.id), depth: depth[c.id],
  suggested_id: suggestId(c), has_draft: drafts.some((a) => a.meta.concept === c.id),
  prerequisites: prereqsOf(c.id), prerequisites_covered: ready(c.id), ...extra,
});

// 열린 교차 검수 요청: 공학 문서 대상은 Claude, 도메인 노트 대상은 GPT가 처리(guides/REVIEWS.md)
const artTrack = Object.fromEntries(articles.map((a) => [a.meta.id, a.meta.track]));
const openReviews = (reviews || []).filter((r) => r.status === 'open' && (domainMode ? artTrack[r.target] === 'domain' : artTrack[r.target] !== 'domain'))
  .map((r) => ({ id: r.id, from: r.from, target: r.target, location: r.location }));

if (domainMode) {
  const dorder = [...DOMAIN];
  const nPub = (d) => pub.filter((a) => a.meta.track === 'domain' && byId[a.meta.concept]?.discipline === d).length;
  const candidates = graph.concepts
    .filter((c) => DOMAIN.has(c.discipline) && !covered.has(c.id))
    .sort((a, b) => (ready(b.id) - ready(a.id)) || (nPub(a.discipline) - nPub(b.discipline)) || (dorder.indexOf(a.discipline) - dorder.indexOf(b.discipline)) || (depth[a.id] - depth[b.id]) || a.id.localeCompare(b.id))
    .map((c) => describe(c));
  // 보강 대기열: 품질 하한 미달 기존 노트. 기초(선행 깊이 낮은 것)부터, 같으면 ID순
  const upgradeQueue = pub.filter((a) => a.meta.track === 'domain' && a.meta.quality_pending === true)
    .sort((a, b) => (depth[a.meta.concept] - depth[b.meta.concept]) || a.meta.id.localeCompare(b.meta.id))
    .map((a) => ({ id: a.meta.id, file: `content/${a.dir}/${a.file}`, concept: a.meta.concept, title: a.meta.title, discipline: byId[a.meta.concept]?.discipline }));
  const mode = upgradeQueue.length ? 'upgrade' : 'new';
  const pick = mode === 'upgrade' ? upgradeQueue[0] : (candidates[0] || null);
  console.log(JSON.stringify({
    mode,
    pick,
    reason: mode === 'upgrade' ? `품질 하한 미달 기존 노트 ${upgradeQueue.length}편 보강이 먼저(guides/DOMAIN_AUTOMATION.md §2-1)` : pick ? `선행이 갖춰진 후보 중 공개 노트가 적은 분야(${pick.discipline})` : '남은 후보 없음: guides/DOMAIN_AUTOMATION.md §2에 따라 domain-concepts.json에 새 개념을 추가해야 함',
    upgrade_queue: upgradeQueue,
    candidates: candidates.slice(0, 5), remaining: candidates.length,
    by_field: Object.fromEntries(dorder.map((d) => [d, nPub(d)])),
    open_reviews: openReviews,
  }, null, 2));
  process.exit(0);
}

// 1) 공개 설명집의 빠진 선행 개념(조상 전체)
const dependents = {};
const walkUp = (cid, from, seen = new Set()) => {
  for (const p of prereqsOf(cid)) {
    if (seen.has(p)) continue;
    seen.add(p);
    if (!covered.has(p)) (dependents[p] ||= new Set()).add(from);
    walkUp(p, from, seen);
  }
};
for (const a of pub.filter((x) => x.meta.track !== 'trends' && x.meta.track !== 'domain')) walkUp(a.meta.concept, a.meta.id);
const gaps = Object.keys(dependents)
  .sort((a, b) => (depth[a] - depth[b]) || (dependents[b].size - dependents[a].size) || a.localeCompare(b))
  .map((cid) => describe(byId[cid], { needed_by: [...dependents[cid]].sort() }));

// 2) 트랙별 후보
const foundations = graph.concepts
  .filter((c) => FOUND.includes(c.discipline) && !covered.has(c.id))
  .sort((a, b) => (ready(b.id) - ready(a.id)) || (discCount(a.discipline) - discCount(b.discipline)) || (depth[a.id] - depth[b.id]) || (disc.indexOf(a.discipline) - disc.indexOf(b.discipline)) || a.id.localeCompare(b.id))
  .map((c) => describe(c));
const pr = core.computePriorities({ concepts: graph.concepts, relations: graph.relations, roles: roles.roles, selectedRoles: roles.roles.map((r) => r.id), statusByConcept: {}, evidence: [], manual: {} });
const engineering = pr
  .filter((r) => !FOUND.includes(byId[r.concept_id].discipline) && !DOMAIN.has(byId[r.concept_id].discipline) && !covered.has(r.concept_id))
  .map((r) => describe(byId[r.concept_id], { priority: r.score }))
  .sort((a, b) => (b.prerequisites_covered - a.prerequisites_covered)); // 선행이 갖춰진 후보 먼저(안정 정렬이라 우선순위 순서는 유지)

let pick = null, reason = '';
if (gaps.length) {
  pick = gaps[0];
  reason = `공개된 설명집 ${pick.needed_by.join(', ')}의 선행 개념인데 아직 설명집이 없음`;
} else {
  const nF = pub.filter((a) => a.meta.track === 'foundations').length;
  const nE = pub.filter((a) => a.meta.track === 'engineering').length;
  const track = nF <= nE ? 'foundations' : 'engineering';
  const mine = track === 'foundations' ? foundations : engineering;
  const other = track === 'foundations' ? engineering : foundations;
  // 선행이 갖춰진 후보를 먼저: 이 트랙 → 다른 트랙 → (없으면) 아무거나
  pick = mine.find((c) => c.prerequisites_covered) || other.find((c) => c.prerequisites_covered) || mine[0] || other[0] || null;
  reason = pick ? `선행 구멍 없음 → 공개 편수가 적은 ${track} 트랙(F ${nF} : E ${nE})` : '남은 후보 없음: 명세 3.2절 분류에서 새 개념을 추가해야 함';
}

console.log(JSON.stringify({ pick, reason, gaps: gaps.slice(0, 5), foundations: foundations.slice(0, 3), engineering: engineering.slice(0, 3), remaining: { foundations: foundations.length, engineering: engineering.length }, open_reviews: openReviews }, null, 2));
