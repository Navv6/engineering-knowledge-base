// 카드뉴스(content/news/*.json → index.json의 news, AUTOMATION.md §3-3)
//  오늘 화면 첫 구획(배너 옆): 이번 주(최근 7일) 소식의 표지 한 장. 누르면 매거진형 상세(#/news/ID)로 간다.
//    이번 주 소식이 둘 이상이면 표지를 3초마다 넘긴다. 없으면 '새 소식 없음'과 지난 소식 링크.
//  #/news: 지난 소식 줄 목록(서재 목록과 같은 모양).  #/news/ID: 한 소식의 상세(본문 카드 → 절, 이어 읽기·출처는 옆 칸).
//  이어 읽기·출처는 데이터에서 자동으로 만든다(작성자는 본문 카드 1~4장만 쓴다).
import { useLayoutEffect, useRef, useState } from 'react';
import { dateInTZ } from '../core.js';
import { KB, TZ } from './data.js';
import { href } from './router.js';
import { artHref, ArticleDisc, PageHead } from './components.jsx';
import { useAutoplay, PlayToggle } from './autoplay.jsx';

export const NEWS_FIELD_KO = { ai: 'AI 모델·서비스', security: '보안·규제', domain: '도메인' };
/** 'GPT-6.3' 같은 이름이 하이픈에서 줄바꿈되지 않게(U+2011) */
const nb = (t) => String(t).replace(/(\w)-(\w)/g, '$1‑$2');
const md = (ymd) => { const [, m, d] = ymd.split('-'); return `${+m}월 ${+d}일`; };
const minusDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
export const newsHref = (id) => href(`/news/${id}`);

/** 이번 주 묶음: 사용자 시간대 기준 오늘 포함 최근 7일 안에 작성된 것 */
export function weekNews(today) {
  const from = minusDays(today, 6);
  return (KB.NEWS || []).filter((n) => n.published_at >= from && n.published_at <= today);
}

/** 본문 카드 한 장을 한 줄로: 제목 → 첫 숫자 → 첫 항목 순 */
function digest(c) {
  if (c.title) return c.title;
  const st = (c.stats || [])[0];
  if (st) return <><em className="nw-stat">{st.value}{st.unit || ''}</em> {st.label}</>;
  if (c.range) return `${c.range.label}: ${c.range.from}${c.range.unit || ''} → ${c.range.to}${c.range.unit || ''}`;
  return (c.points || [])[0] || c.label;
}

/** 표지 한 장(누르면 상세): 위는 배너와 같은 파란 띠(분야·날짜·제목·리드), 아래는 본문 카드 요점 */
function Cover({ n }) {
  // 넓은 화면에서 표지는 오늘의 읽기 배너 높이에 맞춘다. 요점이 넘치면 뒤에서부터 숨기고 '나머지 N가지'로 알린다.
  const body = useRef(null);
  const [hid, setHid] = useState(0);
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return undefined;
    const fit = () => {
      const items = [...el.querySelectorAll('.nw-digest li')];
      items.forEach((li) => { li.hidden = false; });
      let k = 0;
      while (el.scrollHeight > el.clientHeight + 1 && k < items.length - 1) { items[items.length - 1 - k].hidden = true; k += 1; }
      setHid(k);
    };
    fit();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [n.id]);
  return <a className="nw-card nw-cover" href={newsHref(n.id)} data-news={n.id}>
    <span className="nw-band">
      <span className="nw-tags"><span>{NEWS_FIELD_KO[n.field]}</span><span>{md(n.date)}</span></span>
      <h3 className="nw-title">{nb(n.title)}</h3>
      <span className="nw-lede">{n.lede}</span>
    </span>
    <span className="nw-body" ref={body}>
      <span className="nw-k">핵심 {n.cards.length}가지</span>
      <ol className="nw-digest">{n.cards.map((c, i) => <li key={i} className={c.caution ? 'caution' : ''}>
        <b className="mono" aria-hidden="true">{String(i + 1).padStart(2, '0')}</b>
        <span><small>{c.label}</small>{(() => { const d = digest(c); return typeof d === 'string' ? nb(d) : d; })()}</span>
      </li>)}</ol>
      <span className="nw-foot">{hid ? <span className="nw-rest">나머지 {hid}가지</span> : null}<span className="nw-more">자세히 읽기 <span aria-hidden="true">→</span></span></span>
    </span>
  </a>;
}

