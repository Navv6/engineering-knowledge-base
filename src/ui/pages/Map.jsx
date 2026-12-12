import { useMemo, useState } from 'react';
import { neighbors, learningPath } from '../../core.js';
import { DISCIPLINE_COLOR } from '../../viz.js';
import { KB, STAGE_KO, discGroup } from '../data.js';
import { useLearning, statusByConcept } from '../store-hook.js';
import { href } from '../router.js';
import { Tabs, PageHead, DiscChip, StatusPill, artHref } from '../components.jsx';

const GROUPS = [['foundations', '기초 학문', '모든 분야의 바탕. 선행 관계가 깊다'], ['engineering', '실무 기술', '시스템을 만들고 운영할 때 쓰는 기술'], ['domain', '도메인', '공학 밖 현장과 학습 분야']];

function Ring({ value, total }) {
  const r = 18, C = 2 * Math.PI * r, p = total ? value / total : 0;
  return <svg className="ring" width="46" height="46" viewBox="0 0 46 46" aria-hidden="true">
    <circle cx="23" cy="23" r={r} fill="none" stroke="var(--border-subtle)" strokeWidth="5" />
    <circle cx="23" cy="23" r={r} fill="none" stroke="var(--dc)" strokeWidth="5" strokeDasharray={`${C * p} ${C}`} strokeLinecap="round" transform="rotate(-90 23 23)" />
  </svg>;
}

function Atlas() {
  useLearning();
  const stc = statusByConcept();
  return <div className="atlas">{GROUPS.map(([g, title, note]) => {
    const ds = KB.DISC_ORDER.filter((d) => discGroup(d) === g && KB.concepts.some((c) => c.discipline === d));
    return <section key={g} className="atlas-group" aria-labelledby={`ag-${g}`}>
      <h2 id={`ag-${g}`}>{title} <small className="muted">{note}</small></h2>
      <ul className="atlas-grid">{ds.map((d) => {
        const cs = KB.concepts.filter((c) => c.discipline === d);
        const withArt = cs.filter((c) => KB.FIRST_ART[c.id]).length;
        const done = cs.filter((c) => stc[c.id] === 'understood').length;
        return <li key={d} style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}>
          <a className="atlas-tile" href={href(`/field/${d}`)} data-disc={d}>
            <Ring value={done} total={withArt} />
            <span className="atlas-text"><b>{KB.disciplines[d].ko}</b><span className="muted small">{KB.disciplines[d].en}</span>
              <span className="small">이해 {done} · 책 {withArt} · 개념 {cs.length}</span></span>
          </a>
        </li>;
      })}</ul>
    </section>;
  })}</div>;
}

function ExploreDetail({ id, onPick, stc }) {
  if (!id || !KB.CON[id]) return <p className="muted">개념을 고르세요. 그 개념을 이해하려면 무엇부터 읽어야 하는지 순서대로 보여 줍니다.</p>;
  const c = KB.CON[id]; const nb = neighbors(id, KB.relations); const a = KB.FIRST_ART[id];
  const path = learningPath(id, KB.relations, KB.DEPTH);
  const pathArts = path.filter((x) => KB.FIRST_ART[x]);
  const doneN = pathArts.filter((x) => stc[x] === 'understood').length;
  const nextUp = pathArts.find((x) => stc[x] !== 'understood');
  const Pick = ({ cid }) => <button type="button" className="linkish" data-cid={cid} onClick={() => onPick(cid)}>{KB.CON[cid]?.title_ko || cid}</button>;
  const Chips = ({ ids }) => (ids.length ? ids.map((x, i) => <span key={x}>{i ? ' · ' : ''}<Pick cid={x} /></span>) : <span className="muted">없음</span>);
  return <>
    <p className="eyebrow"><DiscChip d={c.discipline} /> <span className="muted small">{(KB.DEPTH[id] || 0) + 1}단계</span></p>
    <h2>{c.title_ko}</h2><p className="en">{c.title_en}</p>
    {a ? <p><StatusPill st={stc[id]} /> <a className="btn small" href={artHref(a.id)}>책 펼치기</a></p> : <p className="muted">책 준비 중{c.planned_article ? ` (${c.planned_article})` : ''}</p>}
    <h3>학습 경로 <small className="muted">{path.length ? `선행 ${path.length}개 · 책 ${pathArts.length}편 중 ${doneN}편 이해` : '선행 개념 없음, 바로 읽을 수 있습니다'}</small></h3>
    {nextUp ? <p className="small">다음에 읽을 것: <a href={artHref(KB.FIRST_ART[nextUp].id)}>{KB.CON[nextUp].title_ko}</a></p> : null}
    {path.length ? <ol className="ex-path">{path.map((x) => <li key={x} className={stc[x] === 'understood' ? 'done' : ''}><Pick cid={x} /> {KB.FIRST_ART[x] ? <StatusPill st={stc[x]} /> : <span className="pill ghost">준비 중</span>} <small className="muted">{(KB.DEPTH[x] || 0) + 1}단계</small></li>)}<li className="here"><b>{c.title_ko}</b></li></ol> : null}
    <dl className="kv"><dt>바로 위 선행</dt><dd><Chips ids={nb.prerequisites} /></dd><dt>다음에 배울 개념</dt><dd><Chips ids={nb.next} /></dd><dt>응용</dt><dd><Chips ids={nb.applications} /></dd><dt>관련</dt><dd><Chips ids={[...nb.related, ...nb.appliedFrom]} /></dd></dl>
  </>;
}

