// 카드뉴스(content/news/*.json → index.json의 news, AUTOMATION.md §3-3)
//  오늘 화면 첫 구획(배너 옆): 이번 주(최근 7일) 작성된 묶음을 캐러셀로 3초마다 넘긴다. 없으면 '새 소식 없음'과 지난 소식 링크.
//  #/news: 지난 소식을 작성일 순으로 모두 본다.
//  표지·이어 읽기·출처 카드는 데이터에서 자동으로 만든다(작성자는 본문 카드 1~4장만 쓴다).
import { useEffect, useRef, useState } from 'react';
import { dateInTZ } from '../core.js';
import { KB, TZ } from './data.js';
import { href } from './router.js';
import { artHref, PageHead } from './components.jsx';
import { useAutoplay, PlayToggle } from './autoplay.jsx';

export const NEWS_FIELD_KO = { ai: 'AI 모델·서비스', security: '보안·규제', domain: '도메인' };
/** 'GPT-6.3' 같은 이름이 하이픈에서 줄바꿈되지 않게(U+2011) */
const nb = (t) => String(t).replace(/(\w)-(\w)/g, '$1\u2011$2');
const md = (ymd) => { const [, m, d] = ymd.split('-'); return `${+m}월 ${+d}일`; };
const minusDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);

/** 이번 주 묶음: 사용자 시간대 기준 오늘 포함 최근 7일 안에 작성된 것 */
export function weekNews(today) {
  const from = minusDays(today, 6);
  return (KB.NEWS || []).filter((n) => n.published_at >= from && n.published_at <= today);
}

function Card({ i, total, className = '', children }) {
  return <article className={`nw-card ${className}`} aria-roledescription="카드" aria-label={`${i} / ${total}`}>
    <span className="nw-pg mono" aria-hidden="true">{i}/{total}</span>
    {children}
  </article>;
}

/** 한 묶음의 카드 줄(가로 스크롤 + 카드 안 이전/다음 화살표 + 좌우 키). loop면 캐러셀(끝에서 처음으로, 3초 자동 넘김) */
export function NewsCards({ n, headId, loop = false }) {
  const strip = useRef(null);
  const [cur, setCur] = useState(0);
  const aim = useRef(null);
  const rel = (n.related_articles || []).filter((id) => KB.ART[id]);
  const brief = n.brief && KB.ART[n.brief];
  const total = 1 + n.cards.length + (rel.length || brief ? 1 : 0) + 1;
  let k = 1;
  const go = (i) => {
    const el = strip.current; if (!el) return;
    const kids = el.children;
    const t = loop ? (i + kids.length) % kids.length : Math.max(0, Math.min(kids.length - 1, i));
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const smooth = !reduce && Math.abs(t - cur) === 1;
    aim.current = smooth ? t : null; // 부드럽게 넘기는 동안에는 중간 위치로 쪽수가 되돌아가지 않게
    el.scrollTo({ left: kids[t].offsetLeft - el.offsetLeft, behavior: smooth ? 'smooth' : 'auto' });
    setCur(t);
  };
  const ap = useAutoplay(() => go(cur + 1), { enabled: loop });
  const prev = <button type="button" className="nw-prev" onClick={() => go(cur - 1)} disabled={!loop && cur === 0}><span aria-hidden="true">‹</span><span className="sr-only">이전 카드</span></button>;
  const next = <button type="button" className="nw-next" onClick={() => go(cur + 1)} disabled={!loop && cur >= total - 1}><span aria-hidden="true">›</span><span className="sr-only">다음 카드</span></button>;
  useEffect(() => { strip.current?.scrollTo({ left: 0 }); setCur(0); }, [n.id]);
  const onScroll = () => {
    const el = strip.current; if (!el) return;
    let best = 0, d = Infinity;
    [...el.children].forEach((c, i) => { const dd = Math.abs(c.offsetLeft - el.offsetLeft - el.scrollLeft); if (dd < d) { d = dd; best = i; } });
    if (aim.current !== null) { if (best !== aim.current || d > 2) return; aim.current = null; }
    setCur(best);
  };
  return <div className={`nw-bundle${loop ? ' nw-carousel' : ''}`} data-news={n.id} {...(loop ? { 'aria-roledescription': '캐러셀' } : {})} {...ap.holdProps}>
    <div className="nw-ctrl">
      {loop ? <PlayToggle ap={ap} className="nw-play" /> : prev}
      <span className="nw-count mono" aria-live={ap.playing ? 'off' : 'polite'}>{cur + 1} / {total}</span>
      {loop ? null : next}
    </div>
    {loop ? <div className="nw-arrows">{prev}{next}</div> : null}
    <div className="nw-strip" ref={strip} tabIndex={0} aria-labelledby={headId} onScroll={onScroll} onPointerDown={() => { aim.current = null; }} onWheel={() => { aim.current = null; }} onTouchStart={() => { aim.current = null; }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(cur + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur - 1); } }}>
      <Card i={k++} total={total} className="nw-cover">
        <div className="nw-tags"><span>{NEWS_FIELD_KO[n.field]}</span><span>{md(n.date)}</span></div>
        <h3>{nb(n.title)}</h3>
        <p>{n.lede}</p>
        <p className="nw-foot">넘겨서 보기 →</p>
      </Card>
      {n.cards.map((c, j) => <Card key={j} i={k++} total={total} className={c.caution ? 'nw-caution' : ''}>
        <p className="nw-label">{c.label}</p>
        {c.title ? <h4>{nb(c.title)}</h4> : null}
        {(c.stats || []).length ? <div className="nw-stats">{c.stats.map((st, x) => <div key={x}><b>{st.value}{st.unit ? <small>{st.unit}</small> : null}</b><span>{st.label}</span></div>)}</div> : null}
        {c.range ? <div className="nw-range" aria-label={`${c.range.label}: ${c.range.from}${c.range.unit || ''}에서 ${c.range.to}${c.range.unit || ''}`}>
          <b>{c.range.to - c.range.from > 0 ? '+' : ''}{+(c.range.to - c.range.from).toFixed(2)}<small>{c.range.unit === '%' ? '%p' : c.range.unit || ''}</small></b>
          <div className="nw-track" aria-hidden="true"><i style={{ left: `${(Math.min(c.range.from, c.range.to) / (c.range.max || 100)) * 100}%`, width: `${(Math.abs(c.range.to - c.range.from) / (c.range.max || 100)) * 100}%` }} /></div>
          <span className="small">{c.range.label}: {c.range.from}{c.range.unit || ''} → {c.range.to}{c.range.unit || ''} · {c.range.by}</span>
        </div> : null}
        {(c.points || []).length ? <ul>{c.points.map((p, x) => <li key={x}>{p}</li>)}</ul> : null}
        {c.foot ? <p className="nw-foot">{c.foot}</p> : null}
      </Card>)}
      {rel.length || brief ? <Card i={k++} total={total}>
        <p className="nw-label">서재에서 이어 읽기</p>
        <h4>이 소식을 이해하려면</h4>
        <ul className="nw-links">
          {brief ? <li><a href={artHref(brief.id)}>{brief.title}</a><span className="mono">토요일 브리프</span></li> : null}
          {rel.map((id) => <li key={id}><a href={artHref(id)}>{KB.ART[id].title}</a><span className="mono">{id}</span></li>)}
        </ul>
        <p className="nw-foot">이미 공개된 글만 연결</p>
      </Card> : null}
      <Card i={k++} total={total} className="nw-src">
        <p className="nw-label">출처</p>
        <ul>{n.sources.map((x, j) => <li key={j}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.publisher}</a>{x.official ? <span className="nw-off">공식</span> : null}<span className="small muted">{x.title}</span></li>)}</ul>
        <p className="nw-foot">수치는 발표·보도 그대로 · 확인 {n.checked_at}</p>
      </Card>
    </div>
  </div>;
}

