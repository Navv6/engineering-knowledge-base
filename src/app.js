// UI 계층. 빌드 시 core.js, store.js, viz.js와 하나의 모듈로 합쳐진다.
import { gradeCard, dueCards, quizStats, GRADE_KO, SRS_INTERVALS, STATUS, STATUS_KEYS, WEIGHTS, buildSearchIndex, search, prerequisiteDepth, neighbors, learningPath, curriculumOrder, computePriorities, pickToday, weeklyReview, matchJobText, dedupKey, dateInTZ } from './core.js';
import { createStore, sanitizeState, emptyState } from './store.js';
import { mountViz, DISCIPLINE_COLOR } from './viz.js';
import { mountPlay } from './play.js';
import { mountIvz } from './visualization/runtime.js';
import { feedbackPrompt, feedbackError, EXPLAIN_MIN, EXPLAIN_MAX } from './feedback-prompt.js';
import { workerGenerate } from './ai-worker.js';
import { detectServer, serverStateDoc, apiUrl, loginUrl, logoutUrl } from './server.js';

const KB = JSON.parse(document.getElementById('kb-data').textContent);
const ARTICLES = KB.articles.filter((a) => a.status === 'published');
const ART = Object.fromEntries(ARTICLES.map((a) => [a.id, a]));
const CON = Object.fromEntries(KB.concepts.map((c) => [c.id, c]));
const ART_BY_CONCEPT = {};
for (const a of ARTICLES) if (a.track !== 'trends') (ART_BY_CONCEPT[a.concept] ||= []).push(a); // 동향 브리프는 개념의 대표 설명집이 아님
const FIRST_ART = Object.fromEntries(Object.entries(ART_BY_CONCEPT).map(([k, v]) => [k, v[0]]));
const DISC_ORDER = Object.keys(KB.disciplines);
const DEPTH = prerequisiteDepth(KB.concepts.map((c) => c.id), KB.relations);
const ORDER = curriculumOrder(ARTICLES, DEPTH, DISC_ORDER, CON);
const INDEX = buildSearchIndex(ARTICLES, CON);
const FOUNDATION_DISC = ['CS', 'MATH', 'STAT', 'OR'];
const TYPE_KO = { concept: '개념 설명형', judgment: '선택 근거형', applied: '실무 응용형' };
const TRACK_KO = { foundations: 'Foundations', engineering: 'Engineering', trends: '기술 동향', domain: '도메인 노트' };
// 도메인 노트: 공학 밖 지식(산업·경제·심리·역사 등). 학문 분류에 group: 'domain'이 붙는다(scripts/lib.mjs#mergeDomainGraph)
const DOMAIN_DISC = Object.keys(KB.disciplines).filter((d) => KB.disciplines[d].group === 'domain');
const NOTES = ARTICLES.filter((a) => a.track === 'domain').sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id));
const notesLinking = (id) => NOTES.filter((n) => (n.related_articles || []).includes(id));
// 기술 동향 브리프: 기준일(as_of)·유효기간(valid_until)이 있는 최신 정보. 유효기간이 지나면 '재확인 필요'
const BRIEFS = ARTICLES.filter((a) => a.track === 'trends').sort((a, b) => (b.as_of || '').localeCompare(a.as_of || ''));
const todayYMD = () => new Date().toISOString().slice(0, 10);
const briefStale = (a) => a.valid_until && todayYMD() > a.valid_until;
const briefBadge = (a) => `<span class="chip mono">기준일 ${esc(a.as_of)}</span>${briefStale(a) ? `<span class="pill warn" title="유효기간 ${esc(a.valid_until)}이 지났습니다. 내용이 바뀌었을 수 있습니다.">재확인 필요</span>` : `<span class="pill ok">유효 ~${esc(a.valid_until)}</span>`}`;
function briefCard(a) {
  return `<article class="card brief-card"><p class="eyebrow mono">${a.id} · 기술 동향</p><h3><a href="#a-${a.id}">${esc(a.title)}</a></h3><div class="chips">${briefBadge(a)}${minutes(a)}</div><div class="prose small">${a.summaryHtml}</div><p class="small muted">이어지는 설명집: ${(a.related_articles || []).filter((id) => ART[id]).map((id) => `<a href="#a-${id}">${esc(ART[id].title)}</a>`).join(', ')}</p></article>`;
}
function notePlacement(a) {
  const tags = [...(a.tags || []), ...(CON[a.concept]?.tags || [])];
  const read = (prefix) => tags.find((tag) => tag.startsWith(prefix) && tag.slice(prefix.length).trim())?.slice(prefix.length).trim();
  return { shelf: read('서재:'), sector: read('업종:'), chapter: read('목차:') };
}

// 품질 하한 미달로 보강을 기다리는 기존 도메인 노트(scripts/lib.mjs#DOMAIN_QUALITY)
const pendingPill = (a) => (a.quality_pending ? '<span class="pill warn" title="설명 깊이·출처가 기준에 못 미쳐 보강 예정인 노트입니다">보강 예정</span>' : '');
function noteShelfBadge(shelf) {
  return `<span class="chip note-shelf-badge">${esc(shelf)}</span>`;
}

function articleDisciplineChip(a) {
  const { shelf, sector } = a.track === 'domain' ? notePlacement(a) : {};
  if (!shelf) return discChip(CON[a.concept].discipline);
  return noteShelfBadge(shelf) + (sector ? `<span class="chip">${esc(sector)}</span>` : '');
}

function noteCard(a) {
  return `<article class="card note-card"><div class="note-meta"><span class="eyebrow mono">${a.id}</span>${articleDisciplineChip(a)}</div><h3><a href="#a-${a.id}">${esc(a.title)}</a></h3><div class="chips">${minutes(a)}<span class="chip mono">갱신 ${esc(a.updated_at)}</span>${statusPill(prog(a.id).status)}${pendingPill(a)}</div><div class="prose small">${a.summaryHtml}</div></article>`;
}

function renderDomainShelves(notes) {
  const shelves = new Map();
  const unplaced = [];
  for (const note of notes) {
    const { shelf, sector, chapter } = notePlacement(note);
    if (!shelf) { unplaced.push(note); continue; }
    if (!shelves.has(shelf)) shelves.set(shelf, new Map());
    const sectors = shelves.get(shelf);
    const sectorLabel = sector || '';
    if (!sectors.has(sectorLabel)) sectors.set(sectorLabel, new Map());
    const chapters = sectors.get(sectorLabel);
    const label = chapter || '기타 노트';
    if (!chapters.has(label)) chapters.set(label, []);
    chapters.get(label).push(note);
  }
  const names = [...shelves.keys()].sort((a, b) => Number(b === '공통') - Number(a === '공통') || a.localeCompare(b, 'ko'));
  const groups = names.map((shelf) => {
    const sectors = [...shelves.get(shelf)].sort(([a], [b]) => a.localeCompare(b, 'ko'));
    const count = sectors.reduce((sum, [, chapters]) => sum + [...chapters.values()].reduce((n, group) => n + group.length, 0), 0);
    const sections = sectors.map(([sector, chapters]) => {
      const contents = [...chapters].map(([chapter, group]) => `<details class="domain-chapter"><summary>${esc(chapter)} <small class="muted">${group.length}편</small></summary><div class="cards">${group.map(noteCard).join('')}</div></details>`).join('');
      return sector ? `<section class="domain-sector" data-sector="${esc(sector)}"><h4>${esc(sector)}</h4>${contents}</section>` : contents;
    }).join('');
    return `<section class="domain-shelf" data-shelf="${esc(shelf)}"><h3>${noteShelfBadge(shelf)} <small class="muted">노트 ${count}편</small></h3>${sections}</section>`;
  }).join('');
  return groups + (unplaced.length ? `<div class="cards">${unplaced.map(noteCard).join('')}</div>` : '');
}

// 학습 분야(회계·재무, 경제 등)는 세부 분야 → 단계(입문·자격 수준·전문가 수준) 사다리로 보여 준다
const STAGE_KO = { 1: '입문', 2: '자격 수준', 3: '전문가 수준' };
const ladderItem = (c) => {
  const a = FIRST_ART[c.id];
  return a
    ? `<li><a href="#a-${a.id}">${esc(c.title_ko)}</a> <span class="mono muted small">${a.id}</span> ${statusPill(prog(a.id).status)}${pendingPill(a)}</li>`
    : `<li class="planned">${esc(c.title_ko)} <small>준비 중</small></li>`;
};
function renderLadder(d) {
  const all = KB.concepts.filter((c) => c.discipline === d);
  const subs = [...(KB.disciplines[d].subfields || []), ...new Set(all.map((c) => c.subfield).filter((s) => !(KB.disciplines[d].subfields || []).includes(s)))];
  return subs.map((sf) => {
    const cs = all.filter((c) => (c.subfield || '') === (sf || '')).sort((x, y) => (x.stage || 1) - (y.stage || 1) || (DEPTH[x.id] || 0) - (DEPTH[y.id] || 0) || x.id.localeCompare(y.id));
    if (!cs.length) return `<div class="ladder" data-subfield="${esc(sf)}"><h3>${esc(sf)} <small class="muted">준비 중</small></h3></div>`;
    const done = cs.filter((c) => FIRST_ART[c.id]).length;
    const stages = [1, 2, 3].map((s) => {
      const row = cs.filter((c) => (c.stage || 1) === s);
      return row.length ? `<div class="ladder-stage"><h4>${STAGE_KO[s]}</h4><ol>${row.map(ladderItem).join('')}</ol></div>` : '';
    }).join('');
    return `<div class="ladder" data-subfield="${esc(sf)}"><h3>${esc(sf)} <small class="muted">${done}/${cs.length}</small></h3><div class="ladder-stages">${stages}</div></div>`;
  }).join('');
}

function viewDomain() {
  const blocks = DOMAIN_DISC.map((d) => {
    const notes = NOTES.filter((a) => CON[a.concept].discipline === d);
    const planned = KB.concepts.filter((c) => c.discipline === d && !ART_BY_CONCEPT[c.id]);
    if (!notes.length && !planned.length) return '';
    const fieldTitle = d === 'IND' ? esc(KB.disciplines[d].ko) : discChip(d);
    const total = notes.length + planned.length;
    if (d !== 'IND') return `<section class="domain-field" data-disc="${d}"><h2>${fieldTitle} <small class="muted">노트 ${notes.length}편 / 계획 ${total}개</small></h2>${renderLadder(d)}</section>`;
    return `<section class="domain-field" data-disc="${d}"><h2>${fieldTitle} <small class="muted">노트 ${notes.length}편</small></h2>
      ${renderDomainShelves(notes)}
      ${planned.length ? `<p class="small muted">준비 중: ${planned.map((c) => esc(c.title_ko)).join(', ')}</p>` : ''}</section>`;
  }).join('');
  return `<header class="page-head"><h1>도메인 노트</h1><p class="lede">산업 도메인은 현장(업종)별 서재로, 회계·재무·경제·경영·의료·인문 같은 학습 분야는 입문 → 자격 수준 → 전문가 수준 사다리로 정리합니다. 각 노트는 그래프로 이어져 있어, 글 안의 "연결된 지식"에서 선행 지식과 쓰이는 현장을 따라갈 수 있습니다.</p></header>
  ${NOTES.length ? '' : '<p class="empty">아직 공개된 도메인 노트가 없습니다. 아래 준비 중인 주제부터 차례로 추가됩니다.</p>'}${blocks}`;
}

