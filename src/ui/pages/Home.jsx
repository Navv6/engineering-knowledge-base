import { useState } from 'react';
import { pickToday, weeklyReview, dateInTZ, dueCards, SRS_INTERVALS } from '../../core.js';
import { KB, TZ, DAYS, FOUNDATION_DISC, TRACK_KO, notePlacement } from '../data.js';
import { useLearning, prog } from '../store-hook.js';
import { href, useRoute } from '../router.js';
import { ShelfOverview, ShelfIndex, ShelfLegend, shelfTree, CATEGORY_OF } from '../Bookshelf.jsx';
import { ArticleDisc, BriefBadge, Html, artHref } from '../components.jsx';
import { NewsStrip } from '../News.jsx';
import { AskForm, AskRow, answered } from './Ask.jsx';
import { useAutoplay, PlayToggle } from '../autoplay.jsx';

let lastSel = null; let lastCats = null; // 홈을 다시 열어도 고른 분야·펼친 분류 유지

const fmtDue = (iso) => { const d = Math.round((Date.parse(iso) - Date.now()) / 86400000); return d <= 0 ? '오늘' : `${d}일 뒤`; };

/** 오늘의 책 배너 한 장: 제목·학습 목표·읽기 버튼, 오른쪽에 이 책의 목차 노선 */
function HeroBook({ x, lane, dateText, active }) {
  const a = x.article;
  const d = KB.CON[a.concept].discipline;
  const reading = prog(a.id).status === 'reading';
  const toc = (a.toc || []).slice(0, 9);
  return <article className="today-book hero-book" data-id={a.id} aria-roledescription="슬라이드" aria-hidden={!active} inert={!active}>
    <div className="hero-copy">
      <p className="hero-eyebrow"><span>{dateText}</span><span aria-hidden="true">|</span><span>{lane} · {KB.disciplines[d].ko} · {a.difficulty}</span></p>
      <h2 className="hero-title"><a href={artHref(a.id)}>{a.title}</a></h2>
      <p className="hero-en">{a.title_en}</p>
      <p className="hero-obj">{a.objectives?.[0] || x.reason}</p>
      <div className="hero-actions">
        <a className="hero-cta" href={artHref(a.id)}>{reading ? '이어 읽기' : '읽기 시작'}<span aria-hidden="true">→</span></a>
        <span className="hero-meta">{a.reading_minutes}분 · {x.reason}</span>
      </div>
    </div>
    {toc.length ? <ol className="hero-toc" aria-hidden="true">{toc.map((s) => <li key={s.id}><b>{String(s.num).padStart(2, '0')}</b>{s.text.replace(/\s*\(.*?\)\s*$/, '')}</li>)}</ol> : null}
  </article>;
}

