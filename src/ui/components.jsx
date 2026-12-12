// 여러 화면이 함께 쓰는 작은 조각
import { STATUS } from '../core.js';
import { DISCIPLINE_COLOR } from '../viz.js';
import { KB, TRACK_KO, STAGE_KO, briefStale, notePlacement } from './data.js';
import { prog } from './store-hook.js';
import { href } from './router.js';

export const artHref = (id) => href(`/a/${id}`);

export function DiscChip({ d }) {
  return <span className="chip disc" style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}>{KB.disciplines[d]?.ko || d}</span>;
}
const GLYPH = { unread: '○', reading: '◐', understood: '●', review: '↻' };
export function StatusPill({ st }) {
  return <span className={`pill st-${st}`}><span className="glyph" aria-hidden="true">{GLYPH[st] || '○'}</span>{STATUS[st]?.ko || st}</span>;
}
export const Minutes = ({ a }) => <span className="chip mono">{a.reading_minutes}분</span>;
export function PendingPill({ a }) {
  return a.quality_pending ? <span className="pill warn" title="설명 깊이·출처가 기준에 못 미쳐 보강 예정인 노트입니다">보강 예정</span> : null;
}
export function BriefBadge({ a }) {
  return <>
    <span className="chip mono">기준일 {a.as_of}</span>
    {briefStale(a)
      ? <span className="pill warn" title={`유효기간 ${a.valid_until}이 지났습니다. 내용이 바뀌었을 수 있습니다.`}>재확인 필요</span>
      : <span className="pill ok">유효 ~{a.valid_until}</span>}
  </>;
}
export function ArticleDisc({ a }) {
  const { shelf, sector } = a.track === 'domain' ? notePlacement(a) : {};
  if (!shelf) return <DiscChip d={KB.CON[a.concept].discipline} />;
  return <><span className="chip note-shelf-badge">{shelf}</span>{sector ? <span className="chip">{sector}</span> : null}</>;
}
export function ConceptLink({ cid }) {
  const c = KB.CON[cid];
  if (!c) return <>{cid}</>;
  const a = KB.FIRST_ART[cid];
  return a ? <a href={artHref(a.id)}>{c.title_ko}</a> : <span className="planned" title="아직 작성·검증되지 않은 개념">{c.title_ko} <small>준비 중</small></span>;
}
export function Html({ html, className, as: Tag = 'div', ...rest }) {
  return <Tag className={className} {...rest} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Snippet({ text, query }) {
  const terms = query.trim().split(/\s+/).filter(Boolean).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!terms.length) return <p className="snippet">{text}</p>;
  const parts = text.split(new RegExp(`(${terms.join('|')})`, 'gi'));
  return <p className="snippet">{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</p>;
}

export function ArticleCard({ a, reason = '', snippet = '', query = '' }) {
  const p = prog(a.id);
  return <article className="card">
    <div className="card-top"><span className="mono id">{a.id}</span><StatusPill st={p.status} />{p.bookmarked ? <span className="bm" title="책갈피">책갈피</span> : null}</div>
    <h3><a href={artHref(a.id)}>{a.title}</a></h3>
    <p className="en">{a.title_en}</p>
    <div className="chips"><ArticleDisc a={a} /><span className="chip">{TRACK_KO[a.track]}</span><span className="chip">{a.difficulty}</span><span className="chip mono">{a.depth.join('·')}</span><Minutes a={a} />{a.track === 'trends' ? <BriefBadge a={a} /> : null}<PendingPill a={a} /></div>
    {reason ? <p className="reason">{reason}</p> : null}
    {snippet ? <Snippet text={snippet} query={query} /> : null}
  </article>;
}

/** 탭(링크 기반: 주소가 바뀌므로 뒤로 가기·공유가 된다) */
export function Tabs({ items, current, label }) {
  return <nav className="tabs" aria-label={label}>
    {items.map(([key, text, to, count]) => (
      <a key={key} href={href(to)} className="tab" aria-current={current === key ? 'page' : undefined}>{text}{count != null ? <span className="count mono">{count}</span> : null}</a>
    ))}
  </nav>;
}

/** 분절 선택(라디오 묶음) */
export function Seg({ name, legend, value, options, onChange, className = '', id }) {
  return <fieldset className={`seg ${className}`} id={id}>
    <legend>{legend}</legend>
    {options.map(([v, t]) => (
      <label key={v}><input type="radio" name={name} value={v} checked={String(value) === String(v)} onChange={() => onChange(v)} /><span>{t}</span></label>
    ))}
  </fieldset>;
}

export function PageHead({ eyebrow, title, lede, children }) {
  return <header className="page-head">
    {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
    <h1>{title}</h1>
    {lede ? <p className="lede">{lede}</p> : null}
    {children}
  </header>;
}

export function LadderItem({ c }) {
  const a = KB.FIRST_ART[c.id];
  return a
    ? <li><a href={artHref(a.id)}>{c.title_ko}</a> <span className="mono muted small">{a.id}</span> <StatusPill st={prog(a.id).status} /><PendingPill a={a} /></li>
    : <li className="planned">{c.title_ko} <small>준비 중</small></li>;
}
export { STAGE_KO };
