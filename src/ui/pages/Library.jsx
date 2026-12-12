import { useEffect, useMemo, useState } from 'react';
import { search, neighbors, STATUS, STATUS_KEYS } from '../../core.js';
import { DISCIPLINE_COLOR } from '../../viz.js';
import { KB, FOUNDATION_DISC, STAGE_KO, notePlacement, loadFullSearch } from '../data.js';
import { useLearning, prog, priorities } from '../store-hook.js';
import { href } from '../router.js';
import { Snippet, BriefBadge, Tabs, PageHead, DiscChip, StatusPill, Minutes, ConceptLink, LadderItem, artHref, PendingPill, ArticleDisc, Html } from '../components.jsx';

const TABS = [['', '전체', '/library'], ['foundations', '기초 학문', '/library/foundations'], ['engineering', '실무 기술', '/library/engineering'], ['trends', '기술 동향', '/library/trends'], ['domain', '도메인 노트', '/library/domain']];

// 검색·필터 상태는 화면을 옮겨 다녀도 유지한다(이 방문 동안)
const lib = { q: '', disc: '', diff: '', mins: '', role: '', status: '', bm: false, sort: 'relevance' };

/** 서재 목록 한 줄: 번호 · 제목 · 한 줄 요약 · 난이도·분량 */
function ArticleRow({ a, n, snippet, query }) {
  const p = prog(a.id);
  // 한 줄 요약: 첫 문장, 수식 기호($)와 "정의:" 같은 머리말은 뗀다
  const one = (a.summaryText || '').split(/(?<=[.!?다])\s/)[0].replace(/\$([^$]*)\$/g, '$1').replace(/^[^\s:]{1,8}:\s*/, '');
  return <li className="card row-card">
    <span className="row-n mono" aria-hidden="true">{String(n).padStart(2, '0')}</span>
    <div className="row-body">
      <h3><a href={artHref(a.id)}>{a.title}</a></h3>
      {snippet ? <Snippet text={snippet} query={query} /> : <p className="row-sum">{one}</p>}
      <p className="row-tags"><span className="mono id">{a.id}</span>{p.status !== 'unread' ? <StatusPill st={p.status} /> : null}{p.bookmarked ? <span className="bm">책갈피</span> : null}{a.track === 'trends' ? <BriefBadge a={a} /> : null}<PendingPill a={a} /></p>
    </div>
    <p className="row-meta">{a.difficulty}<span aria-hidden="true"> · </span>{a.reading_minutes}분</p>
  </li>;
}

const SIDE_H = { '': '전체 서재', foundations: '기초 학문', engineering: '실무 기술', trends: '기술 동향' };

