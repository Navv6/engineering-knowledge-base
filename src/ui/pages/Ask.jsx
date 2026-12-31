// 질문 게시판(ADR-011): #/ask 질문 남기기·내 질문·답한 질문 목록, #/ask/ID 답변 상세(짧은 답 → 상세 학습 → 설명집 바로가기)
//  - 질문은 로그인한 사용자만 남긴다(Worker /api/questions, D1). 서버가 없는 주소(GitHub Pages 등)에서는 안내만 한다.
//  - 답은 매일 예약 작업이 content/answers/*.json으로 쓴다(빌드 시 index.json의 answers). 화면은 답한 질문만 공개한다.
//  - 내 질문의 상태는 index.json의 answeredRefs(서버 질문 ID → 답 ID | 'declined')로 판단한다.
import { useEffect, useState } from 'react';
import { KB } from '../data.js';
import { href } from '../router.js';
import { artHref, ArticleDisc, AutoText, PageHead } from '../components.jsx';
import { apiUrl, detectServer, loginUrl } from '../../server.js';

const md = (ymd) => { const [, m, d] = ymd.split('-'); return `${+m}월 ${+d}일`; };
export const askHref = (id) => href(`/ask/${id}`);
export const answered = () => KB.ANSWERS;
const ORIGIN = { reader: '독자 질문', curio: 'Curio가 고른 질문' };
const ASKED = 'curio:asked'; // 질문을 남기면 '내 질문'을 다시 불러온다
export const QMIN = 8;
export const QMAX = 300;

/** 목록 한 줄(서재 목록과 같은 모양) */
export function AskRow({ x, n }) {
  const a = x.article && KB.ART[x.article];
  return <li className="card row-card ask-row" data-ask={x.id}>
    <span className="row-n mono" aria-hidden="true">{n != null ? String(n).padStart(2, '0') : 'Q'}</span>
    <div className="row-body">
      <h3><a href={askHref(x.id)}>{x.question}</a></h3>
      <p className="row-sum">{x.short}</p>
      <p className="row-tags">{a ? <><ArticleDisc a={a} /><span className="muted">설명집 · {a.title}</span></> : <span className="muted">다음에 쓸 글 · {x.next_topic}</span>}</p>
    </div>
    <p className="row-meta">{md(x.answered_at)}</p>
  </li>;
}

/** 질문 남기기: 로그인한 사용자만. 결과는 입력창 아래 한 줄로 알린다. */
export function AskForm({ compact = false }) {
  const [v, setV] = useState('');
  const [msg, setMsg] = useState(null); // { text, link? }
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const text = v.replace(/\s+/g, ' ').trim();
    if ([...text].length < QMIN) { setMsg({ text: `질문은 ${QMIN}자 이상 써 주세요.` }); return; }
    setBusy(true); setMsg(null);
    try {
      const s = await detectServer();
      if (!s.ok) {
        if (s.login) setMsg({ text: '질문을 남기려면 로그인하세요.', link: ['로그인', loginUrl()] });
        else if (s.reason === 'not_configured') setMsg({ text: '질문 접수는 로그인 설정이 끝나면 열립니다.' });
        else setMsg({ text: '이 주소에서는 질문을 받을 수 없습니다. Curio 서버 주소에서 로그인한 뒤 남겨 주세요.' });
        return;
      }
      const r = await fetch(apiUrl('questions'), { method: 'POST', credentials: 'same-origin', redirect: 'manual', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ text }) });
      if (r.type === 'opaqueredirect' || (r.status >= 300 && r.status < 400)) { setMsg({ text: '로그인이 만료되었습니다.', link: ['다시 로그인', loginUrl()] }); return; }
      const b = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg({ text: b.error || `질문을 남기지 못했습니다(HTTP ${r.status}).` }); return; }
      setV('');
      setMsg({ text: '질문을 받았습니다. 매일 아침 05:44에 들어온 순서대로 답이 달립니다.', link: compact ? ['내 질문 보기', href('/ask')] : null });
      window.dispatchEvent(new Event(ASKED));
    } catch {
      setMsg({ text: '네트워크 오류로 질문을 남기지 못했습니다. 잠시 뒤 다시 시도하세요.' });
    } finally { setBusy(false); }
  };
  const id = compact ? 'ask-q-home' : 'ask-q';
  const common = { id, value: v, maxLength: QMAX, onChange: (e) => setV(e.target.value), placeholder: '예) 비 오는 날엔 왜 라면이 더 당길까?' };
  return <form className={`ask-form${compact ? ' compact' : ''}`} onSubmit={submit}>
    <label className="sr-only" htmlFor={id}>궁금한 것</label>
    {compact ? <input {...common} /> : <AutoText rows={3} {...common} />}
    {compact ? null : <span className="ask-count muted small">{[...v].length} / {QMAX}자</span>}
    <button type="submit" className="btn primary" disabled={busy}>{busy ? '보내는 중…' : '질문하기'}</button>
    {msg ? <p className="ask-note small" role="status">{msg.text}{msg.link ? <> <a href={msg.link[1]}>{msg.link[0]}</a></> : null}</p> : null}
  </form>;
}