// 연결된 지식: 개념 그래프(선행·응용·관련)에서 자동으로 만든다. 공학 설명집에서는 도메인 쪽 연결만 보인다.
function connectedKnowledge(a) {
  const cid = a.concept;
  const isDom = (x) => DOMAIN_DISC.includes(CON[x]?.discipline);
  const keep = a.track === 'domain' ? () => true : isDom;
  const uniq = (xs) => [...new Set(xs)].filter((x) => x !== cid && CON[x] && keep(x));
  const R = KB.relations;
  const groups = [
    ['먼저 읽을 것', uniq(R.filter((r) => r.type === 'prerequisite' && r.to === cid).map((r) => r.from))],
    ['다음 단계', uniq(R.filter((r) => r.type === 'prerequisite' && r.from === cid).map((r) => r.to))],
    ['쓰이는 곳', uniq(R.filter((r) => r.type === 'application' && r.from === cid).map((r) => r.to))],
    ['이 현장에서 쓰이는 지식', uniq(R.filter((r) => r.type === 'application' && r.to === cid).map((r) => r.from))],
    ['함께 보면 좋은 것', uniq(R.filter((r) => r.type === 'related' && (r.from === cid || r.to === cid)).map((r) => (r.from === cid ? r.to : r.from)))],
  ];
  // related_articles(글 단위 연결): 도메인 노트 → 공학 설명집, 그리고 그 역방향
  const artLinks = a.track === 'domain'
    ? (a.related_articles || []).filter((id) => ART[id])
    : notesLinking(a.id).map((n) => n.id);
  const shown = new Set(groups.flatMap(([, xs]) => xs.map((x) => FIRST_ART[x]?.id).filter(Boolean)));
  const extra = artLinks.filter((id) => !shown.has(id));
  const item = (x) => {
    const c = CON[x]; const art = FIRST_ART[x];
    const meta = `${discChip(c.discipline)}${c.stage ? `<span class="chip">${STAGE_KO[c.stage]}</span>` : ''}`;
    return art
      ? `<li><a href="#a-${art.id}">${esc(c.title_ko)}</a> <span class="mono muted small">${art.id}</span> ${meta}</li>`
      : `<li class="planned">${esc(c.title_ko)} <small>준비 중</small> ${meta}</li>`;
  };
  const blocks = groups.filter(([, xs]) => xs.length).map(([label, xs]) => `<div><h3>${label}</h3><ul>${xs.map(item).join('')}</ul></div>`);
  if (extra.length) blocks.push(`<div><h3>${a.track === 'domain' ? '이어서 읽을 공학 설명집' : '이 주제와 이어지는 도메인 노트'}</h3><ul>${extra.map((id) => `<li><a href="#a-${id}">${esc(ART[id].title)}</a> <span class="mono muted small">${id}</span></li>`).join('')}</ul></div>`);
  if (!blocks.length) return '';
  return `<section class="knowledge-links" aria-label="연결된 지식"><h2>연결된 지식</h2><div class="rel-grid">${blocks.join('')}</div></section>`;
}
function viewTrends() {
  return `<header class="page-head"><h1>기술 동향</h1><p class="lede">지금 쓰이는 기술의 변화를 기준일과 함께 정리하고, 그 원리를 설명하는 기초·실무 설명집으로 연결합니다. 유효기간이 지난 브리프는 내용이 바뀌었을 수 있어 '재확인 필요'로 표시합니다.</p></header>
  ${BRIEFS.length ? `<div class="cards">${BRIEFS.map(briefCard).join('')}</div>` : '<p class="empty">아직 공개된 기술 동향 브리프가 없습니다.</p>'}`;
}
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const main = $('#main');

const store = createStore(() => { renderStorageBadge(); });
// 학습 노트 서버(Cloudflare Worker, ADR-008) 감지: 같은 주소의 api/me. 아티팩트 안에서는 확인하지 않는다.
const SERVER = window.claude?.use ? Promise.resolve({ ok: false, status: 0 }) : detectServer();
let SERVER_INFO = null;
SERVER.then((x) => { SERVER_INFO = x; renderAccount(); });
let disposers = [];
let routeToken = 0;
const cleanup = () => {
  routeToken++; disposers.forEach((d) => { try { d(); } catch (e) { console.warn(e); } }); disposers = []; };

/* ---------- 공통 조각 ---------- */
const prog = (id) => store.state.progress[id] || { status: 'unread', bookmarked: false, notes: '', last_read_at: null, review_due_at: null };
const statusByConcept = () => {
  const r = {};
  for (const c of KB.concepts) {
    const arts = ART_BY_CONCEPT[c.id];
    if (!arts) continue;
    const sts = arts.map((a) => prog(a.id).status);
    r[c.id] = sts.includes('understood') ? 'understood' : sts.includes('review') ? 'review' : sts.includes('reading') ? 'reading' : 'unread';
  }
  return r;
};
const priorities = () => computePriorities({ concepts: KB.concepts, relations: KB.relations, roles: KB.roles, selectedRoles: store.state.settings.selected_roles, statusByConcept: statusByConcept(), evidence: store.state.evidence, manual: store.state.manualPriority });

function setProgress(id, patch) {
  store.update((s) => {
    const cur = s.progress[id] || { status: 'unread', bookmarked: false, notes: '', last_read_at: null, review_due_at: null };
    s.progress[id] = { ...cur, ...patch, updated_at: new Date().toISOString() };
  });
}
const discChip = (d) => `<span class="chip disc" style="--dc:var(${DISCIPLINE_COLOR[d]})">${esc(KB.disciplines[d]?.ko || d)}</span>`;
const statusPill = (st) => `<span class="pill st-${st}">${STATUS[st].ko}</span>`;
const minutes = (a) => `<span class="chip mono">${a.reading_minutes}분</span>`;
const conceptLink = (cid) => {
  const c = CON[cid]; if (!c) return esc(cid);
  const a = FIRST_ART[cid];
  return a ? `<a href="#a-${a.id}">${esc(c.title_ko)}</a>` : `<span class="planned" title="아직 작성·검증되지 않은 개념">${esc(c.title_ko)} <small>준비 중</small></span>`;
};

function articleCard(a, { reason = '', snippet = '', query = '' } = {}) {
  const p = prog(a.id);
  let snip = '';
  if (snippet) {
    let s = esc(snippet);
    for (const t of query.trim().split(/\s+/).filter((x) => x.length >= 1)) s = s.replace(new RegExp(esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), (m) => `<mark>${m}</mark>`);
    snip = `<p class="snippet">${s}</p>`;
  }
  return `<article class="card">
    <div class="card-top"><span class="mono id">${a.id}</span>${statusPill(p.status)}${p.bookmarked ? '<span class="bm" title="북마크">★</span>' : ''}</div>
    <h3><a href="#a-${a.id}">${esc(a.title)}</a></h3>
    <p class="en">${esc(a.title_en)}</p>
    <div class="chips">${articleDisciplineChip(a)}<span class="chip">${TRACK_KO[a.track]}</span><span class="chip">${a.difficulty}</span><span class="chip mono">${a.depth.join('·')}</span>${minutes(a)}</div>
    ${reason ? `<p class="reason">${esc(reason)}</p>` : ''}${snip}
  </article>`;
}

/* ---------- 자동화 상태(content/automation.json, content/runs/*.json) ---------- */
const AUTO = KB.automation || { status: 'not_connected' };
const RUNS = KB.runs || [];
const RUN_KO = { success: '성공', partial: '부분 성공', failed: '실패', skipped: '건너뜀' };
const KIND_KO = { review: '검수', daily: '작성' };
const autoPill = () => (AUTO.status === 'connected' ? '<span class="pill ok">연동됨</span>' : '<span class="pill warn">미연동</span>');
const autoText = () => AUTO.status === 'connected'
  ? `<p class="small">예약 실행: <b>${esc(AUTO.schedule_text)}</b> · 하루 ${AUTO.per_run?.total ?? 1}편(이미 공개된 글의 빠진 선행 개념을 먼저 채움), 일요일은 새 글 대신 그 주 글을 다시 검산하는 검수 실행. 실행마다 검증 게이트와 테스트를 통과한 것만 이 페이지에 추가합니다. 실패한 초안은 공개하지 않고 기록만 남깁니다. 시각·분량·중지 변경은 Claude에게 요청하세요(예약 작업 설정을 바꿉니다).</p>`
  : '<p class="muted small">새 설명집을 작성·검증·배포하는 예약 실행이 연결되어 있지 않습니다. Claude에게 다음 설명집 작성을 요청하면 검증을 통과한 문서만 배포합니다.</p>';
