// 홈 서재. 큰 분류(기초 학문 · 실무 기술 · 도메인 지식) → 분야 → 개념의 세 단계로 펼친다.
//  보기 방식은 설정(화면 › 홈 서재 보기)에서 고른다: 점 격자 · 진도 막대 · 면적 타일 · 진도 링. 데이터와 동작은 같다.
//  분야를 고르면 그 분야 개념을 학습 순서대로 목차처럼 보여 준다(번호 · 제목 · 점선 · 단계/분량 · 상태).
//  공개된 글만 링크, 준비 중은 흐리게(P06). 글을 열 때는 목록 줄이 글 표지로 이어지는 화면 전환을 쓴다.
import { flushSync } from 'react-dom';
import { DISCIPLINE_COLOR } from '../viz.js';
import { STATUS } from '../core.js';
import { KB, STAGE_KO, FOUNDATION_DISC } from './data.js';
import { prog } from './store-hook.js';
import { navigateNow, href } from './router.js';
import { reducedMotion } from './prefs.js';

const ribbonOf = (p) => (p.bookmarked ? 'bookmark' : p.status === 'reading' ? 'reading' : '');
const dcol = (d) => `var(${DISCIPLINE_COLOR[d]})`;
const GLYPH = { unread: '○', reading: '◐', understood: '●', review: '↻' };

/** 글을 연다: 누른 줄이 살짝 밀려 나간 뒤 글 표지로 이어지는 화면 전환(View Transitions). 동작 줄이기면 바로 이동 */
export async function pullBook(el, id) {
  const path = `/a/${id}`;
  if (!el || reducedMotion() || typeof el.animate !== 'function') { location.hash = path; return; }
  el.classList.add('pulling');
  try {
    await el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(10px)' }], { duration: 160, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' }).finished;
  } catch { /* 동작이 취소되어도 이동은 계속 */ }
  if (!document.startViewTransition) { navigateNow(path); return; }
  el.style.viewTransitionName = 'book';
  document.documentElement.classList.add('vt-book');
  const vt = document.startViewTransition(() => { flushSync(() => navigateNow(path)); });
  vt.finished.finally(() => document.documentElement.classList.remove('vt-book'));
}

/** 개념 한 개의 학습 정보 */
function item(c) {
  const arts = KB.ART_BY_CONCEPT[c.id] || [];
  const a = arts[0];
  const p = a ? prog(a.id) : null;
  return { c, a, arts, p, d: c.discipline, pub: !!a, und: arts.some((x) => prog(x.id).status === 'understood'), ribbon: p ? ribbonOf(p) : '' };
}
const agg = (key, label, items, color) => ({ key, label, items, color, n: items.length, pub: items.filter((x) => x.pub).length, und: items.filter((x) => x.und).length });

/** 학습 순서: 단계(도메인) → 선행 깊이 → 커리큘럼 순서 */
function learningOrder(items) {
  const oi = new Map(KB.ORDER.map((a, i) => [a.id, i]));
  return [...items].sort((x, y) => (x.c.stage || 0) - (y.c.stage || 0) || (KB.DEPTH[x.c.id] || 0) - (KB.DEPTH[y.c.id] || 0)
    || (oi.get(x.a?.id) ?? 999) - (oi.get(y.a?.id) ?? 999) || x.c.id.localeCompare(y.c.id));
}

export const CATEGORY_OF = (d) => (FOUNDATION_DISC.includes(d) ? 'foundations' : KB.disciplines[d].group === 'domain' ? 'domain' : 'engineering');
const CAT_LABEL = { foundations: '기초 학문', engineering: '실무 기술', domain: '도메인 지식' };