/** 오늘의 읽기: 오늘 고른 책들을 한 장씩 넘기는 배너(3초 자동 넘김, 화살표·점·정지) */
function HeroCarousel({ picks, dateText }) {
  const [cur, setCur] = useState(0);
  const n = picks.length;
  const go = (i) => setCur(((i % n) + n) % n);
  const ap = useAutoplay(() => go(cur + 1), { enabled: n > 1 });
  return <div className="hero-car" aria-roledescription="캐러셀" aria-label="오늘의 읽기" {...ap.holdProps}>
    <div className="hero-track" style={{ transform: `translateX(-${cur * 100}%)` }}>
      {picks.map(([x, lane], i) => <HeroBook key={x.article.id} x={x} lane={lane} dateText={dateText} active={i === cur} />)}
    </div>
    {n > 1 ? <div className="hero-nav">
      <PlayToggle ap={ap} className="hero-btn" />
      <button type="button" className="hero-btn hero-prev" onClick={() => go(cur - 1)}><span aria-hidden="true">‹</span><span className="sr-only">이전 책</span></button>
      <span className="hero-dots">{picks.map(([x], i) => <button key={x.article.id} type="button" aria-current={i === cur} onClick={() => go(i)}><span className="sr-only">{i + 1}번째 책: {x.article.title}</span></button>)}</span>
      <span className="hero-count mono" aria-live={ap.playing ? 'off' : 'polite'}>{String(cur + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}</span>
      <button type="button" className="hero-btn hero-next" onClick={() => go(cur + 1)}><span aria-hidden="true">›</span><span className="sr-only">다음 책</span></button>
    </div> : null}
  </div>;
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
    {list.length > 6 ? <p className="small"><a href={href('/library?bm=1')}>책갈피 {list.length}편 모두 보기</a></p> : null}
  </section>;
}

export function Home() {
  const s = useLearning();
  const st = s.settings;
  const now = new Date();
  const { ymd, weekday } = dateInTZ(now, TZ);
  const pick = pickToday({ articles: KB.ARTICLES, order: KB.ORDER, progress: s.progress, conceptRank: KB.CONCEPT_ORDER, foundationCount: st.daily_foundation_count, engineeringCount: st.daily_engineering_count });
  const todayIds = new Set([...pick.foundations, ...pick.engineering].map((x) => x.article.id));
  const mock = useRoute().query.get('mock') === 'ask'; // 시안: #/?mock=ask 에서만 질문 중심 홈
  const done = KB.ARTICLES.filter((a) => prog(a.id).status === 'understood').length;
  const dueN = dueCards(s.cards || {}).length;
  const reading = KB.ARTICLES.filter((a) => prog(a.id).status === 'reading').sort((x, y) => (prog(y.id).last_read_at || '').localeCompare(prog(x.id).last_read_at || ''))[0];
  const active = done > 0 || dueN > 0 || !!reading; // 기록이 있을 때만 내 진도 한 줄
  const review = weeklyReview({ articles: KB.ARTICLES, progress: s.progress, now });
  const isReviewDay = weekday === st.weekly_review_day;
  const last = (KB.runs || []).find((r) => (r.created || []).length);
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
  const plannedE = KB.CONCEPT_ORDER.filter((r) => !KB.FIRST_ART[r.concept_id] && !FOUNDATION_DISC.includes(KB.CON[r.concept_id].discipline) && !KB.DOMAIN_DISC.includes(KB.CON[r.concept_id].discipline)).slice(0, 3);
  const auto = KB.automation || {};
  // 새로 꽂힌 책: 옆 칸(최신 기술 동향·도메인 노트)에 이미 나온 글은 빼서 같은 글이 두 번 보이지 않게
  const shownElsewhere = new Set([KB.BRIEFS[0]?.id, KB.NOTES[0]?.id]);
  const fresh = last ? last.created.filter((id) => KB.ART[id] && !shownElsewhere.has(id)) : [];

  return <div className="home">
    <section className="home-top" aria-labelledby="today-h">
      <div className="hero-col">
        <h1 id="today-h" className="sr-only">오늘의 읽기</h1>
        {picks.length ? <HeroCarousel picks={picks} dateText={`${ymd.slice(5).replace('-', '.')} (${DAYS[weekday]}) 오늘의 읽기`} />
          : <div className="hero-book hero-empty"><div className="hero-copy"><p className="hero-eyebrow"><span>오늘의 읽기</span></p><h2 className="hero-title">서재의 책을 모두 이해했습니다</h2><p className="hero-obj">새 책이 꽂히면 여기에 나타납니다.</p></div></div>}
      </div>
      <NewsStrip />
    </section>
    {mock ? <>
    <section className="ask-home" aria-labelledby="ask-h">
      <div className="ask-lead">
        <h2 id="ask-h">일상에서 궁금했던 것, 물어보세요</h2>
        <p className="muted">매일 아침 짧은 답과 자세한 설명을 달고, 더 깊이 읽을 설명집으로 이어 드립니다.</p>
      </div>
      <AskForm compact />
      <div className="ask-recent">
        <div className="row-group-h"><h3>최근 답변</h3><a className="small" href={href('/ask')}>질문 전체 보기</a></div>
        <ol className="rows">{answered().slice(0, 3).map((x) => <AskRow key={x.id} x={x} />)}</ol>
        <p className="ask-mock small">시안: 질문과 답은 화면 구성을 보여 주기 위한 예시입니다.</p>
      </div>
    </section>
    {active ? <p className="home-progress small"><span>이해 완료 <b>{done}</b>편</span><span>오늘 복습 <b>{dueN}</b>문항</span>{reading ? <a href={artHref(reading.id)}>이어 읽기 · {reading.title} →</a> : null}</p> : null}
    </> : <>
    <section className="home-stats" aria-label="내 학습 요약">
      <div className="stat"><span className="stat-k">이해 완료</span><b className="stat-v">{done}<small>/ {KB.ARTICLES.length}편</small></b><span className="meter" aria-hidden="true"><i style={{ width: `${(done / Math.max(1, KB.ARTICLES.length)) * 100}%` }} /></span></div>
      <ReviewStat />
      <Bookmarks />
    </section>

    <section className="library-wall" aria-labelledby="wall-h">
      <div className="wall-head">
        <h2 id="wall-h">서재 <small>개념 {KB.concepts.length}개 · 글이 있는 개념 {totalPub}개 · 분야 {KB.DISC_ORDER.length}개</small></h2>
      </div>
      <div className="wall-sub">
        <p className="muted small">분류를 누르면 분야가 펼쳐지고, 분야를 누르면 아래에 학습 순서 목차가 나옵니다.</p>
        <ShelfLegend />
      </div>
      <ShelfOverview tree={tree} openCats={openCats} onToggle={onToggle} sel={selG.key} onSelect={onSelect} todayIds={todayIds} />
      <ShelfIndex g={selG} todayIds={todayIds} />
    </section>

    <section className="home-grid" aria-label="새 소식">
      {fresh.length ? <div className="news new-in"><h2>새로 꽂힌 책 <small className="mono">{String(last.started_at).slice(0, 10)}</small></h2><ul className="plain-list">{fresh.map((id) => <li key={id}><a href={artHref(id)}>{KB.ART[id].title}</a> <span className="muted small">{TRACK_KO[KB.ART[id].track]}</span></li>)}</ul></div> : null}
      {KB.BRIEFS.length ? <div className="news brief-today"><h2>최신 기술 동향 <small><a href={href('/library/trends')}>전체</a></small></h2><h3><a href={artHref(KB.BRIEFS[0].id)}>{KB.BRIEFS[0].title}</a></h3><div className="chips"><BriefBadge a={KB.BRIEFS[0]} /></div><Html className="prose small" html={KB.BRIEFS[0].summaryHtml} /></div> : null}
      {KB.NOTES.length ? <div className="news"><h2>최근 도메인 노트 <small><a href={href('/library/domain')}>전체</a></small></h2><h3><a href={artHref(KB.NOTES[0].id)}>{KB.NOTES[0].title}</a></h3><div className="chips"><ArticleDisc a={KB.NOTES[0]} />{notePlacement(KB.NOTES[0]).chapter ? <span className="chip">{notePlacement(KB.NOTES[0]).chapter}</span> : null}</div><Html className="prose small" html={KB.NOTES[0].summaryHtml} /></div> : null}
      <div className="news queue"><h2>입고 예정 <small>아직 쓰지 않은 책</small></h2>
        <p className="muted small">{auto.status === 'connected' ? `예약 실행(${auto.schedule_text})이 선행 관계 순서로 다음 책을 쓰고, 검증을 통과하면 서재에 꽂습니다.` : '자동 작성이 연결되어 있지 않습니다. 아래는 선행 관계 순서로 계산한 다음 순서입니다.'}</p>
        <ol className="queue-list">{[...plannedF.map((c) => [c.id, '기초']), ...plannedE.map((r) => [r.concept_id, '실무'])].map(([id, k]) => <li key={id}>{KB.CON[id].title_ko} <span className="muted small">{k}</span></li>)}</ol>
      </div>
    </section>

    <section className={`review weekly ${isReviewDay ? 'is-day' : ''}`} aria-labelledby="weekly-h">
      <h2 id="weekly-h">주간 복습 <small>{isReviewDay ? '오늘이 복습 요일입니다' : `복습 요일: ${DAYS[st.weekly_review_day]}요일`}</small></h2>
      {review.length ? <p className="small">최근 7일 안에 읽었거나 복습 필요로 표시한 책 {review.length}편 · <a href={href('/review/weekly')}>요약 다시 보기</a></p>
        : <p className="muted small">최근 7일 안에 읽었거나 복습 필요로 표시한 책이 없습니다. 책을 열면 읽은 기록이 남습니다.</p>}
    </section>
    </>}
  </div>;
}