function runsTable(n) {
  if (!RUNS.length) return '<p class="muted small">실행 기록(RefreshRun): 아직 없음</p>';
  const name = (id) => (ART[id] ? `<a href="#a-${id}">${esc(ART[id].title)}</a>` : esc(id));
  return `<div class="table-wrap"><table class="data"><caption>최근 실행 기록</caption><thead><tr><th>시작(UTC)</th><th>결과</th><th>공개</th><th>초안·건너뜀</th></tr></thead><tbody>${RUNS.slice(0, n).map((r) => `<tr><td class="mono small">${esc(String(r.started_at || '').slice(0, 16).replace('T', ' '))}</td><td><span class="pill ${r.status === 'success' ? 'ok' : r.status === 'failed' ? 'warn' : 'ghost'}">${RUN_KO[r.status] || esc(r.status)}</span>${r.kind === 'review' ? ' <span class="chip">검수</span>' : r.kind === 'brief' ? ' <span class="chip">동향</span>' : ''}</td><td>${(r.created || []).map(name).join(', ') || '—'}</td><td class="small">${[...(r.drafts || []).map((d) => `${esc(d)}(초안)`), ...(r.skipped || []).map((x) => `${esc(x.concept || '')}: ${esc(x.reason || '')}`), ...(r.errors || []).map((e) => `오류: ${esc(e)}`)].join('<br>') || '—'}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- 자가 채점·간격 복습 ---------- */
const QIDS = {};
for (const q of KB.questions) (QIDS[q.article_id] ||= []).push(q.qid);
const QBYID = Object.fromEntries(KB.questions.map((q) => [q.qid, q]));
const cards = () => store.state.cards || {};
const fmtDue = (iso) => { const d = Math.round((Date.parse(iso) - Date.now()) / 86400000); return d <= 0 ? '오늘' : `${d}일 뒤`; };
function gradeBar(qid) {
  const c = cards()[qid];
  return `<div class="grade" data-qid="${esc(qid)}" role="group" aria-label="스스로 채점"><span class="muted small">스스로 채점</span>${['good', 'hard', 'again'].map((g) => `<button type="button" class="btn small ghost g-${g} ${c?.last === g ? 'on' : ''}" data-g="${g}" aria-pressed="${c?.last === g}">${GRADE_KO[g]}</button>`).join('')}<span class="muted small grade-state">${c ? `다음 복습 ${fmtDue(c.due)} · ${c.reps}회 풀이` : ''}</span></div>`;
}
/** root 안의 details.qa에 채점 막대를 붙인다. qidOf(details, index) → qid */
function attachGrades(root, qidOf, onGraded) {
  root.querySelectorAll('details.qa').forEach((d, i) => {
    const qid = qidOf(d, i);
    if (!qid || d.querySelector('.grade')) return;
    d.insertAdjacentHTML('beforeend', gradeBar(qid));
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('.grade button[data-g]');
    if (!b || !root.contains(b)) return;
    const bar = b.closest('.grade'); const qid = bar.dataset.qid;
    store.update((s) => { s.cards ||= {}; s.cards[qid] = gradeCard(s.cards[qid], b.dataset.g); });
    bar.outerHTML = gradeBar(qid);
    onGraded?.(qid);
  });
}
function reviewCard() {
  const due = dueCards(cards());
  const total = Object.keys(cards()).length;
  if (!total) return `<a class="review-card" href="#interview"><span class="eyebrow mono">간격 복습</span><b>아직 채점한 문항이 없습니다</b><span class="muted small">설명집이나 Interview에서 문항을 풀고 "맞힘·헷갈림·틀림"을 고르면 ${SRS_INTERVALS.join('·')}일 간격으로 다시 나옵니다.</span></a>`;
  if (!due.length) { const next = Object.values(cards()).map((c) => c.due).sort()[0]; return `<a class="review-card" href="#review"><span class="eyebrow mono">간격 복습</span><b>오늘 복습할 문항 없음</b><span class="muted small">채점한 문항 ${total}개 · 다음 복습 ${fmtDue(next)}</span></a>`; }
  return `<a class="review-card due" href="#review"><span class="eyebrow mono">간격 복습</span><b>오늘 복습할 문항 ${due.length}개</b><span class="muted small">먼저 떠올려 보고 정답을 펼친 뒤 스스로 채점하세요 →</span></a>`;
}

/* ---------- 화면: 오늘의 읽기 ---------- */
function viewToday() {
  const st = store.state.settings;
  const now = new Date();
  const { ymd, weekday } = dateInTZ(now, st.timezone);
  const pr = priorities();
  const pick = pickToday({ articles: ARTICLES, order: ORDER, progress: store.state.progress, priorities: pr, foundationCount: st.daily_foundation_count, engineeringCount: st.daily_engineering_count });
  const reading = ARTICLES.filter((a) => prog(a.id).status === 'reading').sort((a, b) => (prog(b.id).last_read_at || '').localeCompare(prog(a.id).last_read_at || ''));
  const review = weeklyReview({ articles: ARTICLES, progress: store.state.progress, now });
  const isReviewDay = weekday === st.weekly_review_day;
  const done = ARTICLES.filter((a) => prog(a.id).status === 'understood').length;
  const plannedF = KB.concepts.filter((c) => !FIRST_ART[c.id] && FOUNDATION_DISC.includes(c.discipline)).sort((a, b) => DEPTH[a.id] - DEPTH[b.id]).slice(0, 3);
  const plannedE = pr.filter((r) => !FIRST_ART[r.concept_id] && !FOUNDATION_DISC.includes(CON[r.concept_id].discipline)).slice(0, 3);
  const emptyF = !pick.foundations.length ? '<p class="empty">공개된 기초 설명집을 모두 이해 완료로 표시했습니다. 새 설명집이 추가되면 여기에 나타납니다.</p>' : '';
  const emptyE = !pick.engineering.length ? '<p class="empty">공개된 실무 설명집을 모두 이해 완료로 표시했습니다.</p>' : '';
  return `
  <header class="page-head">
    <p class="eyebrow mono">${ymd} (${DAYS[weekday]}) · ${esc(st.timezone)}</p>
    <h1>오늘의 읽기</h1>
    <p class="lede">기초 학문 ${st.daily_foundation_count}편과 실무 기술 ${st.daily_engineering_count}편을 각자의 순서로 고릅니다. 공개 설명집 ${ARTICLES.length}편 중 ${done}편을 이해 완료로 표시했습니다.</p>
  </header>
  ${(() => { const last = RUNS.find((r) => (r.created || []).length); return last ? `<p class="new-banner">최근 추가 <span class="mono">${esc(String(last.started_at).slice(0, 10))}</span> · ${last.created.filter((id) => ART[id]).map((id) => `<a href="#a-${id}">${esc(ART[id].title)}</a>`).join(', ')}</p>` : ''; })()}
  ${reviewCard()}
  ${BRIEFS.length ? `<section class="brief-today" aria-label="최신 기술 동향"><h2>최신 기술 동향 <small><a href="#trends">전체 보기</a></small></h2>${briefCard(BRIEFS[0])}</section>` : ''}
  ${NOTES.length ? `<section class="brief-today" aria-label="최근 도메인 노트"><h2>최근 도메인 노트 <small><a href="#domain">전체 보기</a></small></h2>${noteCard(NOTES[0])}</section>` : ''}
  <section class="today-grid" aria-label="오늘의 추천">
    <div class="lane"><h2 class="lane-h">Foundations <small>선행 관계 순서</small></h2>${pick.foundations.map((x) => articleCard(x.article, { reason: x.reason })).join('')}${emptyF}</div>
    <div class="lane"><h2 class="lane-h">Engineering <small>직무·공고 우선순위</small></h2>${pick.engineering.map((x) => articleCard(x.article, { reason: x.reason })).join('')}${emptyE}</div>
  </section>
  ${reading.length ? `<section><h2>이어 읽기</h2><ul class="list">${reading.map((a) => `<li><a href="#a-${a.id}">${esc(a.title)}</a> <span class="muted">마지막으로 읽은 시각 ${new Date(prog(a.id).last_read_at || Date.now()).toLocaleString('ko-KR')}</span></li>`).join('')}</ul></section>` : ''}
  <section class="review ${isReviewDay ? 'is-day' : ''}">
    <h2>주간 복습 <small>${isReviewDay ? '오늘이 복습 요일입니다' : `복습 요일: ${DAYS[st.weekly_review_day]}요일`}</small></h2>
    ${review.length ? review.map((a) => `<details class="review-item"><summary><span class="mono id">${a.id}</span> ${esc(a.title)} ${statusPill(prog(a.id).status)}</summary><div class="prose small">${a.summaryHtml}</div><p><a href="#a-${a.id}">설명집 열기</a> · 연결: ${neighbors(a.concept, KB.relations).next.map(conceptLink).join(', ') || '없음'}</p></details>`).join('') : '<p class="empty">최근 7일 안에 읽었거나 복습 필요로 표시한 설명집이 없습니다. 설명집을 열면 읽은 기록이 남고, 여기에서 핵심 요약과 다음 개념 연결을 다시 볼 수 있습니다.</p>'}
  </section>
  <section class="queue">
    <h2>다음 설명집 후보 <small>아직 작성되지 않음</small></h2>
    <p class="muted">${AUTO.status === 'connected' ? `예약 실행(${esc(AUTO.schedule_text)})이 이 순서를 참고해 다음 설명집을 쓰고, 검증을 통과하면 위 추천에 포함됩니다.` : '자동 생성은 연결되어 있지 않습니다. 아래는 선행 관계와 우선순위로 계산한 다음 작성 순서입니다.'}</p>
    <div class="queue-cols"><ol>${plannedF.map((c) => `<li>${esc(c.title_ko)} <span class="mono muted">${c.planned_article || ''}</span></li>`).join('')}</ol><ol>${plannedE.map((r) => `<li>${esc(CON[r.concept_id].title_ko)} <span class="mono muted">${CON[r.concept_id].planned_article || ''} · ${r.final}점</span></li>`).join('')}</ol></div>
  </section>`;
}

/* ---------- 화면: Foundations / Engineering ---------- */
function curriculumBlock(disc) {
  const cs = KB.concepts.filter((c) => c.discipline === disc).sort((a, b) => DEPTH[a.id] - DEPTH[b.id] || a.title_ko.localeCompare(b.title_ko, 'ko'));
  if (!cs.length) return '';
  return `<section class="disc-block"><h2>${discChip(disc)} ${esc(KB.disciplines[disc].en)}</h2><ol class="steps">${cs.map((c) => {
    const a = FIRST_ART[c.id]; const nb = neighbors(c.id, KB.relations);
    return `<li class="${a ? 'has' : 'planned-step'}"><span class="depth mono" title="선행 깊이">D${DEPTH[c.id]}</span><div>${a ? `<a href="#a-${a.id}">${esc(c.title_ko)}</a> ${statusPill(prog(a.id).status)} ${minutes(a)}` : `${esc(c.title_ko)} <small class="muted">준비 중${c.planned_article ? ` · ${c.planned_article}` : ''}</small>`}
      ${nb.prerequisites.length ? `<p class="muted small">선행: ${nb.prerequisites.map(conceptLink).join(', ')}</p>` : ''}</div></li>`;
  }).join('')}</ol></section>`;
}
function viewFoundations() {
  return `<header class="page-head"><h1>Foundations</h1><p class="lede">채용 빈도와 무관하게 꾸준히 쌓아야 하는 기초 학문입니다. D 숫자는 선행 깊이(먼저 알아야 할 개념이 몇 단계 있는지)이며, 낮은 단계부터 읽도록 정렬했습니다.</p></header>
  <h2 class="sr-only">커리큘럼 순서</h2><ol class="order-strip">${ORDER.map((a, i) => `<li><a href="#a-${a.id}"><span class="mono">${i + 1}</span> ${esc(a.title)}</a>${statusPill(prog(a.id).status)}</li>`).join('')}</ol>
  ${FOUNDATION_DISC.map(curriculumBlock).join('')}`;
}
function viewEngineering() {
  const pr = priorities();
  const roles = store.state.settings.selected_roles;
  const rows = pr.filter((r) => !FOUNDATION_DISC.includes(CON[r.concept_id].discipline) && !DOMAIN_DISC.includes(CON[r.concept_id].discipline));
  return `<header class="page-head"><h1>Engineering</h1><p class="lede">실무 기술과 목표 직무 요구 역량입니다. 선택한 직무(${roles.length ? KB.roles.filter((r) => roles.includes(r.id)).map((r) => esc(r.name)).join(', ') : '없음'})의 관련성, 수집한 공고 근거, 학습 상태로 정렬했습니다. 직무 선택은 Skill Gap 화면에서 바꿉니다.</p></header>
  <div class="cards">${ARTICLES.filter((a) => a.track === 'engineering').map((a) => articleCard(a, { reason: `우선순위 ${pr.find((r) => r.concept_id === a.concept)?.final ?? '—'}점` })).join('')}</div>
  <section><h2>전체 실무 개념</h2><div class="table-wrap"><table class="data"><thead><tr><th>개념</th><th>분야</th><th class="num">우선순위</th><th class="num">공고 근거</th><th>설명집</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${conceptLink(r.concept_id)}</td><td>${discChip(CON[r.concept_id].discipline)}</td><td class="num">${r.final}</td><td class="num">${r.frequency === null ? '<span class="muted">미확인</span>' : `${r.evidenceCount}건`}</td><td>${FIRST_ART[r.concept_id] ? statusPill(prog(FIRST_ART[r.concept_id].id).status) : '<span class="muted">준비 중</span>'}</td></tr>`).join('')}</tbody></table></div></section>`;
}

/* ---------- 화면: 설명집 상세 ---------- */
function viewArticle(id) {
  const a = ART[id];
  if (!a) return `<header class="page-head"><h1>설명집을 찾을 수 없습니다</h1><p class="lede">${esc(id)}는 아직 공개되지 않았거나 존재하지 않는 ID입니다. <a href="#library">Library</a>에서 검색해 보세요.</p></header>`;
  const c = CON[a.concept]; const p = prog(id); const nb = neighbors(a.concept, KB.relations);
  const seq = a.track === 'foundations' ? ORDER : ARTICLES.filter((x) => x.track === a.track);
  const i = seq.findIndex((x) => x.id === id); const prev = seq[i - 1], next = seq[i + 1];
  const srcV = KB.sourceChecks || {};
  const relBlock = (label, list) => list.length ? `<div><h3>${label}</h3><ul>${list.map((x) => `<li>${conceptLink(x)}</li>`).join('')}</ul></div>` : '';
  return `<article class="article" data-id="${a.id}">
  <header class="art-head">
    <p class="eyebrow mono">${a.id} · ${TRACK_KO[a.track]} · ${esc(KB.disciplines[c.discipline].en)}</p>
    <h1>${esc(a.title)}</h1>
    <p class="en">${esc(a.title_en)}</p>
    <div class="chips">${articleDisciplineChip(a)}<span class="chip">${a.difficulty}</span><span class="chip mono" title="학습 깊이 L1 개념 · L2 원리 · L3 판단 · L4 응용">${a.depth.join('·')}</span>${minutes(a)}<span class="chip mono">v${a.version} · 검증 ${a.verified_at}</span>${a.track === 'trends' ? briefBadge(a) : ''}${pendingPill(a)}</div>
  </header>
  ${a.track === 'trends' ? `<section class="brief-links" aria-label="이어지는 설명집"><h2>이 동향을 이해하는 데 필요한 설명집</h2><ul>${(a.related_articles || []).filter((id) => ART[id]).map((id) => `<li><a href="#a-${id}">${esc(ART[id].title)}</a> <span class="mono muted">${id}</span></li>`).join('')}</ul>${briefStale(a) ? '<p class="small"><span class="pill warn">재확인 필요</span> 유효기간이 지난 브리프입니다. 최신 공식 문서에서 다시 확인하세요.</p>' : ''}</section>` : ''}
  ${a.track !== 'trends' ? connectedKnowledge(a) : ''}
  <section class="learn-card" aria-label="학습 정보">
    <div><h2>학습 목표</h2><ul>${a.objectives.map((o) => `<li>${esc(o)}</li>`).join('')}</ul></div>
    <div><h2>선행 지식</h2><ul>${(a.prerequisites || []).map((o) => `<li>${esc(o)}</li>`).join('')}</ul>${(a.roles || []).length ? `<h2>관련 직무</h2><p>${a.roles.map(esc).join(', ')}</p>` : ''}</div>
  </section>
  <section class="progress-bar" aria-label="내 학습 상태">
    <fieldset class="seg"><legend>학습 상태</legend>${STATUS_KEYS.map((k) => `<label><input type="radio" name="st" value="${k}" ${p.status === k ? 'checked' : ''}><span>${STATUS[k].ko}</span></label>`).join('')}</fieldset>
    <button type="button" class="btn ${p.bookmarked ? 'on' : ''}" id="bm-btn" aria-pressed="${p.bookmarked}">${p.bookmarked ? '★ 북마크됨' : '☆ 북마크'}</button>
    <label class="inline" for="review-sel">복습 예약 <select id="review-sel"><option value="">없음</option><option value="3">3일 후</option><option value="7">7일 후</option><option value="14">14일 후</option></select></label>
    <span class="muted small" id="quiz-info"></span>
    <span class="muted small" id="review-info">${p.review_due_at ? `예약됨: ${new Date(p.review_due_at).toLocaleDateString('ko-KR')}` : ''}</span>
  </section>
  <div class="level-bar" role="group" aria-label="학습 단계">
    <span class="muted small">학습 단계</span>
    <fieldset class="seg" id="lvl-seg"><legend>학습 단계</legend>${[[1, '1 입문'], [2, '2 기본'], [3, '3 심화']].map(([v, t]) => `<label><input type="radio" name="lvl" value="${v}"><span>${t}</span></label>`).join('')}</fieldset>
    <span class="muted small" id="lvl-note"></span>
  </div>
  <div class="art-layout">
    <nav class="toc" aria-label="목차"><details open><summary>목차</summary><ol>${a.toc.map((t) => `<li data-level="${t.level || 3}"><a href="#a-${a.id}" data-target="${t.id}">${esc(t.text)}</a></li>`).join('')}</ol></details></nav>
    <div class="prose" id="prose">${a.html}</div>
  </div>
  <section class="sources" aria-labelledby="src-h"><h2 id="src-h">참고 자료 및 검증</h2><ol>${a.sources.map((s) => {
    const chk = s.url ? srcV[s.url] : null;
    const badge = !s.url ? '<span class="pill ghost">서지 정보</span>' : chk?.ok ? `<span class="pill ok" title="${esc(chk.note || '')}">링크 확인 ${esc(chk.date)}</span>` : '<span class="pill warn">링크 미확인</span>';
    return `<li>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>` : esc(s.title)} <span class="chip">${esc(s.source_type)}</span> ${badge}</li>`;
  }).join('')}</ol><p class="muted small">서지 정보는 교재·논문의 출판 정보이며 URL을 만들어 넣지 않았습니다. 링크 확인 표시는 해당 날짜에 페이지가 열리고 제목이 일치함을 확인했다는 뜻입니다.</p></section>
  ${a.track === 'domain' ? '' : `<section class="relations" aria-label="관련 개념"><h2>개념 연결</h2><div class="rel-grid">${relBlock('선행 개념', nb.prerequisites)}${relBlock('후속 개념', nb.next)}${relBlock('응용되는 곳', nb.applications)}${relBlock('이 개념에 기반', nb.appliedFrom)}${relBlock('관련 개념', nb.related)}</div></section>`}
  <section class="explain"><h2><label for="explain">30초 설명</label></h2>
    <p class="muted small">면접관에게 30초 안에 설명한다고 생각하고 자기 말로 써 보세요. 학습 목표를 다 덮었는지가 기준입니다.</p>
    <textarea id="explain" rows="4" placeholder="예: Big-O는 입력이 커질 때 비용이 어떤 속도로 늘어나는지를 상수배를 빼고 비교하는 표기다. …"></textarea>
    <div class="row"><button type="button" class="btn" id="explain-fb" hidden>Claude에게 피드백 받기</button><span class="muted small" id="explain-state" aria-live="polite"></span></div>
    <p class="muted small" id="explain-setup" hidden></p>
    <div id="explain-out" class="feedback" aria-live="polite" hidden></div></section>
  <section class="notes"><h2><label for="notes">내 메모</label></h2><textarea id="notes" rows="4" placeholder="내 언어로 요약하거나, 면접에서 말할 문장을 적어 두세요."></textarea><p class="muted small" id="notes-state" aria-live="polite"></p></section>
  <nav class="pager" aria-label="이전·다음 학습">${prev ? `<a href="#a-${prev.id}" class="prev">← ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="#a-${next.id}" class="next">${esc(next.title)} →</a>` : '<span></span>'}</nav>
  </article>`;
}
const LEVEL_KO = { 1: '입문', 2: '기본', 3: '심화' };
function wireLevel(id) {
  const a = ART[id];
  const apply = (lv) => {
    $('#prose').dataset.showLevel = lv;
    $('.toc').dataset.showLevel = lv;
    main.querySelectorAll('input[name="lvl"]').forEach((r) => { r.checked = Number(r.value) === lv; });
    const hidden = a.toc.filter((t) => (t.level || 3) > lv).length;
    const note = $('#lvl-note');
    note.innerHTML = '';
    if (hidden) {
      note.append(`${LEVEL_KO[lv]} 단계에서는 ${hidden}개 절을 접어 두었습니다. `);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'linkish'; b.textContent = `${LEVEL_KO[lv + 1]} 단계로 더 보기 →`;
      b.addEventListener('click', () => set(lv + 1)); note.append(b);
    } else note.textContent = '모든 절을 보고 있습니다.';
  };
  const set = (lv) => {
    setProgress(id, { level: lv });
    store.update((s) => { s.settings.reading_level = lv; });
    apply(lv);
  };
  apply(prog(id).level || store.state.settings.reading_level || 1);
  main.querySelectorAll('input[name="lvl"]').forEach((r) => r.addEventListener('change', () => set(Number(r.value))));
}
function wireExplain(id) {
  const a = ART[id];
  const ta = $('#explain'), out = $('#explain-out'), st = $('#explain-state'), btn = $('#explain-fb');
  const p = prog(id);
  ta.value = p.explanation || '';
  const showFb = (fb) => { if (!fb) return; out.hidden = false; out.textContent = fb.text; st.textContent = `마지막 피드백 ${new Date(fb.at).toLocaleString('ko-KR')}`; };
  showFb(p.feedback);
  let t; ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => setProgress(id, { explanation: ta.value.slice(0, EXPLAIN_MAX) }), 600); });
  // 피드백 엔진(ADR-007·008), 먼저 맞는 것을 쓴다:
  //  1) Claude 아티팩트 안: sample(아티팩트는 외부 호출을 막는다)
  //  2) 학습 노트 서버에 로그인: 같은 주소의 /api/feedback(Cloudflare Workers AI)
  //  3) 로그인 전: 로그인 안내, 서버가 없는 주소(GitHub Pages 등): 사용 불가 안내
  const tok = routeToken;
  const samplePromise = window.claude?.use ? window.claude.use('sample').catch(() => null) : Promise.resolve(null);
  Promise.all([samplePromise, SERVER]).then(([sample, srv]) => {
    if (tok !== routeToken) return;
    const useServer = !sample && srv.ok && srv.feedback;
    if (!sample && !useServer) {
      const setup = $('#explain-setup');
      setup.innerHTML = srv.login
        ? `AI 피드백은 로그인한 회원만 쓸 수 있습니다. <a href="${esc(loginUrl())}" class="login-link">로그인 / 가입</a>(이메일로 받은 일회용 코드로 로그인)`
        : '이 주소에서는 AI 피드백을 쓸 수 없습니다. 학습 노트 서버 주소에서 로그인하면 쓸 수 있습니다.';
      setup.hidden = false;
      return;
    }
    const engine = sample
      ? (prompt, onText) => sample(prompt, { onText: ({ text: tx }) => onText(tx), cache: false })
      : (prompt, onText, text) => workerGenerate(apiUrl('').replace(/\/$/, ''), a, text, { onText });
    btn.textContent = sample ? 'Claude에게 피드백 받기' : `AI 피드백 받기${srv.model ? ` (${srv.model})` : ''}`;
    btn.hidden = false;
    btn.addEventListener('click', async () => {
      const text = ta.value.trim();
      if (text.length < EXPLAIN_MIN) { st.textContent = `${EXPLAIN_MIN}자 이상 써야 피드백할 수 있습니다.`; return; }
      setProgress(id, { explanation: text.slice(0, EXPLAIN_MAX) });
      btn.disabled = true; st.textContent = '피드백을 받는 중…'; out.hidden = false; out.textContent = '';
      try {
        const res = await engine(feedbackPrompt(a, text), (tx) => { if (tok === routeToken) out.textContent = tx; }, text);
        const fb = { text: res.text, at: new Date().toISOString() };
        setProgress(id, { feedback: fb });
        if (tok === routeToken) showFb(fb);
      } catch (e) {
        if (tok !== routeToken) return;
        out.textContent = '';
        out.hidden = true;
        st.textContent = sample ? feedbackError(e) : e.message;
        if (e?.code === 'not_granted') btn.hidden = true;
      } finally { btn.disabled = false; }
    });
  });
}
function wireArticle(id) {
  const a = ART[id]; if (!a) return;
  // 읽기 기록(상태는 바꾸지 않음: 사용자가 직접 변경)
  store.update((s) => {
    const cur = s.progress[id] || { status: 'unread', bookmarked: false, notes: '', last_read_at: null, review_due_at: null };
    s.progress[id] = { ...cur, last_read_at: new Date().toISOString() };
    const last = s.readLog[s.readLog.length - 1];
    if (!last || last.id !== id || Date.now() - Date.parse(last.at) > 30 * 60000) s.readLog.push({ id, at: new Date().toISOString() });
    s.readLog = s.readLog.slice(-300);
  });
  const showQuiz = () => {
    const st = quizStats(QIDS[id] || [], cards());
    $('#quiz-info').textContent = st.total ? `문항 ${st.total}개 중 채점 ${st.graded} · 맞힘 ${st.mastered}` : '';
    return st;
  };
  showQuiz();
  attachGrades($('#prose'), (d) => d.dataset.qid, showQuiz);
  wireLevel(id);
  main.querySelectorAll('input[name="st"]').forEach((r) => r.addEventListener('change', () => {
    setProgress(id, { status: r.value });
    const st = showQuiz();
    if (r.value === 'understood' && st.total && st.mastered < st.total) $('#quiz-info').textContent += ` — 아직 맞히지 않은 문항 ${st.total - st.mastered}개가 있습니다. 12절에서 풀어 보면 이해를 확인할 수 있습니다.`;
  }));
  wireExplain(id);
  $('#bm-btn').addEventListener('click', (e) => { const on = !prog(id).bookmarked; setProgress(id, { bookmarked: on }); e.currentTarget.classList.toggle('on', on); e.currentTarget.setAttribute('aria-pressed', on); e.currentTarget.textContent = on ? '★ 북마크됨' : '☆ 북마크'; });
  $('#review-sel').addEventListener('change', (e) => { const d = Number(e.target.value); const due = d ? new Date(Date.now() + d * 86400000).toISOString() : null; setProgress(id, { review_due_at: due }); $('#review-info').textContent = due ? `예약됨: ${new Date(due).toLocaleDateString('ko-KR')}` : ''; });
  const ta = $('#notes'); ta.value = prog(id).notes || '';
  let t; ta.addEventListener('input', () => { clearTimeout(t); $('#notes-state').textContent = '입력 중…'; t = setTimeout(() => { setProgress(id, { notes: ta.value.slice(0, 5000) }); $('#notes-state').textContent = '저장됨'; }, 600); });
  main.querySelectorAll('.toc a[data-target]').forEach((l) => l.addEventListener('click', (e) => { e.preventDefault(); const el = document.getElementById(l.dataset.target); el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el?.focus({ preventScroll: true }); }));
  // 시각화: 화면 가까이 왔을 때만 로드
  const io = new IntersectionObserver((ents) => {
    for (const en of ents) if (en.isIntersecting) { io.unobserve(en.target); const tok = routeToken; mountViz(en.target).then((v) => { if (tok !== routeToken) v.dispose(); else disposers.push(() => v.dispose()); }); }
  }, { rootMargin: '300px' });
  main.querySelectorAll('.viz[data-viz]').forEach((el) => { el.innerHTML = '<p class="viz-loading">시각화를 불러오는 중…</p>'; io.observe(el); });
  // 선언형 인터랙티브 시각화(Interactive Knowledge Engine): 화면 가까이 오면 정적 결과를 조작 화면으로 바꾼다
  const ivzIo = new IntersectionObserver((ents) => {
    for (const en of ents) if (en.isIntersecting) { ivzIo.unobserve(en.target); try { const b = mountIvz(en.target); disposers.push(() => b.dispose()); } catch (e) { console.warn('[ekb ivz]', e); } }
  }, { rootMargin: '300px' });
  main.querySelectorAll('.ivz[data-ivz]').forEach((el) => ivzIo.observe(el));
  disposers.push(() => ivzIo.disconnect());
  // 직접 해보기: 정적 결과(빌드 시 계산)를 슬라이더·코드 편집 화면으로 바꾼다
  main.querySelectorAll('.play[data-play]').forEach((el) => { const pl = mountPlay(el); disposers.push(() => pl.dispose()); });
  disposers.push(() => io.disconnect());
}

