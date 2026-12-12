// 질문 게시판(시안): #/ask 목록·질문 쓰기, #/ask/ID 답변 상세(짧은 답 → 상세 학습 → 설명집 바로가기)
//  지금은 ask-sample.js의 견본으로만 그린다. 접수·저장은 ADR 확정 후.
import { useState } from 'react';
import { KB } from '../data.js';
import { href } from '../router.js';
import { artHref, ArticleDisc, PageHead } from '../components.jsx';
import { ASK_SAMPLE } from '../ask-sample.js';

const md = (ymd) => { const [, m, d] = ymd.split('-'); return `${+m}월 ${+d}일`; };
export const askHref = (id) => href(`/ask/${id}`);
export const answered = () => ASK_SAMPLE.filter((x) => x.answered);

/** 목록 한 줄(서재 목록과 같은 모양) */
export function AskRow({ x, n }) {
  const a = x.article && KB.ART[x.article];
  return <li className={`card row-card ask-row${x.answered ? '' : ' is-wait'}`} data-ask={x.id}>
    <span className="row-n mono" aria-hidden="true">{n != null ? String(n).padStart(2, '0') : 'Q'}</span>
    <div className="row-body">
      <h3><a href={askHref(x.id)}>{x.q}</a></h3>
      {x.answered ? <p className="row-sum">{x.short}</p> : <p className="row-sum">{a ? '다음 예약 실행에서 답이 달립니다.' : '다음 예약 실행에서 답이 달리고, 이 주제의 설명집을 새로 씁니다.'}</p>}
      {a ? <p className="row-tags"><ArticleDisc a={a} /><span className="muted">설명집 · {a.title}</span></p> : null}
    </div>
    <p className="row-meta">{x.answered ? md(x.answered) : '답변 대기'}</p>
  </li>;
}

/** 질문 쓰기(시안: 접수하지 않음) */
export function AskForm({ compact = false }) {
  const [v, setV] = useState('');
  const [sent, setSent] = useState(false);
  return <form className={`ask-form${compact ? ' compact' : ''}`} onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
    <label className="sr-only" htmlFor={compact ? 'ask-q-home' : 'ask-q'}>궁금한 것</label>
    {compact ? <input id="ask-q-home" value={v} onChange={(e) => setV(e.target.value)} placeholder="예) 비 오는 날엔 왜 라면이 더 당길까?" />
      : <textarea id="ask-q" rows={3} value={v} onChange={(e) => setV(e.target.value)} placeholder="예) 비 오는 날엔 왜 라면이 더 당길까?" />}
    <button type="submit" className="btn primary">질문하기</button>
    {sent ? <p className="ask-note small" role="status">시안 화면이라 아직 접수되지 않습니다.</p> : null}
  </form>;
}

/** #/ask */
export function AskPage() {
  const done = ASK_SAMPLE.filter((x) => x.answered);
  const wait = ASK_SAMPLE.filter((x) => !x.answered);
  return <div className="ask-page">
    <PageHead eyebrow="질문" title="질문 게시판" lede="일상에서 궁금했던 것을 남기면, 매일 아침 짧은 답과 자세한 설명을 달고 더 깊이 읽을 설명집으로 이어 드립니다." />
    <AskForm />
    <p className="ask-mock small">시안: 아래 질문과 답은 화면 구성을 보여 주기 위한 예시입니다.</p>
    <div className="row-groups">
      <section className="row-group"><div className="row-group-h"><h2>답변 대기</h2><span>{wait.length}건 · 매일 05:44에 답이 달립니다</span></div>
        <ol className="rows">{wait.map((x) => <AskRow key={x.id} x={x} />)}</ol></section>
      <section className="row-group"><div className="row-group-h"><h2>답변 완료</h2><span>{done.length}건</span></div>
        <ol className="rows">{done.map((x, i) => <AskRow key={x.id} x={x} n={i + 1} />)}</ol></section>
    </div>
  </div>;
}

/** #/ask/ID: 짧은 답 → 상세 학습 → 설명집 바로가기 */
export function AskDetail({ id }) {
  const x = ASK_SAMPLE.find((q) => q.id === id);
  if (!x) return <div className="ask-page"><PageHead eyebrow="질문" title="질문을 찾을 수 없습니다" /><p><a href={href('/ask')}>질문 게시판으로</a></p></div>;
  const a = x.article && KB.ART[x.article];
  return <article className="mag ask-detail" data-ask={x.id}>
    <p className="mag-crumb small"><a href={href('/ask')}>질문</a> <span aria-hidden="true">/</span> {x.answered ? '답변 완료' : '답변 대기'}</p>
    <header className="mag-hero">
      <p className="mag-kicker"><span>질문</span><span aria-hidden="true">|</span><span>{md(x.asked)} 접수</span>{x.answered ? <><span aria-hidden="true">|</span><span>{md(x.answered)} 답변</span></> : null}</p>
      <h1>{x.q}</h1>
      {x.answered ? <p className="mag-lede ask-short"><b>짧은 답</b>{x.short}</p>
        : <p className="mag-lede">아직 답이 달리지 않았습니다. 다음 예약 실행(매일 05:44)에서 짧은 답과 자세한 설명을 답니다.{a ? '' : ' 이 주제의 설명집이 아직 없어, 다음에 쓸 글 후보로 올라가 있습니다.'}</p>}
    </header>
    {x.answered ? <div className="mag-grid">
      <div className="mag-body">{x.sections.map((c, i) => <section key={i} className={`mag-sec${c.caution ? ' mag-caution' : ''}`}>
        <p className="mag-num mono" aria-hidden="true">{String(i + 1).padStart(2, '0')}</p>
        <div className="mag-sec-body"><p className="mag-label">{c.label}</p><h2>{c.title}</h2><ul>{c.points.map((p, j) => <li key={j}>{p}</li>)}</ul></div>
      </section>)}</div>
      <aside className="mag-side" aria-label="설명집 바로가기">
        {a ? <section className="mag-box ask-go">
          <h2>설명집으로 깊이 읽기</h2>
          <a className="ask-go-card" href={artHref(a.id)}>
            <span className="small muted"><ArticleDisc a={a} /> {a.difficulty} · {a.reading_minutes}분</span>
            <b>{a.title}</b>
            <span className="small">{(a.objectives || [])[0]}</span>
            <span className="ask-go-cta">설명집 펼치기 <span aria-hidden="true">→</span></span>
          </a>
        </section> : null}
        {(x.also || []).filter((y) => KB.ART[y]).length ? <section className="mag-box">
          <h2>함께 읽으면 좋은 글</h2>
          <ul className="mag-links">{x.also.filter((y) => KB.ART[y]).map((y) => <li key={y}><a href={artHref(y)}>{KB.ART[y].title}</a><ArticleDisc a={KB.ART[y]} /></li>)}</ul>
        </section> : null}
      </aside>
    </div> : null}
    <p className="ask-mock small">시안: 화면 구성을 보여 주기 위한 예시 답변입니다.</p>
  </article>;
}