const ex = { sel: null, q: '', hidePlanned: false };
function Explore() {
  useLearning();
  const [sel, setSel] = useState(ex.sel);
  const [q, setQ] = useState(ex.q);
  const [hide, setHide] = useState(ex.hidePlanned);
  Object.assign(ex, { sel, q, hidePlanned: hide });
  const stc = statusByConcept();
  const qq = q.trim().toLowerCase();
  const match = (c) => (!qq || `${c.title_ko} ${c.title_en} ${c.id}`.toLowerCase().includes(qq)) && !(hide && !KB.FIRST_ART[c.id]);
  const groups = KB.DISC_ORDER.map((d) => [d, KB.concepts.filter((c) => c.discipline === d).sort((a, b) => KB.DEPTH[a.id] - KB.DEPTH[b.id] || a.title_ko.localeCompare(b.title_ko, 'ko'))]).filter(([, cs]) => cs.length);
  let n = 0;
  const pick = (id, fromList) => {
    setSel(id);
    if (fromList && matchMedia('(max-width: 1023px)').matches) requestAnimationFrame(() => document.getElementById('ex-detail')?.scrollIntoView({ block: 'start' }));
  };
  const list = groups.map(([d, cs]) => {
    const vis = cs.filter(match);
    n += vis.length;
    if (!vis.length) return null;
    const withArt = cs.filter((c) => KB.FIRST_ART[c.id]).length;
    const done = cs.filter((c) => stc[c.id] === 'understood').length;
    return <details key={d} className="ex-disc" data-disc={d} open>
      <summary><i className="dot" style={{ background: `var(${DISCIPLINE_COLOR[d]})` }} /><b>{KB.disciplines[d].ko}</b><span className="muted small">이해 {done} / 책 {withArt} / 개념 {cs.length}</span><span className="ex-bar" aria-hidden="true"><i style={{ width: `${withArt ? Math.round((done / withArt) * 100) : 0}%` }} /></span></summary>
      <ul className="ex-items">{vis.map((c) => <li key={c.id} data-cid={c.id} data-planned={KB.FIRST_ART[c.id] ? undefined : '1'}>
        <button type="button" className="ex-item" data-cid={c.id} aria-pressed={sel === c.id} onClick={() => pick(c.id, true)}><span className="ex-t">{c.title_ko}</span><span className="ex-meta">{KB.FIRST_ART[c.id] ? <StatusPill st={stc[c.id]} /> : <span className="pill ghost">준비 중</span>}<small className="muted">{(KB.DEPTH[c.id] || 0) + 1}단계</small></span></button>
      </li>)}</ul>
    </details>;
  });
  return <>
    <div className="ex-tools" role="search"><label htmlFor="ex-q" className="sr-only">개념 이름 검색</label><input id="ex-q" type="search" placeholder="개념 이름으로 찾기 (예: 엔트로피, B-tree)" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      <label className="inline"><input type="checkbox" id="ex-hide" checked={hide} onChange={(e) => setHide(e.target.checked)} /> 준비 중 개념 숨기기</label><span className="muted small" id="ex-count" aria-live="polite">{n}개 표시</span></div>
    <div className="ex-wrap"><div className="ex-list">{list}</div><aside id="ex-detail" className="ex-detail" aria-live="polite"><ExploreDetail id={sel} onPick={(id) => pick(id, false)} stc={stc} /></aside></div>
  </>;
}

