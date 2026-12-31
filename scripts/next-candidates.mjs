// 다음에 작성할 설명집 1편을 고른다(자동화 실행이 사용). 하루 1편 기준.
// 규칙(우선순위 순):
//  1) 이미 공개된 설명집의 선행 개념(직·간접) 중 아직 공개 설명집이 없는 것 — 커리큘럼 구멍 메우기.
//     선행 깊이가 낮은 것 → 그 개념에 기대는 공개 설명집이 많은 것 순.
//  2) 먼저 쓸 주제(content/priority.json)가 남아 있으면 그 순서대로(2026-12-31, lib.mjs#pickByPriority).
//  3) 둘 다 없으면 선행이 갖춰진 후보 중 가장 오래 새 글이 없던 분야에서 고른다(2026-12-31, lib.mjs#pickByRotation).
//     같은 분야 안의 순서:
//     foundations: 선행이 갖춰진 것 → 기초 설명집이 적은 학문 → 선행 깊이
//     engineering: 학습 순서(선행 깊이 → 그 개념에 기대는 개념 수, core.conceptOrder)
// 초안(draft)은 '공개 설명집 있음'으로 세지 않는다. 초안이 있는 개념은 그 초안 ID를 이어서 쓰도록 제안한다.
// 출력: JSON { pick, reason, priority_left[], gaps[], foundations[], engineering[], remaining, refill, open_reviews[] }
//   refill.needed가 true면 주제가 모자란 것: refill.action대로 보충한다(AUTOMATION.md §3-8).
//
// --domain: 도메인 노트(GPT 예약 작업) 후보. 도메인 개념(content/domain-concepts.json)만 본다.
//   (규칙은 scripts/lib.mjs#planDomainNext 주석 참고)
//   순서(2026-12-12): ① quality_pending 보강(mode upgrade) → ② 산업 1편(mode industry) → 학습 노트 1~2편(mode learning) 반복.
//   출력: JSON { mode, pick, reason, in_open_pr[], upgrade_queue[], industry[], learning[], remaining, by_field, open_reviews[] }
//   열린 PR(2026-12-16 추가): 병합 대기 중인 노트를 다시 고르지 않도록, 원격 추적 브랜치 origin/gpt/domain-* 가
//   main에 아직 없는 content/domain/*.md 를 바꾼 노트를 후보에서 뺀다. 먼저
//   git fetch --prune origin '+refs/heads/gpt/*:refs/remotes/origin/gpt/*' 를 실행해 둔다.
//   --exclude ID,ID 로 직접 지정할 수도 있다. 브랜치의 노트 내용이 main 이력에 있으면(스쿼시 병합 포함) 병합된 것으로 보고 빼지 않는다.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { loadContent, planDomainNext, planRefill, lastByField, pickByRotation, pickByPriority, CONTENT } from './lib.mjs';
import * as core from '../src/core.js';

