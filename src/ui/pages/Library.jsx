import { useEffect, useMemo, useState } from 'react';
import { search, neighbors, STATUS, STATUS_KEYS } from '../../core.js';
import { DISCIPLINE_COLOR } from '../../viz.js';
import { KB, FOUNDATION_DISC, STAGE_KO, notePlacement, loadFullSearch, briefStale } from '../data.js';
import { useLearning, prog, priorities } from '../store-hook.js';
import { href } from '../router.js';
import { Snippet, BriefBadge, Tabs, PageHead, DiscChip, StatusPill, Minutes, ConceptLink, LadderItem, artHref, PendingPill, ArticleDisc, Html } from '../components.jsx';

const TABS = [['', '전체', '/library'], ['foundations', '기초 학문', '/library/foundations'], ['engineering', '실무 기술', '/library/engineering'], ['trends', '기술 동향', '/library/trends'], ['domain', '도메인 노트', '/library/domain']];

// 검색·필터 상태는 화면을 옮겨 다녀도 유지한다(이 방문 동안)
const lib = { q: '', disc: '', diff: '', mins: '', role: '', status: '', bm: false, sort: 'relevance' };

/** 서재 목록 한 줄: 번호 · 제목 · 학습 목표 · 난이도·분량. extra는 탭마다 붙는 정보(선행, 우선순위, 이어 읽기) */
function ArticleRow({ a, n, snippet, query, extra, meta, cls = '' }) {
  const p = prog(a.id);
  // 한 줄: 이 글의 학습 목표(첫 항목). 검색 중에는 검색어가 걸린 대목을 보여 준다
  const goal = (a.objectives || [])[0] || '';
  return <li className={`card row-card ${cls}`} data-id={a.id}>
    <span className="row-n mono" aria-hidden="true">{String(n).padStart(2, '0')}</span>
    <div className="row-body">
      <h3><a href={artHref(a.id)}>{a.title}</a></h3>
      {snippet ? <Snippet text={snippet} query={query} /> : <p className="row-sum"><span className="sr-only">학습 목표: </span>{goal}</p>}
      {extra}
      <p className="row-tags">{a.track === 'domain' ? <ArticleDisc a={a} /> : null}{p.status !== 'unread' ? <StatusPill st={p.status} /> : null}{p.bookmarked ? <span className="bm">책갈피</span> : null}{a.track === 'trends' ? <BriefBadge a={a} /> : null}<PendingPill a={a} /></p>
    </div>
    <p className="row-meta">{meta || <>{a.difficulty}<span aria-hidden="true"> · </span>{a.reading_minutes}분</>}</p>
  </li>;
}
/** 아직 책이 없는 개념 한 줄 */
function PlannedRow({ c, n }) {
  return <li className="row-card row-planned" data-concept={c.id}>
    <span className="row-n mono" aria-hidden="true">{String(n).padStart(2, '0')}</span>
    <div className="row-body"><h3>{c.title_ko}</h3><p className="row-sum">아직 쓰지 않은 개념입니다{c.planned_article ? ` · 예정 ${c.planned_article}` : ''}.</p></div>
    <p className="row-meta">준비 중</p>
  </li>;
}
const mins = (xs) => xs.reduce((n, a) => n + (a.reading_minutes || 0), 0);
const GroupHead = ({ title, sub, id }) => <div className="row-group-h" id={id}><h3>{title}</h3>{sub ? <span>{sub}</span> : null}</div>;

/** 전체: 분야별 색인 */
function AllView({ arts }) {
  // 분야 안에서는 설명집(학습 순서)이 먼저, 기술 동향 브리프는 뒤에
  const by = KB.DISC_ORDER.map((d) => [d, arts.filter((a) => KB.CON[a.concept].discipline === d).sort((x, y) => Number(x.track === 'trends') - Number(y.track === 'trends'))]).filter(([, xs]) => xs.length);
  return <div id="lib-results" className="row-groups">{by.map(([d, xs]) => <section key={d} className="row-group" style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}>
    <GroupHead title={KB.disciplines[d].ko} sub={`${xs.length}권 · ${mins(xs)}분`} />
    <ol className="rows">{xs.map((a, i) => <ArticleRow key={a.id} a={a} n={i + 1} />)}</ol>
  </section>)}</div>;
}