/* ---------- 화면: Library ---------- */
const libState = { q: '', disc: '', track: '', diff: '', mins: '', role: '', status: '', bm: false, sort: 'relevance' };
function viewLibrary() {
  const opt = (v, t, cur) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(t)}</option>`;
  const roleNames = [...new Set(ARTICLES.flatMap((a) => a.roles || []))];
  return `<header class="page-head"><h1>Library</h1><p class="lede">공개된 설명집 전체입니다. 한글·영문 제목, 별칭, 태그, 본문을 검색합니다. 띄어쓰기는 달라도 찾습니다.</p></header>
  <form class="filters" id="lib-form" role="search">
    <label class="grow" for="lib-q"><span class="sr-only">검색어</span><input id="lib-q" type="search" placeholder="예: 신뢰구간, cosine, B-Tree, 인덱스" value="${esc(libState.q)}" autocomplete="off"></label>
    <select id="lib-disc" aria-label="학문">${opt('', '모든 학문', libState.disc)}${DISC_ORDER.map((d) => opt(d, KB.disciplines[d].ko, libState.disc)).join('')}</select>
    <select id="lib-track" aria-label="트랙">${opt('', '모든 트랙', libState.track)}${opt('foundations', 'Foundations', libState.track)}${opt('engineering', 'Engineering', libState.track)}${opt('trends', '기술 동향', libState.track)}${opt('domain', '도메인 노트', libState.track)}</select>
    <select id="lib-diff" aria-label="난이도">${opt('', '모든 난이도', libState.diff)}${['입문', '중급', '심화'].map((d) => opt(d, d, libState.diff)).join('')}</select>
    <select id="lib-mins" aria-label="읽기 시간">${opt('', '모든 분량', libState.mins)}${opt('15', '15분 이하', libState.mins)}${opt('30', '30분 이하', libState.mins)}</select>
    <select id="lib-role" aria-label="직무">${opt('', '모든 직무', libState.role)}${roleNames.map((r) => opt(r, r, libState.role)).join('')}</select>
    <select id="lib-status" aria-label="학습 상태">${opt('', '모든 상태', libState.status)}${STATUS_KEYS.map((k) => opt(k, STATUS[k].ko, libState.status)).join('')}</select>
    <label class="inline" for="lib-bm"><input id="lib-bm" type="checkbox" ${libState.bm ? 'checked' : ''}> 북마크만</label>
    <select id="lib-sort" aria-label="정렬">${opt('relevance', '관련도·추천순', libState.sort)}${opt('title', '제목순', libState.sort)}${opt('minutes', '짧은 글부터', libState.sort)}${opt('recent', '최근 읽은 순', libState.sort)}${opt('updated', '최근 갱신 순', libState.sort)}</select>
  </form>
  <p class="muted" id="lib-count" aria-live="polite"></p>
  <div class="cards" id="lib-results"></div>`;
}
function wireLibrary() {
  const form = $('#lib-form');
  const run = () => {
    Object.assign(libState, { q: $('#lib-q').value, disc: $('#lib-disc').value, track: $('#lib-track').value, diff: $('#lib-diff').value, mins: $('#lib-mins').value, role: $('#lib-role').value, status: $('#lib-status').value, bm: $('#lib-bm').checked, sort: $('#lib-sort').value });
    let res = search(INDEX, libState.q).map((r) => ({ ...r, a: ART[r.id] }));
    res = res.filter(({ a }) => (!libState.disc || CON[a.concept].discipline === libState.disc) && (!libState.track || a.track === libState.track) && (!libState.diff || a.difficulty === libState.diff) && (!libState.mins || a.reading_minutes <= Number(libState.mins)) && (!libState.role || (a.roles || []).includes(libState.role)) && (!libState.status || prog(a.id).status === libState.status) && (!libState.bm || prog(a.id).bookmarked));
    const s = libState.sort;
    if (s === 'title') res.sort((x, y) => x.a.title.localeCompare(y.a.title, 'ko'));
    else if (s === 'minutes') res.sort((x, y) => x.a.reading_minutes - y.a.reading_minutes);
    else if (s === 'recent') res.sort((x, y) => (prog(y.id).last_read_at || '').localeCompare(prog(x.id).last_read_at || ''));
    else if (s === 'updated') res.sort((x, y) => y.a.updated_at.localeCompare(x.a.updated_at));
    else if (!libState.q) res.sort((x, y) => ORDER.indexOf(x.a) - ORDER.indexOf(y.a));
    $('#lib-count').textContent = `${res.length}편${libState.q ? ` · "${libState.q}" 검색 결과` : ''}`;
    $('#lib-results').innerHTML = res.length ? res.map((r) => articleCard(r.a, { snippet: r.snippet, query: libState.q })).join('') : '<p class="empty">조건에 맞는 설명집이 없습니다. 검색어를 줄이거나 필터를 해제해 보세요. 아직 작성되지 않은 주제일 수도 있습니다(개념 탐색에서 "준비 중" 개념 확인).</p>';
  };
  form.addEventListener('input', run); form.addEventListener('change', run);
  run();
}

/* ---------- 화면: 개념 탐색 ---------- */
// 3D 지도(개념이 늘어 읽기 어려워져 2026-12-10 제거)를 대신한다. 분야별 목록 + 고른 개념의 학습 경로(선행 개념을 배울 순서).
const exState = { sel: null, q: '', hidePlanned: false };
const conceptMatches = (c, q) => !q || `${c.title_ko} ${c.title_en} ${c.id}`.toLowerCase().includes(q);
function viewExplore() {
  const stc = statusByConcept();
  const groups = DISC_ORDER.map((d) => {
    const cs = KB.concepts.filter((c) => c.discipline === d).sort((a, b) => DEPTH[a.id] - DEPTH[b.id] || a.title_ko.localeCompare(b.title_ko, 'ko'));
    if (!cs.length) return '';
    const withArt = cs.filter((c) => FIRST_ART[c.id]).length;
    const done = cs.filter((c) => stc[c.id] === 'understood').length;
    return `<details class="ex-disc" data-disc="${d}" open><summary><i class="dot" style="background:var(${DISCIPLINE_COLOR[d]})"></i><b>${esc(KB.disciplines[d].ko)}</b><span class="muted small">이해 ${done} / 설명집 ${withArt} / 개념 ${cs.length}</span><span class="ex-bar" aria-hidden="true"><i style="width:${withArt ? Math.round((done / withArt) * 100) : 0}%"></i></span></summary>
      <ul class="ex-items">${cs.map((c) => `<li data-cid="${c.id}"${FIRST_ART[c.id] ? '' : ' data-planned="1"'}><button type="button" class="ex-item" data-cid="${c.id}" aria-pressed="false"><span class="ex-t">${esc(c.title_ko)}</span><span class="ex-meta">${FIRST_ART[c.id] ? statusPill(stc[c.id]) : '<span class="pill ghost">준비 중</span>'}<small class="muted">단계 ${DEPTH[c.id]}</small></span></button></li>`).join('')}</ul></details>`;
  }).join('');
  return `<header class="page-head"><h1>개념 탐색</h1><p class="lede">개념 ${KB.concepts.length}개를 분야별로 묶었습니다. 개념을 고르면 <b>그 개념까지 가는 학습 경로</b>(먼저 알아야 할 개념을 배울 순서대로)와 다음에 이어 배울 개념을 보여 줍니다. 단계는 선행 깊이(0 = 선행 개념 없음)입니다.</p></header>
  <div class="ex-tools" role="search"><label for="ex-q" class="sr-only">개념 이름 검색</label><input id="ex-q" type="search" placeholder="개념 이름으로 찾기 (예: 엔트로피, B-tree)" value="${esc(exState.q)}" autocomplete="off"><label class="inline"><input type="checkbox" id="ex-hide" ${exState.hidePlanned ? 'checked' : ''}> 준비 중 개념 숨기기</label><span class="muted small" id="ex-count" aria-live="polite"></span></div>
  <div class="ex-wrap"><div class="ex-list">${groups}</div><aside id="ex-detail" class="ex-detail" aria-live="polite"></aside></div>`;
}
function exDetail(id) {
  if (!id || !CON[id]) return '<p class="muted">왼쪽에서 개념을 고르세요. 그 개념을 이해하려면 무엇부터 읽어야 하는지 순서대로 보여 줍니다.</p>';
  const c = CON[id]; const nb = neighbors(id, KB.relations); const a = FIRST_ART[id]; const stc = statusByConcept();
  const path = learningPath(id, KB.relations, DEPTH);
  const pathArts = path.filter((x) => FIRST_ART[x]);
  const doneN = pathArts.filter((x) => stc[x] === 'understood').length;
  const nextUp = pathArts.find((x) => stc[x] !== 'understood');
  const pick = (cid) => `<button type="button" class="linkish" data-cid="${cid}">${esc(CON[cid]?.title_ko || cid)}</button>`;
  const chips = (ids) => (ids.length ? ids.map(pick).join(' · ') : '<span class="muted">없음</span>');
  return `<p class="eyebrow">${discChip(c.discipline)} <span class="muted small">단계 ${DEPTH[id]}</span></p><h2>${esc(c.title_ko)}</h2><p class="en">${esc(c.title_en)}</p>
    ${a ? `<p>${statusPill(stc[id])} <a class="btn small" href="#a-${a.id}">설명집 읽기</a></p>` : `<p class="muted">설명집 준비 중${c.planned_article ? ` (${esc(c.planned_article)})` : ''}</p>`}
    <h3>학습 경로 <small class="muted">${path.length ? `선행 ${path.length}개 · 설명집 ${pathArts.length}편 중 ${doneN}편 이해` : '선행 개념 없음, 바로 읽을 수 있습니다'}</small></h3>
    ${nextUp ? `<p class="small">다음에 읽을 것: <a href="#a-${FIRST_ART[nextUp].id}">${esc(CON[nextUp].title_ko)}</a></p>` : ''}
    ${path.length ? `<ol class="ex-path">${path.map((x) => `<li class="${stc[x] === 'understood' ? 'done' : ''}">${pick(x)} ${FIRST_ART[x] ? statusPill(stc[x]) : '<span class="pill ghost">준비 중</span>'} <small class="muted">단계 ${DEPTH[x]}</small></li>`).join('')}<li class="here"><b>${esc(c.title_ko)}</b></li></ol>` : ''}
    <dl class="kv"><dt>바로 위 선행</dt><dd>${chips(nb.prerequisites)}</dd><dt>다음에 배울 개념</dt><dd>${chips(nb.next)}</dd><dt>응용</dt><dd>${chips(nb.applications)}</dd><dt>관련</dt><dd>${chips([...nb.related, ...nb.appliedFrom])}</dd></dl>`;
}
function wireExplore() {
  const list = $('.ex-list'), detail = $('#ex-detail');
  const select = (id, { scroll = false } = {}) => {
    exState.sel = id;
    detail.innerHTML = exDetail(id);
    list.querySelectorAll('.ex-item').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cid === id)));
    const item = list.querySelector(`li[data-cid="${id}"]`);
    if (item) { item.hidden = false; item.closest('details').open = true; }
    if (scroll && window.matchMedia('(max-width: 900px)').matches) detail.scrollIntoView({ block: 'start' });
  };
  const filter = () => {
    const q = exState.q.trim().toLowerCase(); let n = 0;
    list.querySelectorAll('.ex-disc').forEach((g) => {
      let vis = 0;
      g.querySelectorAll('li[data-cid]').forEach((li) => {
        const show = conceptMatches(CON[li.dataset.cid], q) && !(exState.hidePlanned && li.dataset.planned);
        li.hidden = !show; if (show) vis++;
      });
      g.hidden = !vis; if (q && vis) g.open = true; n += vis;
    });
    $('#ex-count').textContent = `${n}개 표시`;
  };
  $('#ex-q').addEventListener('input', (e) => { exState.q = e.target.value; filter(); });
  $('#ex-hide').addEventListener('change', (e) => { exState.hidePlanned = e.target.checked; filter(); });
  main.querySelector('.ex-wrap').addEventListener('click', (e) => { const b = e.target.closest('[data-cid]'); if (b && b.tagName === 'BUTTON') select(b.dataset.cid, { scroll: b.classList.contains('ex-item') }); });
  filter();
  select(exState.sel);
}

/* ---------- 화면: Skill Gap ---------- */
let gapDraft = null;
function viewGap() {
  const st = store.state; const pr = priorities();
  const postings = new Map(); for (const e of st.evidence) if (!postings.has(e.dedup_key)) postings.set(e.dedup_key, e);
  const activeN = [...postings.values()].filter((p) => p.posting_status !== 'closed').length;
  return `<header class="page-head"><h1>Skill Gap</h1><p class="lede">목표 직무의 요구 역량과 내 학습 상태의 차이입니다. 점수 = 0.35×직무관련성 + 0.25×공고빈도 + 0.25×역량공백 + 0.15×선행개념중요도(각 0~100). 학습 효과나 합격 가능성을 뜻하지 않는 휴리스틱입니다.</p></header>
  <section><h2>목표 직무</h2><div class="role-picks">${KB.roles.map((r) => `<label class="inline"><input type="checkbox" class="role-cb" value="${r.id}" ${st.settings.selected_roles.includes(r.id) ? 'checked' : ''}> ${esc(r.name)}</label>`).join('')}</div>
  <p class="muted small">직무관련성은 명세서에 적힌 목표 직무를 기준으로 한 수동 가중치이며 공고 근거가 아닙니다. 공고빈도는 아래에서 붙여넣은 실제 공고(활성 ${activeN}건, 같은 공고는 1회 집계)로만 계산합니다.${activeN ? '' : ' 공고가 없으면 빈도를 "미확인"으로 두고 나머지 세 항목의 가중치를 비례 재조정합니다.'}</p></section>
  <section><h2>우선순위</h2><div class="table-wrap"><table class="data" id="gap-table"><thead><tr><th>개념</th><th class="num">직무관련성</th><th class="num">공고빈도</th><th class="num">역량공백</th><th class="num">선행중요도</th><th class="num">계산 점수</th><th>수동 지정</th><th>설명집</th></tr></thead><tbody>${pr.map((r) => `<tr><td>${conceptLink(r.concept_id)}</td><td class="num">${r.relevance}</td><td class="num">${r.frequency === null ? '<span class="muted">미확인</span>' : `${r.frequency} <small class="muted">(${r.evidenceCount}건)</small>`}</td><td class="num">${r.gap}</td><td class="num">${r.prereq}</td><td class="num"><b>${r.score}</b></td><td><input type="number" class="manual" min="0" max="100" step="1" data-cid="${r.concept_id}" value="${r.manual ?? ''}" aria-label="${esc(CON[r.concept_id].title_ko)} 수동 우선순위" placeholder="—"></td><td>${FIRST_ART[r.concept_id] ? statusPill(prog(FIRST_ART[r.concept_id].id).status) : '<span class="muted small">준비 중</span>'}</td></tr>`).join('')}</tbody></table></div><p class="muted small">수동 지정 값(0~100)이 있으면 계산 점수 대신 정렬에 쓰입니다. 비우면 계산 점수로 돌아갑니다.</p></section>
  <section class="jd"><h2>채용공고 근거 추가</h2><p class="muted">공고 본문을 붙여넣으면 개념 별칭과 대조해 요구 역량을 찾고, "자격요건/필수"·"우대" 제목 아래에 있는지로 필수/우대/미확인을 구분합니다. 저장 전에 결과를 확인할 수 있습니다.</p>
    <form id="jd-form" class="jd-form">
      <label for="jd-company">회사<input id="jd-company" maxlength="100" required></label>
      <label for="jd-title">공고 제목<input id="jd-title" maxlength="150" required></label>
      <label for="jd-url">공고 URL (선택, https)<input id="jd-url" type="url" placeholder="https://"></label>
      <label for="jd-status">상태<select id="jd-status"><option value="active">활성</option><option value="closed">마감</option></select></label>
      <label for="jd-text" class="full">공고 본문<textarea id="jd-text" rows="7" placeholder="자격요건&#10;- PostgreSQL 기반 서비스 개발 경험&#10;우대사항&#10;- RAG 파이프라인 구축 경험"></textarea></label>
      <div class="full row"><button type="button" class="btn" id="jd-analyze">분석</button><span class="muted small" id="jd-msg" aria-live="polite"></span></div>
    </form>
    <div id="jd-preview"></div></section>
  <section><h2>수집한 근거 <small>${postings.size}개 공고 · ${st.evidence.length}개 매칭</small></h2>${postings.size ? `<div class="table-wrap"><table class="data"><thead><tr><th>공고</th><th>상태</th><th>매칭 개념(요구 유형)</th><th>수집일</th><th></th></tr></thead><tbody>${[...postings.entries()].map(([k, p]) => { const ev = st.evidence.filter((e) => e.dedup_key === k); return `<tr><td>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.company)} · ${esc(p.title)}</a>` : `${esc(p.company)} · ${esc(p.title)}`}</td><td><button type="button" class="btn small toggle-post" data-key="${esc(k)}">${p.posting_status === 'closed' ? '마감' : '활성'}</button></td><td>${ev.map((e) => `<span class="chip req-${e.requirement_type}" title="${esc(e.evidence_text)}">${esc(CON[e.concept_id]?.title_ko || e.concept_id)} · ${{ required: '필수', preferred: '우대', unknown: '미확인' }[e.requirement_type]}</span>`).join(' ')}</td><td class="mono small">${esc(p.observed_at.slice(0, 10))}</td><td><button type="button" class="btn small ghost del-post" data-key="${esc(k)}">삭제</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">아직 수집한 공고가 없습니다. 관심 공고 본문을 위 양식에 붙여넣으면 근거 문장과 함께 저장됩니다.</p>'}</section>`;
}
function wireGap() {
  main.querySelectorAll('.role-cb').forEach((cb) => cb.addEventListener('change', () => { store.update((s) => { s.settings.selected_roles = [...main.querySelectorAll('.role-cb:checked')].map((x) => x.value); }); route(); }));
  main.querySelectorAll('.manual').forEach((inp) => inp.addEventListener('change', () => {
    const v = inp.value === '' ? null : Math.max(0, Math.min(100, Number(inp.value)));
    store.update((s) => { if (v === null || Number.isNaN(v)) delete s.manualPriority[inp.dataset.cid]; else s.manualPriority[inp.dataset.cid] = v; });
    route();
  }));
  main.querySelectorAll('.del-post').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.armed) { store.update((s) => { s.evidence = s.evidence.filter((e) => e.dedup_key !== b.dataset.key); }); route(); }
    else { b.dataset.armed = '1'; b.textContent = '정말 삭제'; b.classList.add('danger'); }
  }));
  main.querySelectorAll('.toggle-post').forEach((b) => b.addEventListener('click', () => { store.update((s) => { s.evidence.forEach((e) => { if (e.dedup_key === b.dataset.key) e.posting_status = e.posting_status === 'closed' ? 'active' : 'closed'; }); }); route(); }));
  $('#jd-analyze').addEventListener('click', () => {
    const company = $('#jd-company').value.trim(), title = $('#jd-title').value.trim(), url = $('#jd-url').value.trim(), text = $('#jd-text').value, status = $('#jd-status').value;
    const msg = $('#jd-msg');
    if (!company || !title || text.trim().length < 20) { msg.textContent = '회사, 공고 제목, 공고 본문(20자 이상)을 입력하세요.'; return; }
    if (url && !/^https:\/\//.test(url)) { msg.textContent = 'URL은 https://로 시작해야 합니다. 없으면 비워 두세요.'; return; }
    const key = dedupKey({ company, title, text });
    const dup = store.state.evidence.some((e) => e.dedup_key === key);
    const matches = matchJobText(text, KB.concepts);
    gapDraft = { company, title, url, status, key, matches };
    msg.textContent = dup ? '같은 회사·제목의 공고가 이미 있습니다. 저장하면 기존 근거를 이 결과로 교체합니다(중복 집계 안 함).' : `${matches.length}개 개념이 매칭되었습니다.`;
    $('#jd-preview').innerHTML = matches.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>포함</th><th>개념</th><th>요구 유형</th><th>근거 문장</th></tr></thead><tbody>${matches.map((m, i) => `<tr><td><input type="checkbox" class="jd-inc" data-i="${i}" checked aria-label="포함"></td><td>${esc(CON[m.concept_id].title_ko)}<br><small class="muted">일치: ${esc(m.alias)}</small></td><td><select class="jd-req" data-i="${i}" aria-label="요구 유형">${['required', 'preferred', 'unknown'].map((t) => `<option value="${t}" ${m.requirement_type === t ? 'selected' : ''}>${{ required: '필수', preferred: '우대', unknown: '미확인' }[t]}</option>`).join('')}</select></td><td class="small">${esc(m.evidence_text)}</td></tr>`).join('')}</tbody></table></div><button type="button" class="btn" id="jd-save">근거 저장</button>` : '<p class="empty">매칭된 개념이 없습니다. 개념 별칭에 없는 기술이면 아직 지식 그래프에 없는 주제일 수 있습니다.</p>';
    $('#jd-save')?.addEventListener('click', () => {
      const now = new Date().toISOString();
      const rows = gapDraft.matches.map((m, i) => ({ m, i })).filter(({ i }) => main.querySelector(`.jd-inc[data-i="${i}"]`).checked).map(({ m, i }) => ({
        id: `${gapDraft.key}|${m.concept_id}`, job_id: gapDraft.key, dedup_key: gapDraft.key, concept_id: m.concept_id,
        requirement_type: main.querySelector(`.jd-req[data-i="${i}"]`).value, evidence_text: m.evidence_text, observed_at: now,
        company: gapDraft.company, title: gapDraft.title, url: gapDraft.url, posting_status: gapDraft.status,
      }));
      store.update((s) => { s.evidence = s.evidence.filter((e) => e.dedup_key !== gapDraft.key).concat(rows); });
      gapDraft = null; route();
    });
  });
}

/* ---------- 화면: Interview ---------- */
const ivState = { type: '', disc: '', due: false };
function viewInterview() {
  const qs = KB.questions.filter((q) => ART[q.article_id]);
  return `<header class="page-head"><h1>Interview</h1><p class="lede">설명집에서 모은 문항 ${qs.length}개입니다. 개념 설명형은 정의와 원리를, 선택 근거형은 대안 비교를, 실무 응용형은 상황 판단을 묻습니다. 먼저 소리 내어 답해 본 뒤 정답을 펼치세요.</p></header>
  <div class="filters"><select id="iv-type" aria-label="문항 유형"><option value="">모든 유형</option>${Object.entries(TYPE_KO).map(([k, v]) => `<option value="${k}" ${ivState.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
  <select id="iv-disc" aria-label="학문"><option value="">모든 학문</option>${DISC_ORDER.filter((d) => ARTICLES.some((a) => CON[a.concept].discipline === d)).map((d) => `<option value="${d}" ${ivState.disc === d ? 'selected' : ''}>${esc(KB.disciplines[d].ko)}</option>`).join('')}</select>
  <label class="inline" for="iv-due"><input id="iv-due" type="checkbox" ${ivState.due ? 'checked' : ''}> 오늘 복습할 문항만</label>
  <button type="button" class="btn" id="iv-rand">무작위 한 문항</button></div>
  <div id="iv-list" class="qa-list"></div>`;
}
function wireInterview() {
  const qs = KB.questions.filter((q) => ART[q.article_id]);
  const draw = () => {
    ivState.type = $('#iv-type').value; ivState.disc = $('#iv-disc').value; ivState.due = $('#iv-due').checked;
    const due = new Set(dueCards(cards()));
    const list = qs.filter((q) => (!ivState.type || q.type === ivState.type) && (!ivState.disc || CON[ART[q.article_id].concept].discipline === ivState.disc) && (!ivState.due || due.has(q.qid)));
    $('#iv-list').innerHTML = list.map((q, i) => `<details class="qa" id="iv-${i}" data-qid="${esc(q.qid)}"><summary><span class="chip">${TYPE_KO[q.type]}</span> ${q.question}</summary><div class="prose">${q.answer}<p class="small"><a href="#a-${q.article_id}">${esc(ART[q.article_id].title)} 설명집으로</a></p></div></details>`).join('') || `<p class="empty">${ivState.due ? '오늘 복습할 문항이 없습니다. 채점한 문항은 정해진 간격이 지나면 여기에 다시 나타납니다.' : '조건에 맞는 문항이 없습니다.'}</p>`;
    attachGrades($('#iv-list'), (d) => d.dataset.qid);
  };
  $('#iv-type').addEventListener('change', draw); $('#iv-disc').addEventListener('change', draw); $('#iv-due').addEventListener('change', draw);
  $('#iv-rand').addEventListener('click', () => { const all = main.querySelectorAll('#iv-list details'); if (!all.length) return; all.forEach((d) => { d.open = false; d.classList.remove('picked'); }); const d = all[Math.floor(Math.random() * all.length)]; d.classList.add('picked'); d.scrollIntoView({ block: 'center' }); d.querySelector('summary').focus(); });
  draw();
}

/* ---------- 화면: 설정 ---------- */
function viewPrefs() {
  const s = store.state.settings; const mode = store.mode;
  const modeText = { cloud: 'Claude 아티팩트 저장소(로그인 계정 전용, 기기 간 유지)', server: `학습 노트 서버(Cloudflare 로그인 계정${SERVER_INFO?.email ? ` ${esc(SERVER_INFO.email)}` : ''}, 기기 간 동기화)${store.syncError ? ' — 최근 동기화 실패, 이 브라우저에는 저장됨' : ''}`, local: '이 브라우저(localStorage). 다른 기기·브라우저와 공유되지 않습니다', memory: '저장되지 않음(브라우저 저장소 차단). 새로고침하면 사라집니다. 아래 내보내기로 백업하세요' }[mode];
  const counts = { progress: Object.keys(store.state.progress).length, evidence: store.state.evidence.length, reads: store.state.readLog.length };
  const drafts = KB.draftCount ?? 0;
  return `<header class="page-head"><h1>학습 설정</h1><p class="lede">학습 분량과 복습 요일, 저장·백업을 관리합니다.</p></header>
  <form id="prefs-form" class="prefs">
    <fieldset><legend>매일 읽기</legend>
      <label for="pf-tz">시간대<select id="pf-tz">${['Asia/Seoul', 'UTC', 'America/Los_Angeles', 'Europe/London'].map((z) => `<option ${s.timezone === z ? 'selected' : ''}>${z}</option>`).join('')}</select></label>
      <label for="pf-f">기초 설명집 / 일<input id="pf-f" type="number" min="0" max="3" value="${s.daily_foundation_count}"></label>
      <label for="pf-e">실무 설명집 / 일<input id="pf-e" type="number" min="0" max="3" value="${s.daily_engineering_count}"></label>
      <label for="pf-lv">설명집 기본 단계<select id="pf-lv">${[1, 2, 3].map((v) => `<option value="${v}" ${s.reading_level === v ? 'selected' : ''}>${v} ${LEVEL_KO[v]}</option>`).join('')}</select></label>
      <label for="pf-rd">주간 복습 요일<select id="pf-rd">${DAYS.map((d, i) => `<option value="${i}" ${s.weekly_review_day === i ? 'selected' : ''}>${d}요일</option>`).join('')}</select></label>
    </fieldset>
    <fieldset><legend>콘텐츠 자동 생성 ${autoPill()}</legend>
      ${autoText()}
      <div class="full">${runsTable(10)}</div>
      <p class="small full">프로젝트 프로필: ${KB.profile?.verified_facts ? `확인된 사실 ${KB.profile.verified_facts}개(${KB.profile.projects.filter((p) => p.verified).map((p) => esc(p.name)).join(', ')})` : '아직 확인된 사실 없음'}. 저장소의 <code>content/profile.json</code>에 Preflight·DeepVi·STT의 실제 구현 사실을 적고 <code>verified_by_user</code>를 true로 바꾸면, 새 설명집의 "기존 프로젝트와의 연결" 절이 그 사실에 맞춰 쓰입니다.</p>
      <p class="muted small">콘텐츠 빌드 ${esc(KB.generatedAt.slice(0, 16).replace('T', ' '))} UTC · 공개 ${ARTICLES.length}편 · 비공개 초안 ${drafts}편</p>
    </fieldset>
    <p class="muted small" id="pf-msg" aria-live="polite"></p>
  </form>
  <section class="prefs" id="prefs-ai"><h2>계정과 AI 피드백</h2>
    <div id="account-info" class="small">확인 중…</div>
  </section>
  <section class="prefs"><h2>저장과 백업</h2>
    <p>현재 저장 위치: <b>${modeText}</b></p>
    <p class="muted small">학습 상태 ${counts.progress}건 · 공고 근거 ${counts.evidence}건 · 읽기 기록 ${counts.reads}건. 콘텐츠가 갱신되어도 학습 상태는 문서 ID로 연결되어 유지됩니다.</p>
    <div class="row"><button type="button" class="btn" id="ex-btn">내보내기(JSON)</button><button type="button" class="btn" id="ex-copy">클립보드 복사</button><button type="button" class="btn" id="ex-dl">파일로 저장</button></div>
    <label for="ex-text" class="sr-only">내보낸 JSON</label><textarea id="ex-text" rows="5" readonly hidden></textarea>
    <h3>가져오기</h3>
    <label for="im-text">백업 JSON 붙여넣기</label><textarea id="im-text" rows="4" placeholder='{"v":1,"progress":{...}}'></textarea>
    <div class="row"><label class="inline" for="im-file">또는 파일 선택 <input id="im-file" type="file" accept="application/json,.json"></label><button type="button" class="btn" id="im-check">확인</button></div>
    <div id="im-preview" aria-live="polite"></div>
    <h3>초기화</h3><button type="button" class="btn ghost" id="reset-btn">모든 학습 기록 지우기</button>
  </section>`;
}
function wirePrefs() {
  const tokP = routeToken;
  SERVER.then((srv) => {
    if (tokP !== routeToken) return;
    const el = $('#account-info'); if (!el) return;
    el.innerHTML = window.claude?.use
      ? '<p>Claude 아티팩트 안에서는 Claude가 피드백하고, 학습 기록은 Claude 계정에 저장됩니다.</p>'
      : srv.ok
        ? `<p>로그인: <b>${esc(srv.email)}</b> · <a href="${esc(logoutUrl())}">로그아웃</a></p>
           <p>AI 피드백: Cloudflare Workers AI${srv.model ? ` · ${esc(srv.model)}` : ''}${srv.dailyLimit ? ` · 오늘 ${Number(srv.usedToday) || 0}/${srv.dailyLimit}회 사용(한국 시간 오전 9시 초기화)` : ''}. 입력·응답은 저장되거나 모델 학습에 쓰이지 않습니다.</p>
           <p>학습 기록은 이 계정에 저장되어 다른 기기에서 같은 이메일로 로그인하면 이어집니다.</p>`
        : srv.login
          ? `<p>학습 내용은 누구나 읽을 수 있고, <b>AI 피드백과 기기 간 동기화</b>는 로그인한 회원만 쓸 수 있습니다.</p>
             <p><a class="btn" href="${esc(loginUrl())}">로그인 / 가입</a></p>
             <p class="muted">이메일을 넣으면 일회용 코드가 오고, 그 코드로 로그인합니다(처음이면 그대로 가입). 로그인 전 기록은 이 브라우저에 있으며 로그인하면 계정으로 옮겨집니다.</p>`
          : '<p>이 주소(GitHub Pages 등)에는 로그인 서버가 없습니다. 학습 기록은 이 브라우저에만 저장되고 AI 피드백은 쓸 수 없습니다.</p>';
  });
  const form = $('#prefs-form');
  form.addEventListener('change', () => {
    store.update((s) => {
      s.settings.timezone = $('#pf-tz').value;
      s.settings.daily_foundation_count = Math.max(0, Math.min(3, Number($('#pf-f').value) || 0));
      s.settings.daily_engineering_count = Math.max(0, Math.min(3, Number($('#pf-e').value) || 0));
      s.settings.weekly_review_day = Number($('#pf-rd').value);
      s.settings.reading_level = Number($('#pf-lv').value);
    });
    $('#pf-msg').textContent = '설정을 저장했습니다.';
  });
  const exportText = () => JSON.stringify(store.state, null, 2);
  $('#ex-btn').addEventListener('click', () => { const t = $('#ex-text'); t.hidden = false; t.value = exportText(); t.select(); });
  $('#ex-copy').addEventListener('click', async (e) => { const t = $('#ex-text'); t.hidden = false; t.value = exportText(); try { await navigator.clipboard.writeText(t.value); e.target.textContent = '복사됨'; } catch { t.select(); e.target.textContent = '텍스트를 선택했습니다. 직접 복사하세요'; } });
  $('#ex-dl').addEventListener('click', async (e) => {
    const name = `ekb-backup-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      const dl = window.claude?.use ? await window.claude.use('downloads') : null;
      if (dl) { await dl.save({ filename: name, data: exportText() }); e.target.textContent = '저장 요청됨'; return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportText()], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (err) { e.target.textContent = '저장 취소됨 — 클립보드 복사를 이용하세요'; }
  });
  $('#im-file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) $('#im-text').value = await f.text(); });
  $('#im-check').addEventListener('click', () => {
    let parsed; try { parsed = JSON.parse($('#im-text').value); } catch { $('#im-preview').innerHTML = '<p class="bad">JSON 형식이 올바르지 않습니다. 내보내기로 만든 텍스트 전체를 붙여넣으세요.</p>'; return; }
    const clean = sanitizeState(parsed);
    $('#im-preview').innerHTML = `<p>학습 상태 ${Object.keys(clean.progress).length}건, 공고 근거 ${clean.evidence.length}건, 읽기 기록 ${clean.readLog.length}건을 가져옵니다. 현재 기록은 이 내용으로 교체됩니다.</p><button type="button" class="btn" id="im-apply">가져오기 실행</button>`;
    $('#im-apply').addEventListener('click', () => { store.replace(clean); $('#im-preview').innerHTML = '<p class="ok">가져왔습니다.</p>'; });
  });
  $('#reset-btn').addEventListener('click', (e) => { const b = e.currentTarget; if (b.dataset.armed) { store.replace(emptyState()); route(); } else { b.dataset.armed = '1'; b.textContent = '한 번 더 누르면 모두 지웁니다'; b.classList.add('danger'); } });
}

/* ---------- 라우팅 ---------- */
const ROUTES = {
  today: [viewToday], review: [() => { ivState.due = true; return viewInterview(); }, wireInterview], foundations: [viewFoundations], engineering: [viewEngineering], explore: [viewExplore, wireExplore],
  gap: [viewGap, wireGap], interview: [viewInterview, wireInterview], library: [viewLibrary, wireLibrary], prefs: [viewPrefs, wirePrefs], trends: [viewTrends], domain: [viewDomain],
};
const TITLES = { review: '오늘의 복습', today: '오늘의 읽기', foundations: 'Foundations', engineering: 'Engineering', explore: '개념 탐색', gap: 'Skill Gap', interview: 'Interview', library: 'Library', prefs: '학습 설정', trends: '기술 동향', domain: '도메인 노트' };
function route() {
  cleanup();
  let hash = decodeURIComponent(location.hash.slice(1)) || 'today';
  if (hash === 'map') hash = 'explore'; // 예전 Knowledge Map 주소
  let name = hash;
  if (hash.startsWith('a-')) {
    main.innerHTML = viewArticle(hash.slice(2)); wireArticle(hash.slice(2)); name = 'library';
    document.title = `${ART[hash.slice(2)]?.title || '설명집'} · Engineering Knowledge Base`;
  } else {
    const r = ROUTES[hash] || ROUTES.today; if (!ROUTES[hash]) name = 'today';
    main.innerHTML = r[0](); r[1]?.(); document.title = `${TITLES[name]} · Engineering Knowledge Base`;
  }
  document.querySelectorAll('.nav a').forEach((a) => a.setAttribute('aria-current', a.getAttribute('href') === `#${name}` ? 'page' : 'false'));
  if (!route.first) { main.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  route.first = false;
}
route.first = true;

/** 사이드바의 로그인/계정 링크 */
function renderAccount() {
  const el = $('#account-link'); if (!el) return;
  const srv = SERVER_INFO;
  if (srv?.ok) { el.hidden = false; el.href = '#prefs'; el.textContent = srv.email || '내 계정'; el.title = '계정·AI 사용량'; }
  else if (srv?.login) { el.hidden = false; el.href = loginUrl(); el.textContent = '로그인 / 가입'; el.title = 'AI 피드백과 기기 간 동기화는 로그인 후 사용'; }
  else el.hidden = true;
}
window.addEventListener('hashchange', () => { if (SERVER_INFO?.login) renderAccount(); }); // 돌아올 화면 주소 갱신

function renderStorageBadge() {
  const el = $('#store-badge'); if (!el) return;
  const m = store.mode;
  el.className = `store-badge ${m}`;
  el.textContent = { cloud: '저장: 계정(아티팩트)', server: store.syncError ? '저장: 동기화 실패(이 브라우저에는 저장)' : '저장: 계정(동기화)', local: '저장: 이 브라우저', memory: '저장 안 됨' }[m];
  if (m === 'server' && store.syncError) el.className = 'store-badge memory';
  el.title = m === 'memory' ? '브라우저 저장소를 사용할 수 없어 새로고침하면 기록이 사라집니다. 설정에서 내보내기로 백업하세요.'
    : m === 'server' && store.syncError ? `서버 저장 실패(${store.syncError}). 로그인이 만료되었으면 다시 로그인하세요.` : m === 'local' && SERVER_INFO?.login ? '로그인하면 기기 간 동기화됩니다.' : '';
}

window.addEventListener('hashchange', route);
document.addEventListener('submit', (e) => { if (e.target.id !== 'nav-search') e.preventDefault(); });
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); location.hash = 'library'; setTimeout(() => $('#lib-q')?.focus(), 30); }
});
$('#nav-search').addEventListener('submit', (e) => { e.preventDefault(); libState.q = $('#nav-q').value; if (location.hash === '#library') route(); else location.hash = 'library'; });
document.querySelectorAll('.nav a[data-count]').forEach((a) => { const k = a.dataset.count; const n = k === 'foundations' ? ARTICLES.filter((x) => x.track === 'foundations').length : k === 'engineering' ? ARTICLES.filter((x) => x.track === 'engineering').length : k === 'interview' ? KB.questions.length : k === 'trends' ? BRIEFS.length : k === 'domain' ? NOTES.length : ARTICLES.length; a.querySelector('.count').textContent = n; });
$('#skip-link').addEventListener('click', () => main.focus());
renderStorageBadge();
route();
store.connectRemote({ server: SERVER, serverDoc: serverStateDoc }).then((r) => { renderStorageBadge(); if (r?.replaced) route(); });
// 페이지를 떠날 때 기다리던 저장을 바로 보낸다(서버 모드는 쓰기를 2.5초 묶음)
window.addEventListener('pagehide', () => store.flush());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') store.flush(); });
window.__ekb = { store, KB, DEPTH }; // 테스트·디버깅용
