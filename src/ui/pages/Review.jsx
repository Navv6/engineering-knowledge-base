import { useEffect, useRef, useState } from 'react';
import { dueCards, weeklyReview, neighbors, SRS_INTERVALS } from '../../core.js';
import { KB, TYPE_KO, loadQuestions } from '../data.js';
import { useLearning, prog } from '../store-hook.js';
import { attachGrades } from '../grading.js';
import { Tabs, PageHead, StatusPill, ConceptLink, Html, artHref } from '../components.jsx';

/** 문항 목록: 본문 HTML(정답 해설)을 쓰므로 채점 막대는 DOM에 직접 붙인다 */
function QAList({ list, empty, pickedIdx, id = 'iv-list' }) {
  const ref = useRef(null);
  const sig = list.map((q) => q.qid).join('|');
  useEffect(() => attachGrades(ref.current, (d) => d.dataset.qid), [sig]);
  return <div id={id} className="qa-list" ref={ref}>{list.length ? null : <p className="empty">{empty}</p>}{list.map((q, i) => (
    <details key={q.qid} className={`qa${pickedIdx === i ? ' picked' : ''}`} id={id === 'iv-list' ? `iv-${i}` : undefined} data-qid={q.qid}>
      <summary><span className="chip">{TYPE_KO[q.type]}</span> <span dangerouslySetInnerHTML={{ __html: q.question }} /><small className="qa-from">{KB.ART[q.article_id].title}</small></summary>
      <div className="prose"><div dangerouslySetInnerHTML={{ __html: q.answer }} /><p className="small"><a href={artHref(q.article_id)}>{KB.ART[q.article_id].title} 펼치기</a></p></div>
    </details>
  ))}</div>;
}

const PAGE = 20;
/** 복습할 문항이 없는 날의 다섯 문항: 읽은 글(없으면 학습 순서 앞쪽)에서 아직 채점하지 않은 것. 날짜가 같으면 같은 문항 */
function FiveToday({ qs, cards }) {
  const [five] = useState(() => {
    const fresh = qs.filter((q) => KB.ART[q.article_id] && !cards[q.qid]);
    const seen = fresh.filter((q) => prog(q.article_id).last_read_at);
    const order = new Map(KB.ORDER.map((a, i) => [a.id, i]));
    const rest = fresh.filter((q) => !seen.includes(q)).sort((x, y) => (order.get(x.article_id) ?? 999) - (order.get(y.article_id) ?? 999));
    // 글마다 하나씩 돌아가며 고른다(한 글에 몰리지 않게). 같은 글 안에서는 날짜로 돌린다
    const day = Math.floor((Date.now() + 9 * 3600000) / 86400000);
    const byArt = new Map();
    for (const q of [...seen, ...rest]) byArt.set(q.article_id, [...(byArt.get(q.article_id) || []), q]);
    return [...byArt.values()].slice(0, 5).map((xs) => xs[day % xs.length]);
  });
  const graded = five.filter((q) => cards[q.qid]).length;
  if (!five.length) return null;
  return <section className="five" aria-labelledby="five-h"><div className="row-group-h"><h3 id="five-h">대신 풀어 볼 {five.length}문항</h3><span aria-live="polite">{graded} / {five.length} 채점</span></div>
    <QAList id="iv-five" list={five} pickedIdx={-1} /></section>;
}