/** 큰 분류 → 분야 → 개념(학습 순서) */
export function shelfTree() {
  return ['foundations', 'engineering', 'domain'].map((k) => {
    const groups = KB.DISC_ORDER.filter((d) => CATEGORY_OF(d) === k)
      .map((d) => agg(d, KB.disciplines[d].ko, learningOrder(KB.concepts.filter((c) => c.discipline === d).map(item)), dcol(d)));
    const cat = agg(k, CAT_LABEL[k], groups.flatMap((g) => g.items), 'var(--accent-primary)');
    cat.groups = groups;
    return cat;
  });
}

/* ---------- 그림 조각 ---------- */
function Cells({ items, todayIds }) {
  return <span className="cells" aria-hidden="true">{items.map((x) => <i key={x.c.id}
    className={`cell${x.pub ? '' : ' plan'}${x.und ? ' und' : ''}${x.a && todayIds.has(x.a.id) ? ' today' : ''}`}
    data-ribbon={x.ribbon || undefined} style={{ '--c': dcol(x.d) }} />)}</span>;
}
function Bar({ g, cat }) {
  // 분류 막대는 분야별 색 조각으로, 분야 막대는 한 색으로. 이해 완료는 잉크색이 먼저 채운다
  const parts = cat ? g.groups.map((s) => [s.key, s.pub - s.und, s.color]) : [[g.key, g.pub - g.und, g.color]];
  return <span className="bar" aria-hidden="true">
    {g.und ? <i style={{ width: `${(g.und / g.n) * 100}%`, background: 'var(--text-primary)' }} /> : null}
    {parts.map(([k, v, c]) => (v > 0 ? <i key={k} style={{ width: `${(v / g.n) * 100}%`, background: c }} /> : null))}
  </span>;
}
function Ring({ g, size }) {
  const r = size / 2 - 5, L = 2 * Math.PI * r, c = size / 2;
  return <svg className="ring-svg" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
    <circle cx={c} cy={c} r={r} fill="none" stroke="var(--surface-sunken)" strokeWidth="6" />
    <circle cx={c} cy={c} r={r} fill="none" stroke={g.color} strokeWidth="6" strokeDasharray={`${(g.pub / g.n) * L} ${L}`} transform={`rotate(-90 ${c} ${c})`} />
    {g.und ? <circle cx={c} cy={c} r={r} fill="none" stroke="var(--text-primary)" strokeWidth="6" strokeDasharray={`${(g.und / g.n) * L} ${L}`} transform={`rotate(-90 ${c} ${c})`} /> : null}
    <text x={c} y={c + 4} textAnchor="middle" className="ring-num">{g.pub}/{g.n}</text>
  </svg>;
}
const Count = ({ g }) => <span className="ov-count mono">{g.pub}/{g.n}{g.und ? <> · 이해 {g.und}</> : null}</span>;
const SrDesc = ({ g }) => <span className="sr-only">: 개념 {g.n}개 중 공개 {g.pub}권, 이해 {g.und}권</span>;

function Face({ g, view, cat, todayIds, open }) {
  const name = <b className="ov-name">{cat ? <span className="chev" aria-hidden="true">{open ? '▾' : '▸'}</span> : null}{g.label}</b>;
  if (view === 'bars') return <span className="ov-face">{name}<Bar g={g} cat={cat} /><Count g={g} /><SrDesc g={g} /></span>;
  if (view === 'rings') return <span className="ov-face"><Ring g={g} size={cat ? 96 : 64} />{name}{g.und ? <span className="ov-count mono">이해 {g.und}</span> : null}<SrDesc g={g} /></span>;
  if (view === 'tiles') return <span className="ov-face" style={{ '--fill': `${(g.pub / g.n) * 100}%`, '--c': g.color }}>{name}<Count g={g} /><i className="tile-fill" aria-hidden="true" /><SrDesc g={g} /></span>;
  return <span className="ov-face">{name}<Count g={g} /><Cells items={g.items} todayIds={todayIds} /><SrDesc g={g} /></span>;
}