/** 기초 학문: 분야 → 선행 깊이 단계 순서(교과서 목차) */
function FoundationsView({ arts, disc, plain }) {
  const discs = FOUNDATION_DISC.filter((d) => !disc || d === disc);
  const ids = new Set(arts.map((a) => a.id));
  return <div id="lib-results" className="row-groups">{discs.map((d) => {
    const cs = KB.concepts.filter((c) => c.discipline === d);
    const depths = [...new Set(cs.map((c) => KB.DEPTH[c.id] || 0))].sort((x, y) => x - y);
    let n = 0;
    const blocks = depths.map((dep) => {
      const items = [];
      for (const c of cs.filter((x) => (KB.DEPTH[x.id] || 0) === dep).sort((x, y) => x.title_ko.localeCompare(y.title_ko, 'ko'))) {
        const list = (KB.ART_BY_CONCEPT[c.id] || []).filter((a) => a.track === 'foundations' && ids.has(a.id));
        if (list.length) for (const a of list) { const pre = neighbors(c.id, KB.relations).prerequisites; items.push(<ArticleRow key={a.id} a={a} n={++n} extra={pre.length ? <p className="row-extra">먼저: {pre.map((x, i) => <span key={x}>{i ? ', ' : ''}<ConceptLink cid={x} /></span>)}</p> : null} />); }
        else if (plain && !KB.ART_BY_CONCEPT[c.id]) items.push(<PlannedRow key={c.id} c={c} n={++n} />);
      }
      return items.length ? <div key={dep} className="row-step"><p className="row-step-h"><b>{dep + 1}단계</b> {dep === 0 ? '선행 없이 바로 시작' : `먼저 알아야 할 개념이 ${dep}단계 앞에 있음`}</p><ol className="rows">{items}</ol></div> : null;
    }).filter(Boolean);
    if (!blocks.length) return null;
    const xs = arts.filter((a) => KB.CON[a.concept].discipline === d);
    return <section key={d} className="row-group" style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}>
      <GroupHead title={KB.disciplines[d].ko} sub={<>{xs.length}권 · {mins(xs)}분 · <a href={href(`/field/${d}`)}>노선 보기</a></>} />{blocks}
    </section>;
  })}</div>;
}

/** 실무 기술: 직무 우선순위 순위표 + 아직 책이 없는 개념 */
function EngineeringView({ arts, disc }) {
  const s = useLearning();
  const pr = useMemo(() => priorities(), [s.savedAt]);
  const P = Object.fromEntries(pr.map((r) => [r.concept_id, r]));
  const rows = [...arts].sort((x, y) => (P[y.concept]?.final ?? -1) - (P[x.concept]?.final ?? -1));
  const planned = pr.filter((r) => { const d = KB.CON[r.concept_id].discipline; return !FOUNDATION_DISC.includes(d) && !KB.DOMAIN_DISC.includes(d) && !KB.ART_BY_CONCEPT[r.concept_id] && (!disc || d === disc); });
  const Bar = ({ v }) => <span className="prio" title={`우선순위 ${v}`}><span style={{ width: `${Math.max(4, Math.min(100, v))}%` }} /></span>;
  const ev = (r) => (r?.frequency === null || r?.frequency === undefined ? null : <span className="muted">공고 근거 {r.evidenceCount}건</span>);
  return <>
    <ol className="rows" id="lib-results">{rows.map((a, i) => { const r = P[a.concept]; return <ArticleRow key={a.id} a={a} n={i + 1}
      extra={<p className="row-extra"><DiscChip d={KB.CON[a.concept].discipline} /> {ev(r)}</p>}
      meta={<span className="prio-meta"><Bar v={r?.final ?? 0} /><b className="mono">{r?.final ?? '–'}</b></span>} />; })}</ol>
    {planned.length ? <section className="planned-table"><GroupHead title="아직 책이 없는 실무 개념" sub={`${planned.length}개 · 우선순위 순`} />
      <div className="table-wrap"><table className="data"><thead><tr><th>개념</th><th>분야</th><th className="num">우선순위</th><th className="num">공고 근거</th></tr></thead><tbody>{planned.map((r) => <tr key={r.concept_id}><td><ConceptLink cid={r.concept_id} /></td><td><DiscChip d={KB.CON[r.concept_id].discipline} /></td><td className="num">{r.final}</td><td className="num">{r.frequency === null ? <span className="muted">미확인</span> : `${r.evidenceCount}건`}</td></tr>)}</tbody></table></div>
      <p className="muted small">우선순위는 선택한 직무·수집한 공고·학습 상태로 계산합니다. 직무 선택은 나 → Skill Gap.</p></section> : null}
  </>;
}