function Finder({ track, initialQ, initialBm, initialDisc, tabs, children }) {
  useLearning();
  const [f, setF] = useState(() => ({ ...lib, ...(initialQ != null ? { q: initialQ } : {}), ...(initialBm ? { bm: true } : {}), ...(initialDisc && KB.disciplines[initialDisc] ? { disc: initialDisc } : {}) }));
  const [more, setMore] = useState(() => Boolean(lib.diff || lib.mins || lib.role || lib.status));
  const [, setFull] = useState(KB.fullText);
  useEffect(() => { Object.assign(lib, f); }, [f]);
  useEffect(() => { if (f.q && !KB.fullText) loadFullSearch().then(() => setFull(true)).catch(() => {}); }, [f.q]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const roleNames = useMemo(() => [...new Set(KB.ARTICLES.flatMap((a) => a.roles || []))], []);
  const inTrack = (a) => !track || a.track === track;
  let res = search(KB.INDEX, f.q).map((r) => ({ ...r, a: KB.ART[r.id] }));
  res = res.filter(({ a }) => inTrack(a) && (!f.disc || KB.CON[a.concept].discipline === f.disc) && (!f.diff || a.difficulty === f.diff) && (!f.mins || a.reading_minutes <= Number(f.mins)) && (!f.role || (a.roles || []).includes(f.role)) && (!f.status || prog(a.id).status === f.status) && (!f.bm || prog(a.id).bookmarked));
  const s = f.sort;
  if (s === 'title') res.sort((x, y) => x.a.title.localeCompare(y.a.title, 'ko'));
  else if (s === 'minutes') res.sort((x, y) => x.a.reading_minutes - y.a.reading_minutes);
  else if (s === 'recent') res.sort((x, y) => (prog(y.id).last_read_at || '').localeCompare(prog(x.id).last_read_at || ''));
  else if (s === 'updated') res.sort((x, y) => y.a.updated_at.localeCompare(x.a.updated_at));
  else if (!f.q) res.sort((x, y) => KB.ORDER.indexOf(x.a) - KB.ORDER.indexOf(y.a));
  const discs = KB.DISC_ORDER.filter((d) => KB.ARTICLES.some((a) => inTrack(a) && KB.CON[a.concept].discipline === d));
  const discN = (d) => KB.ARTICLES.filter((a) => inTrack(a) && (!d || KB.CON[a.concept].discipline === d)).length;
  const mins = res.reduce((n, r) => n + (r.a.reading_minutes || 0), 0);
  const pick = (d) => setF((x) => ({ ...x, disc: d }));
  return <>
    <div className="lib-top">
      <h1>서재</h1>
      <label className="lib-search" htmlFor="lib-q"><span className="sr-only">서재 검색</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input id="lib-q" type="search" form="lib-form" placeholder="개념, 키워드, 용어 검색" value={f.q} onChange={set('q')} autoComplete="off" />
      </label>
    </div>
    {tabs}
    <div className="lib-layout">
      <nav className="lib-side" aria-label="분야 선택">
        <p className="lib-side-h"><small>{SIDE_H[track || '']}</small>분야 선택</p>
        <ul>
          <li><button type="button" aria-pressed={!f.disc} onClick={() => pick('')}>전체<span>{discN('')}</span></button></li>
          {discs.map((d) => <li key={d}><button type="button" aria-pressed={f.disc === d} onClick={() => pick(d)} style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}>{KB.disciplines[d].ko}<span>{discN(d)}</span></button></li>)}
        </ul>
      </nav>
      <div className="lib-main">
        <div className="lib-head">
          <div><h2>{f.disc ? KB.disciplines[f.disc].ko : SIDE_H[track || '']}</h2>
            <p className="muted" id="lib-count" aria-live="polite">{res.length}권 · {mins}분{f.q ? ` · "${f.q}" 검색 결과${KB.fullText ? '' : ' (본문 색인을 불러오는 중, 제목·요약 기준)'}` : ''}</p></div>
          <div className="lib-head-tools">
            <label className="inline small" htmlFor="lib-bm"><input id="lib-bm" type="checkbox" checked={f.bm} onChange={set('bm')} /> 책갈피만</label>
            <button type="button" className="linkish" aria-expanded={more} aria-controls="lib-form" onClick={() => setMore((x) => !x)}>상세 조건 {more ? '−' : '+'}</button>
            <select id="lib-sort" aria-label="정렬" value={f.sort} onChange={set('sort')}><option value="relevance">추천순</option><option value="title">제목순</option><option value="minutes">짧은 글부터</option><option value="recent">최근 읽은 순</option><option value="updated">최근 갱신 순</option></select>
          </div>
        </div>
        <form className="filters" id="lib-form" role="search" hidden={!more} onSubmit={(e) => e.preventDefault()}>
          <select id="lib-disc" aria-label="분야" value={f.disc} onChange={set('disc')}><option value="">모든 분야</option>{discs.map((d) => <option key={d} value={d}>{KB.disciplines[d].ko}</option>)}</select>
          <select id="lib-diff" aria-label="난이도" value={f.diff} onChange={set('diff')}><option value="">모든 난이도</option>{['입문', '중급', '심화'].map((d) => <option key={d}>{d}</option>)}</select>
          <select id="lib-mins" aria-label="읽기 시간" value={f.mins} onChange={set('mins')}><option value="">모든 분량</option><option value="15">15분 이하</option><option value="30">30분 이하</option></select>
          <select id="lib-role" aria-label="직무" value={f.role} onChange={set('role')}><option value="">모든 직무</option>{roleNames.map((r) => <option key={r}>{r}</option>)}</select>
          <select id="lib-status" aria-label="학습 상태" value={f.status} onChange={set('status')}><option value="">모든 상태</option>{STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUS[k].ko}</option>)}</select>
        </form>
        {res.length ? <ol className="rows" id="lib-results">{res.map((r, i) => <ArticleRow key={r.id} a={r.a} n={i + 1} snippet={r.snippet} query={f.q} />)}</ol>
          : <div id="lib-results"><p className="empty">조건에 맞는 책이 없습니다. 검색어를 줄이거나 필터를 해제해 보세요. 아직 쓰지 않은 주제일 수도 있습니다(지도 → 개념 탐색에서 "준비 중" 개념 확인).</p></div>}
        {children}
      </div>
    </div>
  </>;
}

