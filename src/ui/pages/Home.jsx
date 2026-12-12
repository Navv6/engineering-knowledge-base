import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { pickToday, weeklyReview, dateInTZ, dueCards, SRS_INTERVALS } from '../../core.js';
import { DISCIPLINE_COLOR } from '../../viz.js';
import { KB, DAYS, FOUNDATION_DISC, TRACK_KO, notePlacement } from '../data.js';
import { useLearning, prog, priorities } from '../store-hook.js';
import { href } from '../router.js';
import { ShelfOverview, ShelfIndex, ShelfLegend, shelfTree, CATEGORY_OF, pullBook } from '../Bookshelf.jsx';
import { usePrefs, setPrefs, SHELF_VIEWS } from '../prefs.js';
import { StatusPill, Minutes, ArticleDisc, BriefBadge, Html, artHref } from '../components.jsx';
import { NewsStrip } from '../News.jsx';

let lastSel = null; let lastCats = null; // 홈을 다시 열어도 고른 분야·펼친 분류 유지

const fmtDue = (iso) => { const d = Math.round((Date.parse(iso) - Date.now()) / 86400000); return d <= 0 ? '오늘' : `${d}일 뒤`; };

/** 오늘 꺼낼 책. 누르면 그 분야 서가를 펼치고 같은 책을 선반에서 꺼낸다 */
function TodayBook({ x, lane, primary, onOpen }) { // onOpen: 그 분야 목차를 펼친다
  const a = x.article;
  const d = KB.CON[a.concept].discipline;
  return <article className={`today-book${primary ? ' primary' : ''}`} data-id={a.id} style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}>
    <div className="today-body">
      <p className="eyebrow">{lane} · {x.reason}</p>
      <h3><a href={artHref(a.id)} onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        flushSync(() => onOpen(d));
        const spine = document.querySelector(`.spine[data-id="${a.id}"]`);
        if (!spine) { location.hash = `/a/${a.id}`; return; }
        spine.scrollIntoView({ block: 'center', behavior: 'instant' });
        pullBook(spine, a.id);
      }}>{a.title}</a></h3>
      <p className="en">{a.title_en}</p>
      <div className="chips"><ArticleDisc a={a} /><span className="chip">{a.difficulty}</span><Minutes a={a} /><StatusPill st={prog(a.id).status} /></div>
      {primary ? <Html className="summary small" html={a.summaryHtml} /> : null}
    </div>
  </article>;
}

function ReviewStat() {
  const s = useLearning();
  const cards = s.cards || {};
  const due = dueCards(cards);
  const total = Object.keys(cards).length;
  if (!total) return <a className="stat review-card" href={href('/review/questions')}><span className="stat-k">간격 복습</span><b className="stat-v">0<small>문항</small></b><span className="muted small">아직 채점한 문항이 없습니다. 글이나 문항에서 "맞힘·헷갈림·틀림"을 고르면 {SRS_INTERVALS.join('·')}일 간격으로 다시 나옵니다.</span></a>;
  if (!due.length) { const next = Object.values(cards).map((c) => c.due).sort()[0]; return <a className="stat review-card" href={href('/review')}><span className="stat-k">오늘 복습</span><b className="stat-v">0<small>/ {total}문항</small></b><span className="muted small">오늘 복습할 문항이 없습니다. 다음 복습 {fmtDue(next)}</span></a>; }
  return <a className="stat review-card due" href={href('/review')}><span className="stat-k">오늘 복습</span><b className="stat-v">{due.length}<small>/ {total}문항</small></b><span className="small">오늘 복습할 문항 {due.length}개 · 먼저 떠올려 보고 정답을 펼친 뒤 스스로 채점하세요 →</span></a>;
}

const GEAR = 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z';

/** 서재 보기 방식: 톱니바퀴 버튼 → 작은 메뉴(라디오). 바깥 누르기·Esc로 닫힘 */
function ShelfViewMenu({ value }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('#shelf-gear')?.focus(); } };
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  const cur = SHELF_VIEWS.find(([v]) => v === value)?.[1];
  return <div className="view-menu" ref={ref}>
    <button type="button" id="shelf-gear" className="gear-btn" aria-expanded={open} aria-controls="shelf-view" onClick={() => setOpen((o) => !o)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d={GEAR} /></svg>
      <span className="sr-only">서재 보기 설정, 현재 {cur}</span>
    </button>
    <fieldset id="shelf-view" className="view-pop" hidden={!open}>
      <legend>서재 보기</legend>
      {SHELF_VIEWS.map(([v, t]) => <label key={v}><input type="radio" name="shelf-view" value={v} checked={value === v} onChange={() => { setPrefs({ shelfView: v }); setOpen(false); ref.current?.querySelector('#shelf-gear')?.focus(); }} /><span>{t}</span></label>)}
    </fieldset>
  </div>;
}

