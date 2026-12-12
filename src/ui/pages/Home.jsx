import { useMemo } from 'react';
import { pickToday, weeklyReview, dateInTZ, dueCards, SRS_INTERVALS } from '../../core.js';
import { DISCIPLINE_COLOR } from '../../viz.js';
import { KB, DAYS, FOUNDATION_DISC, TRACK_KO, notePlacement } from '../data.js';
import { useLearning, prog, priorities } from '../store-hook.js';
import { href } from '../router.js';
import { Shelf, ShelfLegend, pullBook } from '../Bookshelf.jsx';
import { StatusPill, Minutes, ArticleDisc, BriefBadge, Html, artHref } from '../components.jsx';

const fmtDue = (iso) => { const d = Math.round((Date.parse(iso) - Date.now()) / 86400000); return d <= 0 ? '오늘' : `${d}일 뒤`; };
const byShelfOrder = (list) => {
  const di = Object.fromEntries(KB.DISC_ORDER.map((d, i) => [d, i]));
  const oi = new Map(KB.ORDER.map((a, i) => [a.id, i]));
  return [...list].sort((a, b) => di[KB.CON[a.concept].discipline] - di[KB.CON[b.concept].discipline] || (oi.get(a.id) ?? 999) - (oi.get(b.id) ?? 999) || a.id.localeCompare(b.id));
};

/** 오늘 꺼낼 책: 표지 모양 카드. 누르면 서재의 같은 책을 꺼내는 동작으로 연다 */
function TodayBook({ x, lane }) {
  const a = x.article;
  const d = KB.CON[a.concept].discipline;
  return <article className="today-book" style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}>
    <div className="cover" aria-hidden="true"><span className="cover-lane">{lane}</span><span className="cover-title">{a.title}</span><span className="cover-id mono">{a.id}</span></div>
    <div className="today-body">
      <p className="eyebrow">{lane} · {x.reason}</p>
      <h3><a href={artHref(a.id)} onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        const spine = document.querySelector(`.spine[data-id="${a.id}"]`);
        if (!spine) return;
        e.preventDefault();
        spine.scrollIntoView({ block: 'center', behavior: 'instant' });
        pullBook(spine, a.id);
      }}>{a.title}</a></h3>
      <p className="en">{a.title_en}</p>
      <div className="chips"><ArticleDisc a={a} /><span className="chip">{a.difficulty}</span><Minutes a={a} /><StatusPill st={prog(a.id).status} /></div>
      <Html className="summary small" html={a.summaryHtml} />
    </div>
  </article>;
}

function ReviewCard() {
  const s = useLearning();
  const cards = s.cards || {};
  const due = dueCards(cards);
  const total = Object.keys(cards).length;
  if (!total) return <a className="review-card" href={href('/review/questions')}><span className="eyebrow">간격 복습</span><b>아직 채점한 문항이 없습니다</b><span className="muted small">글이나 문항 화면에서 "맞힘·헷갈림·틀림"을 고르면 {SRS_INTERVALS.join('·')}일 간격으로 다시 나옵니다.</span></a>;
  if (!due.length) { const next = Object.values(cards).map((c) => c.due).sort()[0]; return <a className="review-card" href={href('/review')}><span className="eyebrow">간격 복습</span><b>오늘 복습할 문항 없음</b><span className="muted small">채점한 문항 {total}개 · 다음 복습 {fmtDue(next)}</span></a>; }
  return <a className="review-card due" href={href('/review')}><span className="eyebrow">간격 복습</span><b>오늘 복습할 문항 {due.length}개</b><span className="muted small">먼저 떠올려 보고 정답을 펼친 뒤 스스로 채점하세요 →</span></a>;
}