/** 오늘 화면: 이번 주 소식 표지(둘 이상이면 3초마다 넘김) */
export function NewsStrip() {
  const today = dateInTZ(new Date(), TZ).ymd;
  const list = weekNews(today);
  const [sel, setSel] = useState(0);
  const total = list.length;
  const cur = total ? sel % total : 0;
  const go = (i) => setSel(((i % total) + total) % total);
  const ap = useAutoplay(() => go(cur + 1), { enabled: total > 1 });
  const n = list[cur];
  return <section className="nw nw-compact" aria-labelledby="nw-h">
    <div className="nw-head">
      <h2 id="nw-h">이번 주 소식</h2>
      <a className="small nw-all" href={href('/news')}>지난 소식</a>
    </div>
    {n ? <div className={`nw-one${total > 1 ? ' nw-carousel' : ''}`} {...(total > 1 ? { 'aria-roledescription': '캐러셀' } : {})} {...ap.holdProps}>
      <Cover key={n.id} n={n} />
      {total > 1 ? <>
        <div className="nw-ctrl">
          <PlayToggle ap={ap} className="nw-play" />
          <span className="nw-count mono" aria-live={ap.playing ? 'off' : 'polite'}>{cur + 1} / {total}</span>
        </div>
        <div className="nw-arrows">
          <button type="button" className="nw-prev" onClick={() => go(cur - 1)}><span aria-hidden="true">‹</span><span className="sr-only">이전 소식</span></button>
          <button type="button" className="nw-next" onClick={() => go(cur + 1)}><span aria-hidden="true">›</span><span className="sr-only">다음 소식</span></button>
        </div>
      </> : null}
    </div>
      : <p className="nw-empty"><b>이번 주 새 소식이 없습니다.</b> 출처를 두 곳 이상에서 확인한 소식만 카드로 만듭니다. {(KB.NEWS || []).length ? <a href={href('/news')}>지난 소식 보기</a> : null}</p>}
  </section>;
}

/** 본문 카드 한 장 → 상세의 한 절 */
function Section({ c, i }) {
  return <section className={`mag-sec${c.caution ? ' mag-caution' : ''}`}>
    <p className="mag-num mono" aria-hidden="true">{String(i + 1).padStart(2, '0')}</p>
    <div className="mag-sec-body">
      <p className="mag-label">{c.label}</p>
      {c.title ? <h2>{nb(c.title)}</h2> : <h2 className="sr-only">{c.label}</h2>}
      {(c.stats || []).length ? <div className="mag-stats">{c.stats.map((st, x) => <div key={x}><b>{st.value}{st.unit ? <small>{st.unit}</small> : null}</b><span>{st.label}</span></div>)}</div> : null}
      {c.range ? <div className="mag-range" aria-label={`${c.range.label}: ${c.range.from}${c.range.unit || ''}에서 ${c.range.to}${c.range.unit || ''}`}>
        <b>{c.range.to - c.range.from > 0 ? '+' : ''}{+(c.range.to - c.range.from).toFixed(2)}<small>{c.range.unit === '%' ? '%p' : c.range.unit || ''}</small></b>
        <div className="mag-track" aria-hidden="true"><i style={{ left: `${(Math.min(c.range.from, c.range.to) / (c.range.max || 100)) * 100}%`, width: `${(Math.abs(c.range.to - c.range.from) / (c.range.max || 100)) * 100}%` }} /></div>
        <span className="small">{c.range.label}: {c.range.from}{c.range.unit || ''} → {c.range.to}{c.range.unit || ''} · {c.range.by}</span>
      </div> : null}
      {(c.points || []).length ? <ul>{c.points.map((p, x) => <li key={x}>{p}</li>)}</ul> : null}
      {c.foot ? <p className="mag-note">{c.foot}</p> : null}
    </div>
  </section>;
}