/** 기술 동향: 기준월 타임라인 + 이어 읽을 설명집 */
function TrendsView({ arts }) {
  const sorted = [...arts].sort((x, y) => (y.as_of || '').localeCompare(x.as_of || ''));
  const months = [...new Set(sorted.map((a) => (a.as_of || '').slice(0, 7)))];
  let n = 0;
  return <div id="lib-results" className="row-groups timeline">{months.map((m) => <section key={m} className="row-group">
    <GroupHead title={m ? `${m.slice(0, 4)}년 ${Number(m.slice(5, 7))}월` : '기준일 없음'} sub={`${sorted.filter((a) => (a.as_of || '').startsWith(m)).length}편`} />
    <ol className="rows">{sorted.filter((a) => (a.as_of || '').slice(0, 7) === m).map((a) => <ArticleRow key={a.id} a={a} n={++n} cls={briefStale(a) ? 'stale' : ''}
      extra={(a.related_articles || []).filter((x) => KB.ART[x]).length ? <p className="row-extra">이어 읽기: {(a.related_articles || []).filter((x) => KB.ART[x]).map((x, i) => <span key={x}>{i ? ' · ' : ''}<a href={artHref(x)}>{KB.ART[x].title}</a></span>)}</p> : null} />)}</ol>
  </section>)}</div>;
}

/** 도메인 노트: 산업은 서가 → 업종 → 목차 → 노트, 학습 분야는 입문·자격·전문가 사다리 */
function DomainView({ arts, disc }) {
  const ids = new Set(arts.map((a) => a.id));
  const fields = KB.DOMAIN_DISC.filter((d) => !disc || d === disc);
  return <div id="lib-results" className="row-groups">{fields.map((d) => {
    const notes = KB.NOTES.filter((a) => KB.CON[a.concept].discipline === d && ids.has(a.id));
    const planned = KB.concepts.filter((c) => c.discipline === d && !KB.ART_BY_CONCEPT[c.id]);
    if (!notes.length && !planned.length) return null;
    return <section key={d} className="row-group domain-field" data-disc={d} style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}>
      <div className="row-group-h"><h2>{KB.disciplines[d].ko}</h2><span>노트 {notes.length}편{d !== 'IND' ? ` / 계획 ${notes.length + planned.length}개` : ''} · <a href={href(`/field/${d}`)}>노선 보기</a></span></div>
      {d === 'IND' ? <><DomainShelves notes={notes} />{planned.length ? <p className="small muted">준비 중: {planned.map((c) => c.title_ko).join(', ')}</p> : null}</> : <Ladder d={d} />}
    </section>;
  })}</div>;
}

const SIDE_H = { '': '전체 서재', foundations: '기초 학문', engineering: '실무 기술', trends: '기술 동향', domain: '도메인 노트' };
const VIEW_NOTE = { '': '분야별 색인', foundations: '학습 순서', engineering: '우선순위 순', trends: '기준일 순', domain: '서가·사다리' };

/** 탭에서 고를 수 있는 분야 */
const discsFor = (track) => (track === 'domain' ? KB.DOMAIN_DISC.filter((d) => KB.concepts.some((c) => c.discipline === d))
  : KB.DISC_ORDER.filter((d) => KB.ARTICLES.some((a) => (!track || a.track === track) && KB.CON[a.concept].discipline === d)));