function CurriculumBlock({ disc }) {
  const cs = KB.concepts.filter((c) => c.discipline === disc).sort((a, b) => KB.DEPTH[a.id] - KB.DEPTH[b.id] || a.title_ko.localeCompare(b.title_ko, 'ko'));
  if (!cs.length) return null;
  return <section className="disc-block"><h2><DiscChip d={disc} /> {KB.disciplines[disc].en} <small><a href={href(`/field/${disc}`)}>노선 보기</a></small></h2><ol className="steps">{cs.map((c) => {
    const a = KB.FIRST_ART[c.id]; const nb = neighbors(c.id, KB.relations);
    return <li key={c.id} className={a ? 'has' : 'planned-step'}><span className="depth mono" title="선행 깊이">D{KB.DEPTH[c.id]}</span><div>
      {a ? <><a href={artHref(a.id)}>{c.title_ko}</a> <StatusPill st={prog(a.id).status} /> <Minutes a={a} /></> : <>{c.title_ko} <small className="muted">준비 중{c.planned_article ? ` · ${c.planned_article}` : ''}</small></>}
      {nb.prerequisites.length ? <p className="muted small">선행: {nb.prerequisites.map((x, i) => <span key={x}>{i ? ', ' : ''}<ConceptLink cid={x} /></span>)}</p> : null}
    </div></li>;
  })}</ol></section>;
}

function Foundations() {
  useLearning();
  return <>
    <details className="order-wrap"><summary>커리큘럼 순서 전체 ({KB.ORDER.length}권)</summary><ol className="order-strip">{KB.ORDER.map((a, i) => <li key={a.id}><a href={artHref(a.id)}><span className="mono">{i + 1}</span> {a.title}</a><StatusPill st={prog(a.id).status} /></li>)}</ol></details>
    <details className="order-wrap"><summary>분야별 커리큘럼(선행 깊이 순)</summary><div className="curriculum">{FOUNDATION_DISC.map((d) => <CurriculumBlock key={d} disc={d} />)}</div></details>
  </>;
}

function EngineeringTable() {
  const s = useLearning();
  const pr = useMemo(() => priorities(), [s.savedAt]);
  const rows = pr.filter((r) => !FOUNDATION_DISC.includes(KB.CON[r.concept_id].discipline) && !KB.DOMAIN_DISC.includes(KB.CON[r.concept_id].discipline));
  return <details className="panel eng-table"><summary>실무 개념 우선순위 표 ({rows.length}개)</summary><div className="table-wrap"><table className="data"><thead><tr><th>개념</th><th>분야</th><th className="num">우선순위</th><th className="num">공고 근거</th><th>책</th></tr></thead><tbody>{rows.map((r) => <tr key={r.concept_id}><td><ConceptLink cid={r.concept_id} /></td><td><DiscChip d={KB.CON[r.concept_id].discipline} /></td><td className="num">{r.final}</td><td className="num">{r.frequency === null ? <span className="muted">미확인</span> : `${r.evidenceCount}건`}</td><td>{KB.FIRST_ART[r.concept_id] ? <StatusPill st={prog(KB.FIRST_ART[r.concept_id].id).status} /> : <span className="muted">준비 중</span>}</td></tr>)}</tbody></table></div><p className="muted small">직무 선택과 공고 근거는 나 → Skill Gap에서 바꿉니다.</p></details>;
}

