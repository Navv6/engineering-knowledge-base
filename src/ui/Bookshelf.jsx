// 서재(시안 "한 지도, 세 배율"의 서재 배율).
//  1) 개념 띠(ConceptStrip): 개념 188개를 분야별 얇은 책등으로 한눈에 본다.
//     채움 = 공개된 글, 윤곽 = 준비 중, 높이 = 단계(도메인: 입문·자격·전문가, 공학은 한 높이), 아래 띠 = 이해 완료.
//  2) 펼친 서가(OpenShelf): 분야를 고르면 그 분야 책을 눕혀 쌓은 더미로 보여 준다(제목을 끝까지 가로로 읽는다).
//     책을 누르면 더미에서 옆으로 빼낸 뒤 표지로 연다.
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { DISCIPLINE_COLOR } from '../viz.js';
import { STATUS } from '../core.js';
import { KB, STAGE_KO } from './data.js';
import { prog } from './store-hook.js';
import { navigateNow, href } from './router.js';
import { reducedMotion } from './prefs.js';

const WIDTH = { 입문: 34, 중급: 38, 심화: 42 }; // 눕힌 책의 두께 = 난이도
const ribbonOf = (p) => (p.bookmarked ? 'bookmark' : p.status === 'reading' ? 'reading' : '');
const dc = (d) => ({ '--dc': `var(${DISCIPLINE_COLOR[d]})` });

/** 책을 꺼내 펼친다: 꺼내기 동작 → 책등과 글 표지를 잇는 화면 전환 */
export async function pullBook(el, id) {
  const path = `/a/${id}`;
  if (!el || reducedMotion() || typeof el.animate !== 'function') { location.hash = path; return; }
  el.classList.add('pulling');
  try {
    await el.animate([
      { transform: 'translateX(0) scale(1)' },
      { transform: 'translateX(18px) scale(1)', offset: 0.5 },
      { transform: 'translateX(26px) scale(1.03)' },
    ], { duration: 380, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' }).finished;
  } catch { /* 동작이 취소되어도 이동은 계속 */ }
  if (!document.startViewTransition) { navigateNow(path); return; }
  el.style.viewTransitionName = 'book';
  document.documentElement.classList.add('vt-book');
  const vt = document.startViewTransition(() => { flushSync(() => navigateNow(path)); });
  vt.finished.finally(() => document.documentElement.classList.remove('vt-book'));
}

/** 분야별 개념 목록: 공개된 글은 커리큘럼 순서, 준비 중은 단계·선행 깊이 순서 */
export function shelfGroups() {
  const oi = new Map(KB.ORDER.map((a, i) => [a.concept, i]));
  return KB.DISC_ORDER.map((d) => {
    const list = KB.concepts.filter((c) => c.discipline === d).map((c) => ({ c, arts: KB.ART_BY_CONCEPT[c.id] || [] }));
    list.sort((x, y) => (y.arts.length > 0) - (x.arts.length > 0) || (x.c.stage || 0) - (y.c.stage || 0)
      || (oi.get(x.c.id) ?? 999) - (oi.get(y.c.id) ?? 999) || (KB.DEPTH[x.c.id] || 0) - (KB.DEPTH[y.c.id] || 0) || x.c.id.localeCompare(y.c.id));
    const pub = list.filter((x) => x.arts.length).length;
    const understood = list.filter((x) => x.arts.some((a) => prog(a.id).status === 'understood')).length;
    return { d, list, pub, understood, domain: KB.disciplines[d].group === 'domain' };
  });
}

const STRIP_H = { 0: 0.62, 1: 0.46, 2: 0.7, 3: 0.94 };

function GroupButton({ g, open, todayIds, onOpen }) {
  const ko = KB.disciplines[g.d].ko;
  return <button type="button" className="cs-group" data-disc={g.d} aria-pressed={open} onClick={() => onOpen(g.d)}
    style={{ ...dc(g.d), '--n': g.list.length }}>
    <span className="cs-spines" aria-hidden="true">
      {g.list.map(({ c, arts }) => {
        const a = arts[0];
        const p = a ? prog(a.id) : null;
        return <i key={c.id} className={`cs-spine${a ? '' : ' plan'}${a && todayIds.has(a.id) ? ' today' : ''}`}
          data-status={p?.status} data-ribbon={p ? ribbonOf(p) || undefined : undefined}
          style={{ '--f': STRIP_H[c.stage || 0] }} />;
      })}
    </span>
    <span className="cs-label"><b>{ko}</b><span className="mono">{g.pub}/{g.list.length}</span><span className="sr-only"> 서가 열기: 개념 {g.list.length}개 중 공개 {g.pub}권, 이해 {g.understood}권</span></span>
  </button>;
}

/** 개념 띠: 공학 한 줄, 도메인 한 줄 */
export function ConceptStrip({ groups, openD, todayIds, onOpen }) {
  const rows = [['공학', groups.filter((g) => !g.domain)], ['도메인', groups.filter((g) => g.domain)]];
  return <div className="cs" role="group" aria-label="분야별 서가">
    {rows.map(([name, gs]) => <div key={name} className="cs-row">
      <span className="cs-row-name">{name}</span>
      <div className="cs-groups">{gs.map((g) => <GroupButton key={g.d} g={g} open={openD === g.d} todayIds={todayIds} onOpen={onOpen} />)}</div>
    </div>)}
  </div>;
}

function Spine({ a, today, onPeek }) {
  const p = prog(a.id);
  const d = KB.CON[a.concept].discipline;
  const h = 84 + Math.min(16, Math.round(a.reading_minutes / 2)); // 눕힌 책의 길이(%) = 분량
  const ribbon = ribbonOf(p);
  const extra = ` · ${a.difficulty} · ${STATUS[p.status].ko}${p.bookmarked ? ' · 책갈피' : ''}${today ? ' · 오늘 꺼낼 책' : ''}`;
  return <li className="slot">
    <a href={href(`/a/${a.id}`)} className={`spine${today ? ' today' : ''}`} data-id={a.id} data-status={p.status} data-ribbon={ribbon || undefined}
      style={{ ...dc(d), '--len': `${h}%`, '--thick': `${WIDTH[a.difficulty] || 32}px` }}
      onMouseEnter={(e) => onPeek(e.currentTarget, a.title, `${a.difficulty} · ${a.reading_minutes}분 · ${STATUS[p.status].ko}${p.bookmarked ? ' · 책갈피' : ''}`)} onMouseLeave={() => onPeek(null)}
      onFocus={(e) => onPeek(e.currentTarget, a.title, `${a.difficulty} · ${a.reading_minutes}분 · ${STATUS[p.status].ko}`)} onBlur={() => onPeek(null)}
      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); onPeek(null); pullBook(e.currentTarget, a.id); }}>
      <span className="spine-title">{a.title}</span>
      <span className="spine-meta"> {a.reading_minutes}분<span aria-hidden="true">{p.status === 'understood' ? ' ●' : p.status === 'reading' ? ' ◐' : p.status === 'review' ? ' ↻' : ''}</span></span>
      <span className="sr-only">{extra}</span>
    </a>
  </li>;
}