function Finder({ track, initialQ, initialBm, initialDisc, tabs, lede }) {
  useLearning();
  const discs = useMemo(() => discsFor(track), [track]);
  // 다른 탭에서 고른 분야가 이 탭에 없으면 풀어 준다(예: 도메인 노트의 회계·재무 → 기술 동향)
  const [f, setF] = useState(() => ({ ...lib, ...(lib.disc && !discsFor(track).includes(lib.disc) ? { disc: '' } : {}), ...(initialQ != null ? { q: initialQ } : {}), ...(initialBm ? { bm: true } : {}), ...(initialDisc && KB.disciplines[initialDisc] ? { disc: initialDisc } : {}) }));
  const [more, setMore] = useState(() => Boolean(lib.diff || lib.mins || lib.role || lib.status));
  const [, setFull] = useState(KB.fullText);
  useEffect(() => { Object.assign(lib, f); }, [f]);
  useEffect(() => { if (f.q && !KB.fullText) loadFullSearch().then(() => setFull(true)).catch(() => {}); }, [f.q]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const roleNames = useMemo(() => [...new Set(KB.ARTICLES.flatMap((a) => a.roles || []))], []);
  // 데이터에 있는 값만 고를 수 있게 한다(아무 글도 걸리지 않거나 모두 걸리는 선택지는 감춘다)
  const diffs = useMemo(() => ['입문', '중급', '심화'].filter((d) => KB.ARTICLES.some((a) => a.difficulty === d)), []);
  const minCuts = useMemo(() => [10, 15, 20, 30].filter((n) => KB.ARTICLES.some((a) => a.reading_minutes <= n) && KB.ARTICLES.some((a) => a.reading_minutes > n)), []);
  const inTrack = (a) => !track || a.track === track;
  let res = search(KB.INDEX, f.q).map((r) => ({ ...r, a: KB.ART[r.id] }));
  res = res.filter(({ a }) => inTrack(a) && (!f.disc || KB.CON[a.concept].discipline === f.disc) && (!f.diff || a.difficulty === f.diff) && (!f.mins || a.reading_minutes <= Number(f.mins)) && (!f.role || (a.roles || []).includes(f.role)) && (!f.status || prog(a.id).status === f.status) && (!f.bm || prog(a.id).bookmarked));
  const s = f.sort;
  if (s === 'title') res.sort((x, y) => x.a.title.localeCompare(y.a.title, 'ko'));
  else if (s === 'minutes') res.sort((x, y) => x.a.reading_minutes - y.a.reading_minutes);
  else if (s === 'recent') res.sort((x, y) => (prog(y.id).last_read_at || '').localeCompare(prog(x.id).last_read_at || ''));
  else if (s === 'updated') res.sort((x, y) => y.a.updated_at.localeCompare(x.a.updated_at));
  else if (!f.q) res.sort((x, y) => KB.ORDER.indexOf(x.a) - KB.ORDER.indexOf(y.a));
  const discN = (d) => KB.ARTICLES.filter((a) => inTrack(a) && (!d || KB.CON[a.concept].discipline === d)).length;
  const total = mins(res.map((r) => r.a));
  // 검색어가 없고 기본 정렬이면 탭마다 다른 배치, 아니면 평면 목록
  const shaped = !f.q && f.sort === 'relevance';
  const plain = !f.diff && !f.mins && !f.role && !f.status && !f.bm;
  const arts = res.map((r) => r.a);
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
            <p className="muted" id="lib-count" aria-live="polite">{res.length}{track === 'domain' ? '편' : '권'} · {total}분{shaped ? ` · ${VIEW_NOTE[track || '']}` : ''}{f.q ? ` · "${f.q}" 검색 결과${KB.fullText ? '' : ' (본문 색인을 불러오는 중, 제목·요약 기준)'}` : ''}</p></div>
          <div className="lib-head-tools">
            <label className="inline small" htmlFor="lib-bm"><input id="lib-bm" type="checkbox" checked={f.bm} onChange={set('bm')} /> 책갈피만</label>
            <button type="button" className="linkish" aria-expanded={more} aria-controls="lib-form" onClick={() => setMore((x) => !x)}>상세 조건 {more ? '−' : '+'}</button>
            <select id="lib-sort" aria-label="정렬" value={f.sort} onChange={set('sort')}><option value="relevance">{VIEW_NOTE[track || '']}</option><option value="title">제목순</option><option value="minutes">짧은 글부터</option><option value="recent">최근 읽은 순</option><option value="updated">최근 갱신 순</option></select>
          </div>
        </div>
        <form className="filters" id="lib-form" role="search" hidden={!more} onSubmit={(e) => e.preventDefault()}>
          <select id="lib-diff" aria-label="난이도" value={f.diff} onChange={set('diff')}><option value="">모든 난이도</option>{diffs.map((d) => <option key={d}>{d}</option>)}</select>
          <select id="lib-mins" aria-label="읽기 시간" value={f.mins} onChange={set('mins')}><option value="">모든 분량</option>{minCuts.map((n) => <option key={n} value={n}>{n}분 이하</option>)}</select>
          <select id="lib-role" aria-label="직무" value={f.role} onChange={set('role')}><option value="">모든 직무</option>{roleNames.map((r) => <option key={r}>{r}</option>)}</select>
          <select id="lib-status" aria-label="학습 상태" value={f.status} onChange={set('status')}><option value="">모든 상태</option>{STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUS[k].ko}</option>)}</select>
        </form>
        {lede ? <p className="lib-lede muted small">{lede}</p> : null}
        {!res.length && !(shaped && track === 'domain') ? <div id="lib-results"><p className="empty">조건에 맞는 책이 없습니다. 검색어를 줄이거나 필터를 해제해 보세요. 아직 쓰지 않은 주제일 수도 있습니다(지도 → 개념 탐색에서 "준비 중" 개념 확인).</p></div>
          : !shaped ? <ol className="rows" id="lib-results">{res.map((r, i) => <ArticleRow key={r.id} a={r.a} n={i + 1} snippet={r.snippet} query={f.q} />)}</ol>
            : track === 'foundations' ? <FoundationsView arts={arts} disc={f.disc} plain={plain} />
              : track === 'engineering' ? <EngineeringView arts={arts} disc={f.disc} />
                : track === 'trends' ? <TrendsView arts={arts} />
                  : track === 'domain' ? <DomainView arts={arts} disc={f.disc} />
                    : f.disc ? <ol className="rows" id="lib-results">{arts.map((a, i) => <ArticleRow key={a.id} a={a} n={i + 1} />)}</ol> : <AllView arts={arts} />}
      </div>
    </div>
  </>;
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
  let n = 0;
  const rows = (group) => <ol className="rows">{group.map((a) => <ArticleRow key={a.id} a={a} n={++n} cls="note-card" />)}</ol>;
  return <>{names.map((shelf) => {
    const sectors = [...shelves.get(shelf)].sort(([a], [b]) => a.localeCompare(b, 'ko'));
    const count = sectors.reduce((sum, [, ch]) => sum + [...ch.values()].reduce((k, g) => k + g.length, 0), 0);
    return <section key={shelf} className="domain-shelf" data-shelf={shelf}><h3 className="shelf-h">{shelf} 서가 <small className="muted">노트 {count}편</small></h3>
      {sectors.map(([sector, chapters]) => {
        const contents = [...chapters].map(([chapter, group]) => <div key={chapter} className="domain-chapter"><h4 className="chapter-h">{chapter} <small className="muted">{group.length}편</small></h4>{rows(group)}</div>);
        return sector ? <section key={sector} className="domain-sector" data-sector={sector}><p className="sector-h">{sector}</p>{contents}</section> : <div key="none">{contents}</div>;
      })}</section>;
  })}{unplaced.length ? rows(unplaced) : null}</>;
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