/** 책갈피 꽂힌 책: 읽는 중 + 북마크 */
function Bookmarks() {
  const s = useLearning();
  const list = KB.ARTICLES.filter((a) => prog(a.id).bookmarked || prog(a.id).status === 'reading')
    .sort((a, b) => (prog(b.id).last_read_at || '').localeCompare(prog(a.id).last_read_at || ''));
  return <section className="bookmarks" aria-labelledby="bm-h">
    <h2 id="bm-h"><span className="ribbon-icon" aria-hidden="true" />책갈피</h2>
    {list.length ? <ul className="bm-list">{list.slice(0, 6).map((a) => {
      const p = s.progress[a.id];
      return <li key={a.id} data-ribbon={p.bookmarked ? 'bookmark' : 'reading'}>
        <a href={artHref(a.id)}>{a.title}</a>
        <span className="muted small">{p.status === 'reading' ? '읽는 중' : '책갈피'}{p.last_read_at ? ` · ${new Date(p.last_read_at).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })} 읽음` : ''}</span>
      </li>;
    })}</ul> : <p className="muted small">아직 꽂아 둔 책갈피가 없습니다. 글을 열고 "책갈피"를 누르거나 상태를 "읽는 중"으로 두면 여기에서 이어 읽을 수 있습니다.</p>}
    {list.length > 6 ? <p className="small"><a href={href('/library?bm=1')}>책갈피 {list.length}권 모두 보기</a></p> : null}
  </section>;
}