const iv = { type: '', disc: '', due: false };
function Questions({ dueOnly }) {
  const s = useLearning();
  const [qs, setQs] = useState(KB.questions || null);
  const [err, setErr] = useState('');
  const [f, setF] = useState(() => ({ ...iv, due: dueOnly || iv.due }));
  const [picked, setPicked] = useState(-1);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { if (!qs) loadQuestions().then(setQs).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { if (!dueOnly) Object.assign(iv, f); }, [f]);
  if (err) return <p className="empty" role="alert">문항을 불러오지 못했습니다: {err}</p>;
  if (!qs) return <p className="muted" aria-busy="true">문항을 불러오는 중…</p>;
  const due = new Set(dueCards(s.cards || {}));
  const all = qs.filter((q) => KB.ART[q.article_id]);
  const list = all.filter((q) => (!f.type || q.type === f.type) && (!f.disc || KB.CON[KB.ART[q.article_id].concept].discipline === f.disc) && (!f.due || due.has(q.qid)));
  const set = (k) => (e) => { setPicked(-1); setShown(PAGE); setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })); };
  const random = () => {
    if (!list.length) return;
    const k = Math.floor(Math.random() * list.length);
    document.querySelectorAll('#iv-list details').forEach((d) => { d.open = false; });
    setPicked(k); setShown((n) => Math.max(n, k + 1));
    requestAnimationFrame(() => { const d = document.getElementById(`iv-${k}`); d?.scrollIntoView({ block: 'center' }); d?.querySelector('summary')?.focus(); });
  };
  return <>
    {dueOnly ? null : <p className="lede small">글에서 모은 문항 {all.length}개입니다. 개념 설명형은 정의와 원리를, 선택 근거형은 대안 비교를, 실무 응용형은 상황 판단을 묻습니다. 먼저 소리 내어 답해 본 뒤 정답을 펼치세요.</p>}
    <div className="filters">
      <select id="iv-type" aria-label="문항 유형" value={f.type} onChange={set('type')}><option value="">모든 유형</option>{Object.entries(TYPE_KO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <select id="iv-disc" aria-label="분야" value={f.disc} onChange={set('disc')}><option value="">모든 분야</option>{KB.DISC_ORDER.filter((d) => KB.ARTICLES.some((a) => KB.CON[a.concept].discipline === d)).map((d) => <option key={d} value={d}>{KB.disciplines[d].ko}</option>)}</select>
      <label className="inline" htmlFor="iv-due"><input id="iv-due" type="checkbox" checked={f.due} onChange={set('due')} /> 오늘 복습할 문항만</label>
      <button type="button" className="btn" id="iv-rand" onClick={random}>무작위 한 문항</button>
      <span className="muted small" aria-live="polite">{list.length}문항</span>
    </div>
    <QAList list={list.slice(0, shown)} pickedIdx={picked} empty={f.due ? '오늘 복습할 문항이 없습니다. 채점한 문항은 정해진 간격이 지나면 여기에 다시 나타납니다.' : '조건에 맞는 문항이 없습니다.'} />
    {list.length > shown ? <p className="more-row"><button type="button" className="btn ghost" id="iv-more" onClick={() => setShown((n) => n + PAGE)}>{Math.min(PAGE, list.length - shown)}문항 더 보기</button><span className="muted small">{shown} / {list.length}</span></p> : null}
    {dueOnly && !list.length ? <FiveToday qs={qs} cards={s.cards || {}} /> : null}
  </>;
}

function Weekly() {
  const s = useLearning();
  const review = weeklyReview({ articles: KB.ARTICLES, progress: s.progress, now: new Date() });
  return <>
    <p className="lede small">최근 7일 안에 읽었거나 "복습 필요"로 표시한 책의 핵심 요약과 다음 개념입니다.</p>
    {review.length ? review.map((a) => <details key={a.id} className="review-item"><summary><span className="ri-t">{a.title}</span> <StatusPill st={prog(a.id).status} /></summary>
      <Html className="prose small" html={a.summaryHtml} />
      <p><a href={artHref(a.id)}>책 펼치기</a> · 연결: {neighbors(a.concept, KB.relations).next.map((x, i) => <span key={x}>{i ? ', ' : ''}<ConceptLink cid={x} /></span>)}{neighbors(a.concept, KB.relations).next.length ? '' : '없음'}</p>
    </details>) : <p className="empty">최근 7일 안에 읽었거나 복습 필요로 표시한 책이 없습니다. 책을 열면 읽은 기록이 남고, 여기에서 핵심 요약과 다음 개념을 다시 볼 수 있습니다.</p>}
  </>;
}

export function Review({ tab }) {
  const s = useLearning();
  const dueN = dueCards(s.cards || {}).length;
  const t = ['questions', 'weekly'].includes(tab) ? tab : '';
  return <div className="review-page">
    <PageHead title="복습" lede={t === '' ? `채점한 문항은 ${SRS_INTERVALS.join('·')}일 간격으로 다시 나옵니다. 먼저 떠올려 보고 정답을 펼친 뒤 스스로 채점하세요.` : null} />
    <Tabs label="복습 방식" current={t} items={[['', '오늘 복습', '/review', dueN], ['questions', '문항 전체', '/review/questions', KB.questionCount], ['weekly', '주간 복습', '/review/weekly']]} />
    {t === 'weekly' ? <Weekly /> : <Questions key={t} dueOnly={t === ''} />}
  </div>;
}