/** #/news/ID: 매거진형 상세 */
export function NewsArticle({ id }) {
  const all = KB.NEWS || [];
  const i = all.findIndex((x) => x.id === id);
  const n = all[i];
  if (!n) return <div className="news-page"><PageHead eyebrow="소식" title="소식을 찾을 수 없습니다" lede="주소가 바뀌었거나 지워진 소식입니다." /><p><a href={href('/news')}>지난 소식 보기</a></p></div>;
  const rel = (n.related_articles || []).filter((x) => KB.ART[x]);
  const brief = n.brief && KB.ART[n.brief];
  const newer = all[i - 1]; const older = all[i + 1];
  return <article className="mag" data-news={n.id}>
    <p className="mag-crumb small"><a href={href('/news')}>소식</a> <span aria-hidden="true">/</span> {NEWS_FIELD_KO[n.field]}</p>
    <header className="mag-hero">
      <p className="mag-kicker"><span>{NEWS_FIELD_KO[n.field]}</span><span aria-hidden="true">|</span><span>{md(n.date)} 발표</span></p>
      <h1>{nb(n.title)}</h1>
      <p className="mag-lede">{n.lede}</p>
      <p className="mag-by">{md(n.published_at)} 작성 · 출처 {n.sources.length}곳 · 확인 {n.checked_at}</p>
    </header>
    <div className="mag-grid">
      <div className="mag-body">{n.cards.map((c, x) => <Section key={x} c={c} i={x} />)}</div>
      <aside className="mag-side" aria-label="이어 읽기와 출처">
        {rel.length || brief ? <section className="mag-box">
          <h2>서재에서 이어 읽기</h2>
          <p className="small muted">이 소식을 이해하는 데 필요한 글입니다.</p>
          <ul className="mag-links">
            {brief ? <li><a href={artHref(brief.id)}>{brief.title}</a><span className="small muted">토요일 브리프</span></li> : null}
            {rel.map((x) => <li key={x}><a href={artHref(x)}>{KB.ART[x].title}</a><ArticleDisc a={KB.ART[x]} /></li>)}
          </ul>
        </section> : null}
        <section className="mag-box mag-src">
          <h2>출처</h2>
          <ul>{n.sources.map((x, j) => <li key={j}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.publisher}</a>{x.official ? <span className="mag-off">공식</span> : null}<span className="small muted">{x.title}</span></li>)}</ul>
          <p className="small muted">수치는 발표·보도 그대로 옮겼습니다.</p>
        </section>
      </aside>
    </div>
    {newer || older ? <nav className="mag-pager" aria-label="다른 소식">
      {older ? <a className="mag-older" href={newsHref(older.id)}><span className="small muted">이전 소식</span>{nb(older.title)}</a> : <span />}
      {newer ? <a className="mag-newer" href={newsHref(newer.id)}><span className="small muted">다음 소식</span>{nb(newer.title)}</a> : null}
    </nav> : null}
  </article>;
}

/** #/news: 지난 소식 — 서재 목록과 같은 줄 목록(월별), 누르면 상세 */
export function NewsPage() {
  const all = KB.NEWS || [];
  const months = [...new Set(all.map((n) => n.published_at.slice(0, 7)))];
  let k = 0;
  return <div className="news-page">
    <PageHead eyebrow="소식" title="카드뉴스" lede="AI 모델·서비스, 보안·규제, 도메인 분야의 소식을 주 2~3회 정리합니다. 공식 발표와 서로 다른 매체 두 곳 이상에서 확인한 내용만 싣습니다." />
    {all.length ? <div id="news-list" className="row-groups">{months.map((m) => {
      const xs = all.filter((n) => n.published_at.startsWith(m));
      return <section key={m} className="row-group">
        <div className="row-group-h"><h2>{`${m.slice(0, 4)}년 ${Number(m.slice(5, 7))}월`}</h2><span>{xs.length}건</span></div>
        <ol className="rows">{xs.map((n) => <li key={n.id} className="card row-card" data-news={n.id}>
          <span className="row-n mono" aria-hidden="true">{String(++k).padStart(2, '0')}</span>
          <div className="row-body">
            <h3><a href={newsHref(n.id)}>{nb(n.title)}</a></h3>
            <p className="row-sum">{n.lede}</p>
            <p className="row-tags"><span className="chip">{NEWS_FIELD_KO[n.field]}</span><span className="muted">핵심 {n.cards.length}가지 · 출처 {n.sources.length}곳</span></p>
          </div>
          <p className="row-meta">{md(n.published_at)}</p>
        </li>)}</ol>
      </section>;
    })}</div> : <p className="muted">아직 만든 카드뉴스가 없습니다.</p>}
  </div>;
}