/** 서재 개요: 분류 버튼(펼치기) 아래에 분야 버튼(고르기) */
export function ShelfOverview({ tree, view, openCats, onToggle, sel, onSelect, todayIds }) {
  return <div className={`ov ov-${view}`}>
    {tree.map((cat) => {
      const open = openCats.has(cat.key);
      return <section key={cat.key} className={`ov-cat${open ? ' open' : ''}`} data-cat={cat.key} style={{ '--n': cat.n }}>
        <button type="button" className="ov-btn ov-head" aria-expanded={open} aria-controls={`ov-sub-${cat.key}`} onClick={() => onToggle(cat.key)}>
          <Face g={cat} view={view} cat todayIds={todayIds} open={open} />
        </button>
        <div className="ov-sub" id={`ov-sub-${cat.key}`} hidden={!open}>
          {cat.groups.map((g) => <button key={g.key} type="button" className="ov-btn ov-disc" data-disc={g.key} aria-pressed={sel === g.key}
            style={{ '--n': g.n, '--c': g.color }} onClick={() => onSelect(g.key)}>
            <Face g={g} view={view} todayIds={todayIds} />
          </button>)}
        </div>
      </section>;
    })}
  </div>;
}

/** 분야 목차: 학습 순서 번호 · 제목 · 점선 · 단계/분량 · 상태 */
export function ShelfIndex({ g, todayIds }) {
  const d = g.key;
  return <section className="shelf-index" aria-labelledby="six-h" data-shelf={d} style={{ '--c': g.color }}>
    <div className="shelf-head">
      <h3 id="six-h">{g.label} <span className="muted">학습 순서</span></h3>
      <span className="muted small">개념 {g.n}개 · 공개 {g.pub}권 · 이해 {g.und}권{g.n - g.pub ? ` · 준비 중 ${g.n - g.pub}` : ''}</span>
      <a className="small shelf-more" href={href(`/field/${d}`)}>{g.label} 노선 보기</a>
    </div>
    <ol className="ix">
      {g.items.map((x, i) => {
        const today = x.a && todayIds.has(x.a.id);
        const meta = x.a ? `${x.a.difficulty} · ${x.a.reading_minutes}분` : (x.c.stage ? STAGE_KO[x.c.stage] : '');
        return <li key={x.c.id} className={`ix-item${x.pub ? '' : ' plan'}`} data-status={x.p?.status} data-ribbon={x.ribbon || undefined}>
          <span className="ix-n mono" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
          <span className="ix-t">
            {x.ribbon ? <i className={`ix-ribbon ${x.ribbon}`} aria-hidden="true" /> : null}
            {x.a ? <a href={href(`/a/${x.a.id}`)} className="spine" data-id={x.a.id} data-ribbon={x.ribbon || undefined}
              onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); pullBook(e.currentTarget, x.a.id); }}>{x.a.title}</a>
              : <span>{x.c.title_ko}</span>}
            {today ? <span className="ix-today">오늘</span> : null}
          </span>
          <span className="ix-lead" aria-hidden="true" />
          <span className="ix-meta">
            {meta ? <span className="mono">{meta}</span> : null}
            {x.a ? <span className={`ix-st st-${x.p.status}`}><span aria-hidden="true">{GLYPH[x.p.status]} </span>{STATUS[x.p.status].ko}</span> : <span className="ix-st">준비 중</span>}
          </span>
        </li>;
      })}
    </ol>
  </section>;
}

export function ShelfLegend({ view }) {
  return <ul className="shelf-legend small muted" aria-label="서재 읽는 법">
    {view === 'waffle' ? <><li><i className="lg-cell" />공개된 글</li><li><i className="lg-cell plan" />준비 중</li><li><i className="lg-cell und" />이해 완료</li><li><i className="lg-today" />오늘 꺼낼 책</li></>
      : <><li><i className="lg-cell" />공개</li><li><i className="lg-cell und" />이해 완료</li><li><i className="lg-cell plan" />준비 중(빈 부분)</li></>}
    <li>색 = 분야</li>
  </ul>;
}