/** 내 질문(로그인했을 때만): 답변 대기 · 답변 완료(링크) · 답하지 않음 */
function MyQuestions() {
  const [list, setList] = useState(null);
  useEffect(() => {
    let live = true;
    const load = async () => {
      const s = await detectServer();
      if (!s.ok) return;
      try {
        const r = await fetch(apiUrl('questions'), { credentials: 'same-origin', redirect: 'manual', headers: { accept: 'application/json' } });
        if (!r.ok) return;
        const b = await r.json();
        if (live) setList(b.questions || []);
      } catch { /* 목록 없이 계속 */ }
    };
    load();
    window.addEventListener(ASKED, load);
    return () => { live = false; window.removeEventListener(ASKED, load); };
  }, []);
  if (!list || !list.length) return null;
  const refs = KB.ANSWERED_REFS;
  return <section className="row-group ask-mine" aria-labelledby="ask-mine-h">
    <div className="row-group-h"><h2 id="ask-mine-h">내 질문</h2><span>{list.length}건 · 다른 사람에게는 답한 질문만 보입니다</span></div>
    <ol className="rows">{list.map((q) => {
      const st = refs[q.id];
      const ans = st && st !== 'declined' ? KB.ANSWERS.find((x) => x.id === st) : null;
      return <li key={q.id} className="card row-card ask-row" data-mine={q.id}>
        <span className="row-n mono" aria-hidden="true">Q</span>
        <div className="row-body">
          <h3>{ans ? <a href={askHref(ans.id)}>{q.text}</a> : q.text}</h3>
          <p className="row-sum">{ans ? ans.short : st === 'declined' ? '답하지 않은 질문입니다. 일상의 호기심과 거리가 멀거나, 이미 답한 질문과 같거나, 뜻을 알기 어려운 질문은 답하지 않습니다.' : '답변 대기 중입니다. 매일 아침 05:44에 들어온 순서대로 답합니다.'}</p>
        </div>
        <p className="row-meta">{ans ? '답변 완료' : st === 'declined' ? '답하지 않음' : '답변 대기'}</p>
      </li>;
    })}</ol>
  </section>;
}

/** #/ask */
export function AskPage() {
  const done = KB.ANSWERS;
  return <div className="ask-page">
    <PageHead title="질문 게시판" lede="일상에서 궁금했던 것을 남기면, 매일 아침 짧은 답과 자세한 설명을 달고 더 깊이 읽을 설명집으로 이어 드립니다." />
    <AskForm />
    <p className="ask-rule small">로그인한 사용자만 남길 수 있고(하루 5개까지), 답은 하루 3건씩 들어온 순서대로 답니다. 질문과 답은 공개되며 질문한 사람은 표시하지 않습니다.</p>
    <div className="row-groups">
      <MyQuestions />
      <section className="row-group"><div className="row-group-h"><h2>답변 완료</h2><span>{done.length}건</span></div>
        {done.length ? <ol className="rows">{done.map((x, i) => <AskRow key={x.id} x={x} n={i + 1} />)}</ol> : <p className="muted">아직 답한 질문이 없습니다.</p>}</section>
    </div>
  </div>;
}

/** #/ask/ID: 짧은 답 → 상세 학습 → 설명집 바로가기 */
export function AskDetail({ id }) {
  const x = KB.ANSWERS.find((q) => q.id === id);
  if (!x) return <div className="ask-page"><PageHead eyebrow="질문" title="질문을 찾을 수 없습니다" /><p><a href={href('/ask')}>질문 게시판으로</a></p></div>;
  const a = x.article && KB.ART[x.article];
  const also = (x.also || []).filter((y) => KB.ART[y]);
  return <article className="mag ask-detail" data-ask={x.id}>
    <p className="mag-crumb small"><a href={href('/ask')}>질문</a> <span aria-hidden="true">/</span> 답변 완료</p>
    <header className="mag-hero">
      <p className="mag-kicker"><span>{ORIGIN[x.origin]}</span><span aria-hidden="true">|</span><span>{md(x.asked_at)} 접수</span><span aria-hidden="true">|</span><span>{md(x.answered_at)} 답변</span></p>
      <h1>{x.question}</h1>
      <p className="mag-lede ask-short"><b>짧은 답</b>{x.short}</p>
    </header>
    <div className="mag-grid">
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
        </section> : <section className="mag-box ask-go">
          <h2>설명집으로 깊이 읽기</h2>
          <p className="small">이 주제의 설명집은 아직 없습니다. 다음에 쓸 글 후보: <b>{x.next_topic}</b></p>
        </section>}
        {also.length ? <section className="mag-box">
          <h2>함께 읽으면 좋은 글</h2>
          <ul className="mag-links">{also.map((y) => <li key={y}><a href={artHref(y)}>{KB.ART[y].title}</a><ArticleDisc a={KB.ART[y]} /></li>)}</ul>
        </section> : null}
      </aside>
    </div>
  </article>;
}
