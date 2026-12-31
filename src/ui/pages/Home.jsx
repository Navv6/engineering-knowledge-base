import { useState } from 'react';
import { dateInTZ, dueCards, pickToday } from '../../core.js';
import { KB, TZ, DAYS } from '../data.js';
import { useLearning, prog } from '../store-hook.js';
import { href } from '../router.js';
import { artHref } from '../components.jsx';
import { NewsStrip } from '../News.jsx';
import { AskForm, AskRow, answered } from './Ask.jsx';
import { headline, softWrap } from '../headline.js';
import { useAutoplay, PlayToggle } from '../autoplay.jsx';

// 오늘(홈): 오늘 무엇을 읽을지(오늘의 읽기) · 무슨 일이 있었는지(이번 주 소식) · 무엇을 할 수 있는지(질문하기)
/** 오늘의 읽기로 고른 글 */
function useToday() {
  const s = useLearning();
  const st = s.settings;
  return pickToday({ articles: KB.ARTICLES, order: KB.ORDER, progress: s.progress, conceptRank: KB.CONCEPT_ORDER, foundationCount: st.daily_foundation_count, engineeringCount: st.daily_engineering_count });
}

/** 오늘의 책 배너 한 장: 제목·학습 목표·읽기 버튼, 오른쪽에 이 글의 그림(없거나 못 불러오면 목차 노선) */
function HeroBook({ x, lane, dateText, active }) {
  const a = x.article;
  const d = KB.CON[a.concept].discipline;
  const reading = prog(a.id).status === 'reading';
  const [broken, setBroken] = useState(false);
  const art = a.art && !broken;
  const h = headline(a.title);
  const toc = art ? [] : (a.toc || []).slice(0, 9);
  return <article className="today-book hero-book" data-id={a.id} aria-roledescription="슬라이드" aria-hidden={!active} inert={!active}>
    <div className="hero-copy">
      <p className="hero-eyebrow"><span>{dateText}</span><span aria-hidden="true">|</span><span>{lane} · {KB.disciplines[d].ko} · {a.difficulty}</span></p>
      <h2 className="hero-title" style={{ '--em': h.em.toFixed(2) }}><a href={artHref(a.id)}>{h.lines.map((t, i) => <span key={t} className="hero-line">{i ? ' ' : ''}{t}</span>)}{h.sub ? <><span className="sr-only">{h.sep}</span><span className="hero-sub">{softWrap(h.sub)}</span></> : null}</a></h2>
      <p className="hero-en">{a.title_en}</p>
      <p className="hero-obj">{softWrap(a.objectives?.[0] || x.reason)}</p>
      <div className="hero-actions">
        <a className="hero-cta" href={artHref(a.id)}>{reading ? '이어 읽기' : '읽기 시작'}<span aria-hidden="true">→</span></a>
        <span className="hero-meta">{a.reading_minutes}분 · {x.reason}</span>
      </div>
    </div>
    {art ? <img className="hero-art" src={`art/${a.id}.webp`} alt="" decoding="async" onError={() => setBroken(true)} /> : null}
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

/** 내 학습: 최근 7일 읽은 날, 이해한 글, 복습, 이어 읽기. 기록이 없으면 0을 늘어놓지 않고 첫 걸음만 안내한다 */
function MyWeek({ ymd, done, dueN, reading, active, log }) {
  const read = new Set(log.map((x) => dateInTZ(new Date(x.at), TZ).ymd));
  const days = [6, 5, 4, 3, 2, 1, 0].map((k) => { const d = dateInTZ(new Date(Date.parse(`${ymd}T12:00:00+09:00`) - k * 86400000), TZ); return { ...d, on: read.has(d.ymd) }; });
  const n = days.filter((d) => d.on).length;
  if (!active && !n) return <p className="home-progress first small"><b>첫 글을 읽어 보세요.</b> 글 끝에서 ‘이해했어요’를 누르면 여기에 학습 기록이 쌓입니다.</p>;
  return <section className="home-progress" aria-label="내 학습">
    <div className="hp-week"><span className="hp-k">최근 7일</span><ol aria-label={`최근 7일 중 ${n}일 읽음`}>{days.map((d) => <li key={d.ymd} className={d.on ? 'on' : ''}><i aria-hidden="true" /><span>{DAYS[d.weekday]}</span></li>)}</ol></div>
    <div><span className="hp-k">이해한 글</span><b>{done}</b><small> / {KB.ARTICLES.length}편</small></div>
    <div><span className="hp-k">복습</span>{dueN ? <a className="due" href={href('/review')}>오늘 복습 <b>{dueN}</b>문항</a> : <span className="muted">오늘은 없음</span>}</div>
    {reading ? <a className="resume" href={artHref(reading.id)}><span className="hp-k">이어 읽기</span>{reading.title} →</a> : null}
  </section>;
}

export function Home() {
  const s = useLearning();
  const { ymd, weekday } = dateInTZ(new Date(), TZ);
  const pick = useToday();
  const done = KB.ARTICLES.filter((a) => prog(a.id).status === 'understood').length;
  const dueN = dueCards(s.cards || {}).length;
  const reading = KB.ARTICLES.filter((a) => prog(a.id).status === 'reading').sort((x, y) => (prog(y.id).last_read_at || '').localeCompare(prog(x.id).last_read_at || ''))[0];
  const active = done > 0 || dueN > 0 || !!reading; // 기록이 있을 때만 내 진도 한 줄
  const picks = [...pick.foundations.map((x) => [x, '기초']), ...pick.engineering.map((x) => [x, '실무'])];

  return <div className="home">
    <section className="home-top" aria-labelledby="today-h">
      <div className="hero-col">
        <h1 id="today-h" className="sr-only">오늘의 읽기</h1>
        {picks.length ? <HeroCarousel picks={picks} dateText={`${ymd.slice(5).replace('-', '.')} (${DAYS[weekday]}) 오늘의 읽기`} />
          : <div className="hero-book hero-empty"><div className="hero-copy"><p className="hero-eyebrow"><span>오늘의 읽기</span></p><h2 className={`hero-title${a.title.length > 16 ? ' long' : ''}`}>서재의 책을 모두 이해했습니다</h2><p className="hero-obj">새 책이 꽂히면 여기에 나타납니다.</p></div></div>}
      </div>
      <NewsStrip />
    </section>
    <MyWeek ymd={ymd} done={done} dueN={dueN} reading={reading} active={active} log={s.readLog || []} />
    <section className="ask-home" aria-labelledby="ask-h">
      <div className="ask-lead">
        <h2 id="ask-h">일상에서 궁금했던 것, 물어보세요</h2>
        <p className="muted">매일 아침 짧은 답과 자세한 설명을 달고, 더 깊이 읽을 설명집으로 이어 드립니다.</p>
      </div>
      <AskForm compact />
      {answered().length ? <div className="ask-recent">
        <div className="row-group-h"><h3>최근 답변</h3><a className="small" href={href('/ask')}>질문 전체 보기</a></div>
        <ol className="rows">{answered().slice(0, 3).map((x) => <AskRow key={x.id} x={x} />)}</ol>
      </div> : null}
    </section>
  </div>;
}