/** 오늘 화면 맨 위 */
export function NewsStrip({ compact = false }) {
  const today = dateInTZ(new Date(), TZ).ymd;
  const list = weekNews(today);
  const [sel, setSel] = useState(0);
  const n = list[Math.min(sel, list.length - 1)];
  return <section className={`nw${compact ? ' nw-compact' : ''}`} aria-labelledby="nw-h">
    <div className="nw-head">
      <h2 id="nw-h">이번 주 소식</h2>
      {n && !compact ? <span className="muted small">{md(n.published_at)} · {NEWS_FIELD_KO[n.field]}</span> : null}
      <a className="small nw-all" href={href('/news')}>지난 소식</a>
    </div>
    {list.length > 1 ? <div className="nw-tabs" role="tablist" aria-label="이번 주 소식 묶음">
      {list.map((x, i) => <button key={x.id} type="button" role="tab" aria-selected={x === n} onClick={() => setSel(i)}>{x.title}</button>)}
    </div> : null}
    {n ? <NewsCards n={n} headId="nw-h" loop={compact} />
      : <p className="nw-empty"><b>이번 주 새 소식이 없습니다.</b> 출처를 두 곳 이상에서 확인한 소식만 카드로 만듭니다. {(KB.NEWS || []).length ? <a href={href('/news')}>지난 소식 보기</a> : null}</p>}
  </section>;
}

/** #/news: 지난 소식 */
export function NewsPage() {
  const all = KB.NEWS || [];
  return <div className="news-page">
    <PageHead eyebrow="소식" title="카드뉴스" lede="AI 모델·서비스, 보안·규제, 도메인 분야의 소식을 주 2~3회 카드로 정리합니다. 공식 발표와 서로 다른 매체 두 곳 이상에서 확인한 내용만 싣습니다." />
    {all.length ? all.map((n) => <section key={n.id} className="nw nw-past" aria-labelledby={`h-${n.id}`}>
      <div className="nw-head"><h2 id={`h-${n.id}`}>{nb(n.title)}</h2><span className="muted small">{md(n.published_at)} · {NEWS_FIELD_KO[n.field]}</span></div>
      <NewsCards n={n} headId={`h-${n.id}`} />
    </section>) : <p className="muted">아직 만든 카드뉴스가 없습니다.</p>}
  </div>;
}