export function Library({ tab, query }) {
  const t = TABS.find(([k]) => k === tab) ? tab : '';
  const counts = { '': KB.ARTICLES.length, foundations: 0, engineering: 0, trends: 0, domain: 0 };
  for (const a of KB.ARTICLES) counts[a.track]++;
  const LEDE = {
    '': '',
    foundations: '채용 빈도와 무관하게 꾸준히 쌓는 기초 학문입니다. 먼저 알아야 할 개념이 적은 것부터 단계별로 놓았고, 같은 단계 안에서는 어느 것부터 읽어도 됩니다.',
    engineering: '목표 직무에 필요한 순서입니다. 우선순위는 선택한 직무·수집한 공고·학습 상태로 계산합니다.',
    trends: '지금 쓰이는 기술의 변화를 기준일과 함께 정리하고 원리를 설명하는 책으로 잇습니다. 유효기간이 지나면 "재확인 필요"로 표시합니다.',
    domain: '산업 도메인은 현장(업종)별 서가로, 회계·경제·경영·의료 같은 학습 분야는 입문 → 자격 수준 → 전문가 수준 사다리로 정리합니다.',
  };
  const tabs = <Tabs label="서재 구역" current={t} items={TABS.map(([k, text, to]) => [k, text, to, counts[k]])} />;
  return <div className="library">
    <Finder key={t} track={t} initialQ={query.get('q')} initialBm={query.get('bm') === '1'} initialDisc={query.get('disc')} tabs={tabs} lede={LEDE[t]} />
  </div>;
}