const { graph, articles, reviews, priority } = loadContent();
const DOMAIN = new Set(graph.domainDisciplines || []);
const domainMode = process.argv.includes('--domain');
const pub = articles.filter((a) => a.meta.status === 'published');
const drafts = articles.filter((a) => a.meta.status !== 'published');
const covered = new Set(pub.map((a) => a.meta.concept));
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
  // 도메인 노트(GPT): 보강 → 산업 1편 → 학습 노트 1~2편(scripts/lib.mjs#planDomainNext)
  const rdir = path.join(CONTENT, 'domain-runs');
  const history = fs.existsSync(rdir) ? fs.readdirSync(rdir).filter((f) => f.endsWith('.json')).sort()
    .flatMap((f) => { try { return JSON.parse(fs.readFileSync(path.join(rdir, f), 'utf8')).created || []; } catch { return []; } }) : [];
  const exclude = new Set();
  const exArg = process.argv.indexOf('--exclude');
  if (exArg > 0 && process.argv[exArg + 1]) process.argv[exArg + 1].split(',').map((x) => x.trim()).filter(Boolean).forEach((x) => exclude.add(x));
  const git = (...args) => execFileSync('git', args, { cwd: path.join(CONTENT, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    const base = git('rev-parse', '--verify', '--quiet', 'origin/main') ? 'origin/main' : 'main';
    const branches = git('for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin/gpt/').split('\n').filter((b) => /\/domain-/.test(b));
    for (const b of branches) {
      for (const f of git('diff', '--name-only', '--diff-filter=AM', `${base}...${b}`, '--', 'content/domain/').split('\n')) {
        const m = f.match(/^content\/domain\/([A-Z]+-[A-Z0-9]+-\d{3})\.md$/);
        if (!m) continue;
        // 스쿼시·리베이스로 병합된 브랜치도 main과 차이가 남는다: 브랜치의 그 파일 내용이 main 이력에 한 번이라도 있었으면 병합된 것으로 본다
        const blob = git('rev-parse', `${b}:${f}`);
        const merged = git('log', '--format=%H', base, '--', f).split('\n').filter(Boolean)
          .some((c) => { try { return git('rev-parse', `${c}:${f}`) === blob; } catch { return false; } });
        if (!merged) exclude.add(m[1]);
      }
    }
  } catch { /* git이 없거나 원격 추적 브랜치가 없으면 --exclude만 쓴다 */ }
  const plan = planDomainNext({ graph, articles, history, exclude: [...exclude] });
  const dorder = [...DOMAIN];
  const nPub = (d) => pub.filter((a) => a.meta.track === 'domain' && byId[a.meta.concept]?.discipline === d).length;
  console.log(JSON.stringify({ ...plan, by_field: Object.fromEntries(dorder.map((d) => [d, nPub(d)])), open_reviews: openReviews, refill: planRefill({ graph, articles }) }, null, 2));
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
for (const a of pub.filter((x) => x.meta.track !== 'domain')) walkUp(a.meta.concept, a.meta.id);
const gaps = Object.keys(dependents)
  .sort((a, b) => (depth[a] - depth[b]) || (dependents[b].size - dependents[a].size) || a.localeCompare(b))
  .map((cid) => describe(byId[cid], { needed_by: [...dependents[cid]].sort() }));

// 2) 트랙별 후보
const foundations = graph.concepts
  .filter((c) => FOUND.includes(c.discipline) && !covered.has(c.id))
  .sort((a, b) => (ready(b.id) - ready(a.id)) || (discCount(a.discipline) - discCount(b.discipline)) || (depth[a.id] - depth[b.id]) || (disc.indexOf(a.discipline) - disc.indexOf(b.discipline)) || a.id.localeCompare(b.id))
  .map((c) => describe(c));
const engineering = core.conceptOrder({ concepts: graph.concepts, relations: graph.relations })
  .filter((r) => !FOUND.includes(byId[r.concept_id].discipline) && !DOMAIN.has(byId[r.concept_id].discipline) && !covered.has(r.concept_id))
  .map((r) => describe(byId[r.concept_id], { dependents: r.dependents }))
  .sort((a, b) => (b.prerequisites_covered - a.prerequisites_covered)); // 선행이 갖춰진 후보 먼저(안정 정렬이라 학습 순서는 유지)

const priorityLeft = priority.filter((id) => !covered.has(id));
let pick = null, reason = '';
if (gaps.length) {
  pick = gaps[0];
  reason = `공개된 설명집 ${pick.needed_by.join(', ')}의 선행 개념인데 아직 설명집이 없음`;
} else if ((pick = pickByPriority([...foundations, ...engineering], priority))) {
  reason = `선행 구멍 없음 → 먼저 쓸 주제 목록(content/priority.json, 남은 ${priorityLeft.length}개)`;
} else {
  // 분야 돌려 쓰기(2026-12-31): 가장 오래 새 글이 없던 분야부터
  const last = lastByField({ graph, articles });
  pick = pickByRotation([...foundations, ...engineering], last);
  reason = pick ? `선행 구멍 없음 → 가장 오래 새 글이 없던 분야(${pick.discipline}, 마지막 ${last[pick.discipline] || '없음'})` : '남은 후보 없음: AUTOMATION.md §3-8에 따라 주제를 보충해야 함';
}

console.log(JSON.stringify({ pick, reason, priority_left: priorityLeft, gaps: gaps.slice(0, 5), foundations: foundations.slice(0, 3), engineering: engineering.slice(0, 3), remaining: { foundations: foundations.length, engineering: engineering.length }, refill: planRefill({ graph, articles }), open_reviews: openReviews }, null, 2));