export function Home() {
  const s = useLearning();
  const st = s.settings;
  const now = new Date();
  const { ymd, weekday } = dateInTZ(now, st.timezone);
  const pr = useMemo(() => priorities(), [s.savedAt]);
  const pick = pickToday({ articles: KB.ARTICLES, order: KB.ORDER, progress: s.progress, priorities: pr, foundationCount: st.daily_foundation_count, engineeringCount: st.daily_engineering_count });
  const todayIds = new Set([...pick.foundations, ...pick.engineering].map((x) => x.article.id));
  const done = KB.ARTICLES.filter((a) => prog(a.id).status === 'understood').length;
  const review = weeklyReview({ articles: KB.ARTICLES, progress: s.progress, now });
  const isReviewDay = weekday === st.weekly_review_day;
  const last = (KB.runs || []).find((r) => (r.created || []).length);
  const ui = usePrefs();
  const tree = shelfTree();
  const firstD = KB.CON[(pick.foundations[0] || pick.engineering[0])?.article.concept]?.discipline || KB.DISC_ORDER[0];
  const [sel, setSel] = useState(() => (lastSel && KB.disciplines[lastSel] ? lastSel : firstD));
  const [openCats, setOpenCats] = useState(() => lastCats || new Set([CATEGORY_OF(firstD)]));
  const onSelect = (d) => { lastSel = d; setSel(d); const c = CATEGORY_OF(d); if (!openCats.has(c)) { const n = new Set(openCats).add(c); lastCats = n; setOpenCats(n); } };
  const onToggle = (k) => { const n = new Set(openCats); if (n.has(k)) n.delete(k); else n.add(k); lastCats = n; setOpenCats(n); };
  const selG = tree.flatMap((c) => c.groups).find((g) => g.key === sel) || tree[0].groups[0];
  const totalPub = tree.reduce((n, c) => n + c.pub, 0);
  const picks = [...pick.foundations.map((x) => [x, '기초']), ...pick.engineering.map((x) => [x, '실무'])];
  const plannedF = KB.concepts.filter((c) => !KB.FIRST_ART[c.id] && FOUNDATION_DISC.includes(c.discipline)).sort((a, b) => KB.DEPTH[a.id] - KB.DEPTH[b.id]).slice(0, 3);
  const plannedE = pr.filter((r) => !KB.FIRST_ART[r.concept_id] && !FOUNDATION_DISC.includes(KB.CON[r.concept_id].discipline) && !KB.DOMAIN_DISC.includes(KB.CON[r.concept_id].discipline)).slice(0, 3);
  const auto = KB.automation || {};

  return <div className="home">
    <NewsStrip />
    <section className="home-hero" aria-labelledby="today-h">
      <div className="hero-main">
        <p className="eyebrow mono">{ymd} ({DAYS[weekday]}) · {st.timezone}</p>
        <h1 id="today-h">오늘 꺼낼 책</h1>
        <p className="lede">기초 {st.daily_foundation_count}권과 실무 {st.daily_engineering_count}권을 각자의 순서로 골랐습니다.</p>
        <div className="today-books">
          {picks.map(([x, lane], i) => <TodayBook key={x.article.id} x={x} lane={lane} primary={i === 0} onOpen={onSelect} />)}
          {!picks.length ? <p className="empty">서재의 책을 모두 이해 완료로 표시했습니다. 새 책이 꽂히면 여기에 나타납니다.</p> : null}
        </div>
      </div>
      <aside className="hero-side" aria-label="내 학습 요약">
        <div className="stat"><span className="stat-k">이해 완료</span><b className="stat-v">{done}<small>/ {KB.ARTICLES.length}권</small></b><span className="meter" aria-hidden="true"><i style={{ width: `${(done / Math.max(1, KB.ARTICLES.length)) * 100}%` }} /></span></div>
        <ReviewStat />
        <Bookmarks />
      </aside>
    </section>

    <section className="library-wall" aria-labelledby="wall-h">
      <div className="wall-head">
        <h2 id="wall-h">서재 <small>개념 {KB.concepts.length}개 · 공개 {totalPub}권 · 분야 {KB.DISC_ORDER.length}개</small></h2>
        <ShelfViewMenu value={ui.shelfView} />
      </div>
      <div className="wall-sub">
        <p className="muted small">분류를 누르면 분야가 펼쳐지고, 분야를 누르면 아래에 학습 순서 목차가 나옵니다.</p>
        <ShelfLegend view={ui.shelfView} />
      </div>
      <ShelfOverview tree={tree} view={ui.shelfView} openCats={openCats} onToggle={onToggle} sel={selG.key} onSelect={onSelect} todayIds={todayIds} />
      <ShelfIndex g={selG} todayIds={todayIds} />
    </section>

    <section className="home-grid" aria-label="새 소식">
      {last ? <div className="news new-in"><h2>새로 꽂힌 책 <small className="mono">{String(last.started_at).slice(0, 10)}</small></h2><ul className="plain-list">{last.created.filter((id) => KB.ART[id]).map((id) => <li key={id}><a href={artHref(id)}>{KB.ART[id].title}</a> <span className="muted small">{TRACK_KO[KB.ART[id].track]}</span></li>)}</ul></div> : null}
      {KB.BRIEFS.length ? <div className="news brief-today"><h2>최신 기술 동향 <small><a href={href('/library/trends')}>전체</a></small></h2><h3><a href={artHref(KB.BRIEFS[0].id)}>{KB.BRIEFS[0].title}</a></h3><div className="chips"><BriefBadge a={KB.BRIEFS[0]} /></div><Html className="prose small" html={KB.BRIEFS[0].summaryHtml} /></div> : null}
      {KB.NOTES.length ? <div className="news"><h2>최근 도메인 노트 <small><a href={href('/library/domain')}>전체</a></small></h2><h3><a href={artHref(KB.NOTES[0].id)}>{KB.NOTES[0].title}</a></h3><div className="chips"><ArticleDisc a={KB.NOTES[0]} />{notePlacement(KB.NOTES[0]).chapter ? <span className="chip">{notePlacement(KB.NOTES[0]).chapter}</span> : null}</div><Html className="prose small" html={KB.NOTES[0].summaryHtml} /></div> : null}
      <div className="news queue"><h2>입고 예정 <small>아직 쓰지 않은 책</small></h2>
        <p className="muted small">{auto.status === 'connected' ? `예약 실행(${auto.schedule_text})이 선행 관계와 우선순위로 다음 책을 쓰고, 검증을 통과하면 서재에 꽂습니다.` : '자동 작성이 연결되어 있지 않습니다. 아래는 선행 관계와 우선순위로 계산한 다음 순서입니다.'}</p>
        <div className="queue-cols"><ol>{plannedF.map((c) => <li key={c.id}>{c.title_ko} <span className="mono muted small">{c.planned_article || ''}</span></li>)}</ol><ol>{plannedE.map((r) => <li key={r.concept_id}>{KB.CON[r.concept_id].title_ko} <span className="mono muted small">{r.final}점</span></li>)}</ol></div>
      </div>
    </section>

    <section className={`review weekly ${isReviewDay ? 'is-day' : ''}`} aria-labelledby="weekly-h">
      <h2 id="weekly-h">주간 복습 <small>{isReviewDay ? '오늘이 복습 요일입니다' : `복습 요일: ${DAYS[st.weekly_review_day]}요일`}</small></h2>
      {review.length ? <p className="small">최근 7일 안에 읽었거나 복습 필요로 표시한 책 {review.length}권 · <a href={href('/review/weekly')}>요약 다시 보기</a></p>
        : <p className="muted small">최근 7일 안에 읽었거나 복습 필요로 표시한 책이 없습니다. 책을 열면 읽은 기록이 남습니다.</p>}
    </section>
  </div>;
}