/** 책갈피 꽂힌 책: 읽는 중 + 북마크 */
function Bookmarks() {
  const s = useLearning();
  const list = KB.ARTICLES.filter((a) => prog(a.id).bookmarked || prog(a.id).status === 'reading')
    .sort((a, b) => (prog(b.id).last_read_at || '').localeCompare(prog(a.id).last_read_at || ''));
  return <section className="bookmarks panel" aria-labelledby="bm-h">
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
  const shelves = [
    ['foundations', '기초 학문', byShelfOrder(KB.ARTICLES.filter((a) => a.track === 'foundations')), '선행 관계 순서', href('/library/foundations')],
    ['engineering', '실무 기술', byShelfOrder(KB.ARTICLES.filter((a) => a.track === 'engineering')), '분야별', href('/library/engineering')],
    ['domain', '도메인 노트 · 기술 동향', byShelfOrder(KB.ARTICLES.filter((a) => a.track === 'domain' || a.track === 'trends')), '산업·회계·경제 등 공학 밖 지식과 최신 동향', href('/library/domain')],
  ];
  const plannedF = KB.concepts.filter((c) => !KB.FIRST_ART[c.id] && FOUNDATION_DISC.includes(c.discipline)).sort((a, b) => KB.DEPTH[a.id] - KB.DEPTH[b.id]).slice(0, 3);
  const plannedE = pr.filter((r) => !KB.FIRST_ART[r.concept_id] && !FOUNDATION_DISC.includes(KB.CON[r.concept_id].discipline) && !KB.DOMAIN_DISC.includes(KB.CON[r.concept_id].discipline)).slice(0, 3);
  const auto = KB.automation || {};

  return <div className="home">
    <section className="home-hero" aria-labelledby="today-h">
      <div className="hero-main">
        <p className="eyebrow mono">{ymd} ({DAYS[weekday]}) · {st.timezone}</p>
        <h1 id="today-h">오늘 꺼낼 책</h1>
        <p className="lede">기초 {st.daily_foundation_count}권과 실무 {st.daily_engineering_count}권을 각자의 순서로 골랐습니다. 서재 {KB.ARTICLES.length}권 중 {done}권을 이해했습니다.</p>
        <div className="today-books">
          {pick.foundations.map((x) => <TodayBook key={x.article.id} x={x} lane="기초" />)}
          {pick.engineering.map((x) => <TodayBook key={x.article.id} x={x} lane="실무" />)}
          {!pick.foundations.length && !pick.engineering.length ? <p className="empty">서재의 책을 모두 이해 완료로 표시했습니다. 새 책이 꽂히면 여기에 나타납니다.</p> : null}
        </div>
      </div>
      <aside className="hero-side">
        <ReviewCard />
        <Bookmarks />
      </aside>
    </section>

    <section className="library-wall" aria-label="서재">
      <div className="wall-head">
        <h2 className="sr-only">서재</h2>
        <ShelfLegend />
      </div>
      {shelves.map(([id, title, books, note, more]) => <Shelf key={id} id={id} title={title} note={note} books={books} todayIds={todayIds} more={more} />)}
    </section>

    <section className="home-grid" aria-label="새 소식">
      {last ? <div className="panel new-in"><h2>새로 꽂힌 책 <small className="mono">{String(last.started_at).slice(0, 10)}</small></h2><ul className="plain-list">{last.created.filter((id) => KB.ART[id]).map((id) => <li key={id}><a href={artHref(id)}>{KB.ART[id].title}</a> <span className="muted small">{TRACK_KO[KB.ART[id].track]}</span></li>)}</ul></div> : null}
      {KB.BRIEFS.length ? <div className="panel brief-today"><h2>최신 기술 동향 <small><a href={href('/library/trends')}>전체</a></small></h2><h3><a href={artHref(KB.BRIEFS[0].id)}>{KB.BRIEFS[0].title}</a></h3><div className="chips"><BriefBadge a={KB.BRIEFS[0]} /></div><Html className="prose small" html={KB.BRIEFS[0].summaryHtml} /></div> : null}
      {KB.NOTES.length ? <div className="panel"><h2>최근 도메인 노트 <small><a href={href('/library/domain')}>전체</a></small></h2><h3><a href={artHref(KB.NOTES[0].id)}>{KB.NOTES[0].title}</a></h3><div className="chips"><ArticleDisc a={KB.NOTES[0]} />{notePlacement(KB.NOTES[0]).chapter ? <span className="chip">{notePlacement(KB.NOTES[0]).chapter}</span> : null}</div><Html className="prose small" html={KB.NOTES[0].summaryHtml} /></div> : null}
      <div className="panel queue"><h2>입고 예정 <small>아직 쓰지 않은 책</small></h2>
        <p className="muted small">{auto.status === 'connected' ? `예약 실행(${auto.schedule_text})이 선행 관계와 우선순위로 다음 책을 쓰고, 검증을 통과하면 서재에 꽂습니다.` : '자동 작성이 연결되어 있지 않습니다. 아래는 선행 관계와 우선순위로 계산한 다음 순서입니다.'}</p>
        <div className="queue-cols"><ol>{plannedF.map((c) => <li key={c.id}>{c.title_ko} <span className="mono muted small">{c.planned_article || ''}</span></li>)}</ol><ol>{plannedE.map((r) => <li key={r.concept_id}>{KB.CON[r.concept_id].title_ko} <span className="mono muted small">{r.final}점</span></li>)}</ol></div>
      </div>
    </section>

    <section className={`review weekly panel ${isReviewDay ? 'is-day' : ''}`} aria-labelledby="weekly-h">
      <h2 id="weekly-h">주간 복습 <small>{isReviewDay ? '오늘이 복습 요일입니다' : `복습 요일: ${DAYS[st.weekly_review_day]}요일`}</small></h2>
      {review.length ? <p className="small">최근 7일 안에 읽었거나 복습 필요로 표시한 책 {review.length}권 · <a href={href('/review/weekly')}>요약 다시 보기</a></p>
        : <p className="muted small">최근 7일 안에 읽었거나 복습 필요로 표시한 책이 없습니다. 책을 열면 읽은 기록이 남습니다.</p>}
    </section>
  </div>;
}