export function MapPage({ mode }) {
  const m = mode === 'concepts' ? 'concepts' : '';
  return <div className="map-page">
    <PageHead title="지도" lede={m ? `개념 ${KB.concepts.length}개를 분야별로 묶었습니다. 개념을 고르면 그 개념까지 가는 학습 경로(먼저 알아야 할 개념을 배울 순서)와 다음 개념을 보여 줍니다. 단계는 먼저 알아야 할 개념의 깊이입니다(1단계 = 선행 개념 없음, 서재의 기초 학문 단계와 같음).` : '분야마다 얼마나 읽었는지 한눈에 봅니다. 분야를 고르면 입문부터 전문가 수준까지 이어지는 노선을 따라갈 수 있습니다.'} />
    <Tabs label="지도 보기 방식" current={m} items={[['', '분야', '/map'], ['concepts', '개념 탐색', '/map/concepts']]} />
    {m ? <Explore /> : <Atlas />}
  </div>;
}

/** 노선: 분야 하나의 개념을 세부 분야별 선으로, 정거장은 단계(또는 선행 깊이) 순 */
export function FieldPage({ d }) {
  const s = useLearning();
  const stc = useMemo(() => statusByConcept(), [s.savedAt]);
  const disc = KB.disciplines[d];
  if (!disc) return <PageHead title="분야를 찾을 수 없습니다" lede={<><a href={href('/map')}>지도</a>에서 분야를 고르세요.</>} />;
  const all = KB.concepts.filter((c) => c.discipline === d);
  const declared = disc.subfields || [];
  const subs = [...declared, ...new Set(all.map((c) => c.subfield || '').filter((x) => !declared.includes(x)))];
  const crossOf = (cid) => {
    const others = new Set();
    for (const r of KB.relations) {
      const o = r.from === cid ? r.to : r.to === cid ? r.from : null;
      if (o && KB.CON[o] && KB.CON[o].discipline !== d) others.add(KB.CON[o].discipline);
    }
    return [...others];
  };
  const withArt = all.filter((c) => KB.FIRST_ART[c.id]).length;
  const done = all.filter((c) => stc[c.id] === 'understood').length;
  return <div className="field-page" style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}>
    <PageHead eyebrow={<a href={href('/map')}>← 지도</a>} title={`${disc.ko} 노선`} lede={`${disc.en} · 개념 ${all.length}개 · 책 ${withArt}편 · 이해 ${done}편. 정거장은 ${declared.length ? '단계(입문 → 자격 수준 → 전문가 수준)' : '선행 깊이'} 순서이고, 환승 표시는 다른 분야와 이어진 개념입니다.`} />
    <ul className="line-legend small muted"><li><i className="st done" />이해</li><li><i className="st open" />책 있음</li><li><i className="st plan" />준비 중</li></ul>
    {subs.map((sf) => {
      const cs = all.filter((c) => (c.subfield || '') === sf).sort((x, y) => (x.stage || 1) - (y.stage || 1) || (KB.DEPTH[x.id] || 0) - (KB.DEPTH[y.id] || 0) || x.title_ko.localeCompare(y.title_ko, 'ko'));
      if (!cs.length) return <section key={sf || '-'} className="line"><h2>{sf} <small className="muted">준비 중</small></h2></section>;
      return <section key={sf || '-'} className="line" aria-label={`${sf || disc.ko} 노선`}>
        <h2>{sf || '본선'} <small className="muted">{cs.filter((c) => KB.FIRST_ART[c.id]).length}/{cs.length}</small></h2>
        <ol className="stations">{cs.map((c, i) => {
          const a = KB.FIRST_ART[c.id];
          const st = a ? (stc[c.id] === 'understood' ? 'done' : 'open') : 'plan';
          const stageChange = declared.length && (i === 0 || (cs[i - 1].stage || 1) !== (c.stage || 1));
          const cross = crossOf(c.id);
          return <li key={c.id} className={`station st-${st}`} data-cid={c.id}>
            <span className="stage-mark small">{stageChange ? STAGE_KO[c.stage || 1] : ''}</span>
            <i className="st" aria-hidden="true" />
            <span className="station-name">{a ? <a href={artHref(a.id)}>{c.title_ko}</a> : <>{c.title_ko} <small className="muted">준비 중</small></>}</span>
            <span className="station-meta">{a ? <StatusPill st={stc[c.id]} /> : null}{cross.length ? <span className="chip transfer" title={`환승: ${cross.map((x) => KB.disciplines[x]?.ko).join(', ')}`}>환승 {cross.length}</span> : null}</span>
          </li>;
        })}</ol>
      </section>;
    })}
  </div>;
}