function NoteCard({ a }) {
  return <article className="card note-card"><div className="note-meta"><span className="eyebrow mono">{a.id}</span><ArticleDisc a={a} /></div><h3><a href={artHref(a.id)}>{a.title}</a></h3><div className="chips"><Minutes a={a} /><span className="chip mono">갱신 {a.updated_at}</span><StatusPill st={prog(a.id).status} /><PendingPill a={a} /></div><Html className="prose small" html={a.summaryHtml} /></article>;
}

function DomainShelves({ notes }) {
  const shelves = new Map(); const unplaced = [];
  for (const note of notes) {
    const { shelf, sector, chapter } = notePlacement(note);
    if (!shelf) { unplaced.push(note); continue; }
    if (!shelves.has(shelf)) shelves.set(shelf, new Map());
    const sectors = shelves.get(shelf);
    if (!sectors.has(sector || '')) sectors.set(sector || '', new Map());
    const chapters = sectors.get(sector || '');
    const label = chapter || '기타 노트';
    if (!chapters.has(label)) chapters.set(label, []);
    chapters.get(label).push(note);
  }
  const names = [...shelves.keys()].sort((a, b) => Number(b === '공통') - Number(a === '공통') || a.localeCompare(b, 'ko'));
  return <>{names.map((shelf) => {
    const sectors = [...shelves.get(shelf)].sort(([a], [b]) => a.localeCompare(b, 'ko'));
    const count = sectors.reduce((sum, [, ch]) => sum + [...ch.values()].reduce((n, g) => n + g.length, 0), 0);
    return <section key={shelf} className="domain-shelf" data-shelf={shelf}><h3><span className="chip note-shelf-badge">{shelf}</span> <small className="muted">노트 {count}편</small></h3>
      {sectors.map(([sector, chapters]) => {
        const contents = [...chapters].map(([chapter, group]) => <details key={chapter} className="domain-chapter"><summary>{chapter} <small className="muted">{group.length}편</small></summary><div className="cards">{group.map((a) => <NoteCard key={a.id} a={a} />)}</div></details>);
        return sector ? <section key={sector} className="domain-sector" data-sector={sector}><h4>{sector}</h4>{contents}</section> : <div key="none">{contents}</div>;
      })}</section>;
  })}{unplaced.length ? <div className="cards">{unplaced.map((a) => <NoteCard key={a.id} a={a} />)}</div> : null}</>;
}

/** 학습 분야(회계·재무, 경제 등): 세부 분야 → 단계(입문·자격 수준·전문가 수준) 사다리 */
export function Ladder({ d }) {
  useLearning();
  const all = KB.concepts.filter((c) => c.discipline === d);
  const declared = KB.disciplines[d].subfields || [];
  const subs = [...declared, ...new Set(all.map((c) => c.subfield).filter((x) => !declared.includes(x)))];
  return <>{subs.map((sf) => {
    const cs = all.filter((c) => (c.subfield || '') === (sf || '')).sort((x, y) => (x.stage || 1) - (y.stage || 1) || (KB.DEPTH[x.id] || 0) - (KB.DEPTH[y.id] || 0) || x.id.localeCompare(y.id));
    if (!cs.length) return <div key={sf || '-'} className="ladder" data-subfield={sf}><h3>{sf} <small className="muted">준비 중</small></h3></div>;
    const done = cs.filter((c) => KB.FIRST_ART[c.id]).length;
    return <div key={sf || '-'} className="ladder" data-subfield={sf}><h3>{sf || '기타'} <small className="muted">{done}/{cs.length}</small></h3><div className="ladder-stages">
      {[1, 2, 3].map((st) => { const row = cs.filter((c) => (c.stage || 1) === st); return row.length ? <div key={st} className="ladder-stage"><h4>{STAGE_KO[st]}</h4><ol>{row.map((c) => <LadderItem key={c.id} c={c} />)}</ol></div> : null; })}
    </div></div>;
  })}</>;
}

