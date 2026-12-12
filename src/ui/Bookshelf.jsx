// 서재: 글 한 편 = 책 한 권. 책등 색은 분야, 높이는 분량, 두께는 난이도.
// 책갈피 끈: 북마크한 책(붉은 끈), 읽는 중인 책(청록 끈). 이해 완료는 아래쪽 금박 표시.
// 책을 누르면 선반에서 꺼내는 동작(위로 빼고 앞으로 기울임) 뒤에 책등이 글 표지로 바뀐다(View Transitions).
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { DISCIPLINE_COLOR } from '../viz.js';
import { STATUS } from '../core.js';
import { KB } from './data.js';
import { prog } from './store-hook.js';
import { navigateNow, href } from './router.js';
import { reducedMotion } from './prefs.js';

const WIDTH = { 입문: 26, 중급: 30, 심화: 34 };
const ribbonOf = (p) => (p.bookmarked ? 'bookmark' : p.status === 'reading' ? 'reading' : '');

/** 책을 꺼내 펼친다: 꺼내기 동작 → 책등과 글 표지를 잇는 화면 전환 */
export async function pullBook(el, id) {
  const path = `/a/${id}`;
  if (!el || reducedMotion() || typeof el.animate !== 'function') { location.hash = path; return; }
  el.classList.add('pulling');
  try {
    await el.animate([
      { transform: 'translateY(0) rotateX(0deg)' },
      { transform: 'translateY(-22px) rotateX(0deg)', offset: 0.5 },
      { transform: 'translateY(-30px) translateZ(60px) rotateX(-10deg)' },
    ], { duration: 380, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' }).finished;
  } catch { /* 동작이 취소되어도 이동은 계속 */ }
  if (!document.startViewTransition) { navigateNow(path); return; }
  el.style.viewTransitionName = 'book';
  document.documentElement.classList.add('vt-book');
  const vt = document.startViewTransition(() => { flushSync(() => navigateNow(path)); });
  vt.finished.finally(() => document.documentElement.classList.remove('vt-book'));
}

function Spine({ a, today, onPeek }) {
  const p = prog(a.id);
  const d = KB.CON[a.concept].discipline;
  const h = 132 + Math.min(52, Math.round(a.reading_minutes * 1.6));
  const ribbon = ribbonOf(p);
  const label = `${a.title} · ${KB.disciplines[d].ko} · ${a.reading_minutes}분 · ${STATUS[p.status].ko}${p.bookmarked ? ' · 책갈피' : ''}${today ? ' · 오늘 꺼낼 책' : ''}`;
  return <div className="slot">
    <a href={href(`/a/${a.id}`)} className={`spine${today ? ' today' : ''}`} data-id={a.id} data-status={p.status} data-ribbon={ribbon || undefined}
      style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})`, '--h': `${h}px`, '--w': `${WIDTH[a.difficulty] || 28}px` }}
      aria-label={label}
      onMouseEnter={(e) => onPeek(e.currentTarget, a, p)} onMouseLeave={() => onPeek(null)} onFocus={(e) => onPeek(e.currentTarget, a, p)} onBlur={() => onPeek(null)}
      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); onPeek(null); pullBook(e.currentTarget, a.id); }}>
      <span className="spine-title">{a.title}</span>
      <span className="spine-foot" aria-hidden="true">{p.status === 'understood' ? '✓' : p.status === 'review' ? '↻' : ''}</span>
    </a>
  </div>;
}

/** 분야가 바뀌는 자리에 꽂는 서가 표지 */
const ShelfTag = ({ d }) => <div className="slot tag-slot" aria-hidden="true"><span className="shelf-tag" style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}>{KB.disciplines[d].ko}</span></div>;

export function Shelf({ id, title, note, books, todayIds, more }) {
  const [peek, setPeek] = useState(null);
  const wrap = useRef(null);
  const onPeek = (el, a, p) => {
    if (!el) { setPeek(null); return; }
    const r = el.getBoundingClientRect();
    setPeek({ a, p, x: r.left + r.width / 2, y: r.top });
  };
  const understood = books.filter((a) => prog(a.id).status === 'understood').length;
  let lastD = null;
  const items = [];
  for (const a of books) {
    const d = KB.CON[a.concept].discipline;
    if (d !== lastD) { items.push(<ShelfTag key={`t-${d}`} d={d} />); lastD = d; }
    items.push(<Spine key={a.id} a={a} today={todayIds.has(a.id)} onPeek={onPeek} />);
  }
  return <section className="shelf" aria-labelledby={`shelf-${id}`} data-shelf={id}>
    <div className="shelf-head">
      <h2 id={`shelf-${id}`}>{title}</h2>
      <span className="muted small">{books.length}권 · 이해 {understood}권</span>
      {note ? <span className="muted small shelf-note">{note}</span> : null}
      {more ? <a className="small shelf-more" href={more}>목록으로 보기</a> : null}
    </div>
    <div className="shelf-rows" ref={wrap}>{items}</div>
    {peek ? <div className="peek" role="presentation" style={{ left: peek.x, top: peek.y }}>
      <b>{peek.a.title}</b>
      <span>{KB.disciplines[KB.CON[peek.a.concept].discipline].ko} · {peek.a.difficulty} · {peek.a.reading_minutes}분</span>
      <span>{STATUS[peek.p.status].ko}{peek.p.bookmarked ? ' · 책갈피' : ''}</span>
    </div> : null}
  </section>;
}

export function ShelfLegend() {
  return <ul className="shelf-legend small muted" aria-label="서재 읽는 법">
    <li><i className="lg-ribbon bookmark" />책갈피(북마크)</li>
    <li><i className="lg-ribbon reading" />읽는 중</li>
    <li><i className="lg-foil">✓</i>이해 완료</li>
    <li><i className="lg-today" />오늘 꺼낼 책</li>
    <li>책 높이 = 분량, 두께 = 난이도, 색 = 분야</li>
  </ul>;
}