/** 아직 쓰지 않은 책: 윤곽만. 링크가 아니다(P06: 없는 기능을 있는 것처럼 보이지 않음) */
function PlannedSpine({ c, onPeek }) {
  const h = 86 + (c.stage || 1) * 3;
  const sub = c.stage ? `준비 중 · ${STAGE_KO[c.stage]}` : '준비 중';
  return <li className="slot">
    <span className="spine plan" tabIndex={-1} style={{ ...dc(c.discipline), '--len': `${h}%`, '--thick': '30px' }}
      onMouseEnter={(e) => onPeek(e.currentTarget, c.title_ko, sub)} onMouseLeave={() => onPeek(null)}>
      <span className="spine-title">{c.title_ko}</span>
      <span className="spine-meta">{c.stage ? STAGE_KO[c.stage] : '준비 중'}</span>
      <span className="sr-only">{sub}</span>
    </span>
  </li>;
}

export function OpenShelf({ g, todayIds }) {
  const [peek, setPeek] = useState(null);
  const onPeek = (el, title, sub) => {
    if (!el) { setPeek(null); return; }
    const r = el.getBoundingClientRect();
    setPeek({ title, sub, x: r.left + r.width / 2, y: r.top });
  };
  const ko = KB.disciplines[g.d].ko;
  const planned = g.list.length - g.pub;
  return <section className="open-shelf" aria-labelledby="open-shelf-h" data-shelf={g.d} style={dc(g.d)}>
    <div className="shelf-head">
      <h3 id="open-shelf-h">{ko} 서가</h3>
      <span className="muted small">개념 {g.list.length}개 · 공개 {g.pub}권 · 이해 {g.understood}권{planned ? ` · 준비 중 ${planned}` : ''}</span>
      <a className="small shelf-more" href={href(`/field/${g.d}`)}>{ko} 노선 보기</a>
    </div>
    <ul className="shelf-rows">
      {g.list.flatMap(({ c, arts }) => arts.length
        ? arts.map((a) => <Spine key={a.id} a={a} today={todayIds.has(a.id)} onPeek={onPeek} />)
        : [<PlannedSpine key={c.id} c={c} onPeek={onPeek} />])}
    </ul>
    {peek ? <div className="peek" role="presentation" style={{ left: peek.x, top: peek.y }}><b>{peek.title}</b><span>{peek.sub}</span></div> : null}
  </section>;
}

export function ShelfLegend() {
  return <ul className="shelf-legend small muted" aria-label="서재 읽는 법">
    <li><i className="lg-spine" />공개된 글</li>
    <li><i className="lg-spine plan" />준비 중</li>
    <li><i className="lg-spine done" />이해 완료</li>
    <li><i className="lg-ribbon bookmark" />책갈피</li>
    <li><i className="lg-ribbon reading" />읽는 중</li>
    <li><i className="lg-today" />오늘 꺼낼 책</li>
    <li>높이 = 단계(도메인), 색 = 분야</li>
  </ul>;
}