function Domain() {
  useLearning();
  return <>
    <p className="lede small">산업 도메인은 현장(업종)별 서재로, 회계·재무·경제·경영·의료·인문 같은 학습 분야는 입문 → 자격 수준 → 전문가 수준 사다리로 정리합니다. 글 안의 "연결된 지식"에서 선행 지식과 쓰이는 현장을 따라갈 수 있습니다.</p>
    {KB.NOTES.length ? null : <p className="empty">아직 공개된 도메인 노트가 없습니다.</p>}
    {KB.DOMAIN_DISC.map((d) => {
      const notes = KB.NOTES.filter((a) => KB.CON[a.concept].discipline === d);
      const planned = KB.concepts.filter((c) => c.discipline === d && !KB.ART_BY_CONCEPT[c.id]);
      if (!notes.length && !planned.length) return null;
      const title = d === 'IND' ? KB.disciplines[d].ko : <DiscChip d={d} />;
      return <section key={d} className="domain-field" data-disc={d}>
        <h2>{title} <small className="muted">노트 {notes.length}편{d !== 'IND' ? ` / 계획 ${notes.length + planned.length}개` : ''}</small> <small><a href={href(`/field/${d}`)}>노선 보기</a></small></h2>
        {d === 'IND' ? <><DomainShelves notes={notes} />{planned.length ? <p className="small muted">준비 중: {planned.map((c) => c.title_ko).join(', ')}</p> : null}</> : <Ladder d={d} />}
      </section>;
    })}
  </>;
}

export function Library({ tab, query }) {
  const t = TABS.find(([k]) => k === tab) ? tab : '';
  const counts = { '': KB.ARTICLES.length, foundations: 0, engineering: 0, trends: 0, domain: 0 };
  for (const a of KB.ARTICLES) counts[a.track]++;
  const LEDE = {
    '': '서재의 모든 책입니다. 한글·영문 제목, 별칭, 태그, 본문을 검색합니다. 띄어쓰기가 달라도 찾습니다.',
    foundations: '채용 빈도와 무관하게 꾸준히 쌓는 기초 학문입니다. D 숫자는 선행 깊이(먼저 알아야 할 개념이 몇 단계인지)이며 낮은 단계부터 정렬했습니다.',
    engineering: '실무 기술과 목표 직무의 요구 역량입니다. 우선순위는 선택한 직무·수집한 공고·학습 상태로 계산합니다.',
    trends: '지금 쓰이는 기술의 변화를 기준일과 함께 정리하고 원리를 설명하는 책으로 잇습니다. 유효기간이 지나면 "재확인 필요"로 표시합니다.',
    domain: '',
  };
  const tabs = <Tabs label="서재 구역" current={t} items={TABS.map(([k, text, to]) => [k, text, to, counts[k]])} />;
  if (t === 'domain') return <div className="library"><PageHead title="서재" />{tabs}<Domain /></div>;
  return <div className="library">
    <Finder key={t} track={t} initialQ={query.get('q')} initialBm={query.get('bm') === '1'} initialDisc={query.get('disc')} tabs={tabs}>
      {LEDE[t] ? <p className="lib-lede muted small">{LEDE[t]}</p> : null}
      {t === 'foundations' ? <Foundations /> : null}
      {t === 'engineering' ? <EngineeringTable /> : null}
    </Finder>
  </div>;
}
