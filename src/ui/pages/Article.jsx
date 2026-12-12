import { useEffect, useRef, useState } from 'react';
import { quizStats, neighbors, STATUS, STATUS_KEYS } from '../../core.js';
import { mountViz, DISCIPLINE_COLOR } from '../../viz.js';
import { mountPlay } from '../../play.js';
import { mountIvz } from '../../visualization/runtime.js';
import { EXPLAIN_MIN, EXPLAIN_MAX } from '../../feedback-prompt.js';
import { workerGenerate } from '../../ai-worker.js';
import { apiUrl, loginUrl } from '../../server.js';
import { KB, TRACK_KO, STAGE_KO, LEVEL_KO, briefStale, notesLinking, loadArticleBody } from '../data.js';
import { store, useLearning, prog, setProgress, SERVER } from '../store-hook.js';
import { href } from '../router.js';
import { attachGrades } from '../grading.js';
import { reducedMotion } from '../prefs.js';
import { DiscChip, ArticleDisc, StatusPill, Minutes, PendingPill, BriefBadge, ConceptLink, Seg, artHref } from '../components.jsx';

/** 연결된 지식: 개념 그래프(선행·응용·관련)에서 자동으로 만든다. 공학 설명집에서는 도메인 쪽 연결만 보인다. */
function ConnectedKnowledge({ a }) {
  const cid = a.concept;
  const isDom = (x) => KB.DOMAIN_DISC.includes(KB.CON[x]?.discipline);
  const keep = a.track === 'domain' ? () => true : isDom;
  const uniq = (xs) => [...new Set(xs)].filter((x) => x !== cid && KB.CON[x] && keep(x));
  const R = KB.relations;
  const groups = [
    ['먼저 읽을 것', uniq(R.filter((r) => r.type === 'prerequisite' && r.to === cid).map((r) => r.from))],
    ['다음 단계', uniq(R.filter((r) => r.type === 'prerequisite' && r.from === cid).map((r) => r.to))],
    ['쓰이는 곳', uniq(R.filter((r) => r.type === 'application' && r.from === cid).map((r) => r.to))],
    ['이 현장에서 쓰이는 지식', uniq(R.filter((r) => r.type === 'application' && r.to === cid).map((r) => r.from))],
    ['함께 보면 좋은 것', uniq(R.filter((r) => r.type === 'related' && (r.from === cid || r.to === cid)).map((r) => (r.from === cid ? r.to : r.from)))],
  ].filter(([, xs]) => xs.length);
  const artLinks = a.track === 'domain' ? (a.related_articles || []).filter((id) => KB.ART[id]) : notesLinking(a.id).map((n) => n.id);
  const shown = new Set(groups.flatMap(([, xs]) => xs.map((x) => KB.FIRST_ART[x]?.id).filter(Boolean)));
  const extra = artLinks.filter((id) => !shown.has(id));
  if (!groups.length && !extra.length) return null;
  const Item = ({ x }) => {
    const c = KB.CON[x]; const art = KB.FIRST_ART[x];
    const meta = <><DiscChip d={c.discipline} />{c.stage ? <span className="chip">{STAGE_KO[c.stage]}</span> : null}</>;
    return art ? <li><a href={artHref(art.id)}>{c.title_ko}</a> <span className="mono muted small">{art.id}</span> {meta}</li>
      : <li className="planned">{c.title_ko} <small>준비 중</small> {meta}</li>;
  };
  return <section className="knowledge-links" aria-label="연결된 지식"><h2>연결된 지식</h2><div className="rel-grid">
    {groups.map(([label, xs]) => <div key={label}><h3>{label}</h3><ul>{xs.map((x) => <Item key={x} x={x} />)}</ul></div>)}
    {extra.length ? <div><h3>{a.track === 'domain' ? '이어서 읽을 공학 설명집' : '이 주제와 이어지는 도메인 노트'}</h3><ul>{extra.map((id) => <li key={id}><a href={artHref(id)}>{KB.ART[id].title}</a> <span className="mono muted small">{id}</span></li>)}</ul></div> : null}
  </div></section>;
}

function Explain({ a }) {
  const p = prog(a.id);
  const [text, setText] = useState(p.explanation || '');
  const [fb, setFb] = useState(p.feedback || null);
  const [live, setLive] = useState('');
  const [state, setState] = useState(p.feedback ? `마지막 피드백 ${new Date(p.feedback.at).toLocaleString('ko-KR')}` : '');
  const [srv, setSrv] = useState(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef();
  const alive = useRef(true);
  const stored = useLearning().progress[a.id]?.explanation || '';
  useEffect(() => { if (!timer.current && stored !== text) setText(stored); }, [stored]);
  useEffect(() => { alive.current = true; SERVER.then((x) => { if (alive.current) setSrv(x); }); return () => { alive.current = false; clearTimeout(timer.current); }; }, []);
  const onInput = (v) => { setText(v); clearTimeout(timer.current); timer.current = setTimeout(() => { timer.current = null; setProgress(a.id, { explanation: v.slice(0, EXPLAIN_MAX) }); }, 600); };
  const usable = srv?.ok && srv.feedback;
  const ask = async () => {
    const t = text.trim();
    if (t.length < EXPLAIN_MIN) { setState(`${EXPLAIN_MIN}자 이상 써야 피드백할 수 있습니다.`); return; }
    setProgress(a.id, { explanation: t.slice(0, EXPLAIN_MAX) });
    setBusy(true); setState('피드백을 받는 중…'); setLive(''); setFb(null);
    try {
      const res = await workerGenerate(apiUrl('').replace(/\/$/, ''), a, t, { onText: (tx) => { if (alive.current) setLive(tx); } });
      const f = { text: res.text, at: new Date().toISOString() };
      setProgress(a.id, { feedback: f });
      if (alive.current) { setFb(f); setLive(''); setState(`마지막 피드백 ${new Date(f.at).toLocaleString('ko-KR')}`); }
    } catch (e) {
      if (alive.current) { setLive(''); setState(e.message); }
    } finally { if (alive.current) setBusy(false); }
  };
  const shown = live || fb?.text || '';
  return <section className="explain" aria-labelledby="explain-h">
    <h2 id="explain-h"><label htmlFor="explain">30초 설명</label></h2>
    <p className="muted small">면접관에게 30초 안에 설명한다고 생각하고 자기 말로 써 보세요. 학습 목표를 다 덮었는지가 기준입니다.</p>
    <textarea id="explain" rows={4} value={text} onChange={(e) => onInput(e.target.value)} placeholder="예: Big-O는 입력이 커질 때 비용이 어떤 속도로 늘어나는지를 상수배를 빼고 비교하는 표기다. …" />
    <div className="row">
      {usable ? <button type="button" className="btn" id="explain-fb" disabled={busy} onClick={ask}>AI 피드백 받기{srv.model ? ` (${srv.model})` : ''}</button> : null}
      <span className="muted small" id="explain-state" aria-live="polite">{state}</span>
    </div>
    {srv && !usable ? <p className="muted small" id="explain-setup">{srv.login
      ? <>AI 피드백은 로그인한 회원만 쓸 수 있습니다. <a href={loginUrl()} className="login-link">로그인 / 가입</a>(이메일로 받은 일회용 코드로 로그인)</>
      : '이 주소에서는 AI 피드백을 쓸 수 없습니다. 학습 노트 서버 주소에서 로그인하면 쓸 수 있습니다.'}</p> : null}
    {shown ? <div id="explain-out" className="feedback" aria-live="polite">{shown}</div> : null}
  </section>;
}

function Notes({ id }) {
  const [v, setV] = useState(prog(id).notes || '');
  const [st, setSt] = useState('');
  const t = useRef();
  const stored = useLearning().progress[id]?.notes || '';
  // 다른 기기 기록을 가져와 바뀌면(서버 동기화) 입력 중이 아닐 때 화면에 반영
  useEffect(() => { if (!t.current && stored !== v) setV(stored); }, [stored]);
  useEffect(() => () => clearTimeout(t.current), []);
  return <section className="notes" aria-labelledby="notes-h"><h2 id="notes-h"><label htmlFor="notes">내 메모</label></h2>
    <textarea id="notes" rows={4} value={v} placeholder="내 언어로 요약하거나, 면접에서 말할 문장을 적어 두세요."
      onChange={(e) => { const x = e.target.value; setV(x); setSt('입력 중…'); clearTimeout(t.current); t.current = setTimeout(() => { t.current = null; setProgress(id, { notes: x.slice(0, 5000) }); setSt('저장됨'); }, 600); }} />
    <p className="muted small" id="notes-state" aria-live="polite">{st}</p></section>;
}

/** 내 학습 상태: 상태·책갈피·복습 예약·문항 현황 */
function MyProgress({ a }) {
  const s = useLearning();
  const p = prog(a.id);
  const qs = quizStats(a.qids || [], s.cards || {});
  const [hint, setHint] = useState('');
  return <section className="my-progress" aria-label="내 학습 상태">
    <h2 className="rail-h">내 학습</h2>
    <Seg name="st" legend="학습 상태" value={p.status} className="status-seg" options={STATUS_KEYS.map((k) => [k, STATUS[k].ko])}
      onChange={(v) => { setProgress(a.id, { status: v }); setHint(v === 'understood' && qs.total && qs.mastered < qs.total ? `아직 맞히지 않은 문항 ${qs.total - qs.mastered}개가 있습니다. 본문 끝의 이해 확인 문항으로 확인해 보세요.` : ''); }} />
    <div className="row">
      <button type="button" className={`btn bm-btn ${p.bookmarked ? 'on' : 'ghost'}`} id="bm-btn" aria-pressed={p.bookmarked} onClick={() => setProgress(a.id, { bookmarked: !p.bookmarked })}>
        <span className="ribbon-icon" aria-hidden="true" />{p.bookmarked ? '책갈피 꽂힘' : '책갈피'}
      </button>
      <label className="inline small" htmlFor="review-sel">복습 예약 <select id="review-sel" defaultValue="" onChange={(e) => { const d = Number(e.target.value); setProgress(a.id, { review_due_at: d ? new Date(Date.now() + d * 86400000).toISOString() : null }); }}>
        <option value="">없음</option><option value="3">3일 후</option><option value="7">7일 후</option><option value="14">14일 후</option></select></label>
    </div>
    <p className="muted small" id="review-info">{p.review_due_at ? `복습 예약됨: ${new Date(p.review_due_at).toLocaleDateString('ko-KR')}` : ''}</p>
    <p className="muted small" id="quiz-info">{qs.total ? `문항 ${qs.total}개 중 채점 ${qs.graded} · 맞힘 ${qs.mastered}` : ''}{hint ? ` — ${hint}` : ''}</p>
  </section>;
}

function Sources({ a }) {
  const srcV = KB.sourceChecks || {};
  return <section className="sources" aria-labelledby="src-h"><h2 id="src-h">참고 자료 및 검증</h2><ol>{a.sources.map((s, i) => {
    const chk = s.url ? srcV[s.url] : null;
    return <li key={i}>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title} <span className="chip">{s.source_type}</span>{' '}
      {!s.url ? <span className="pill ghost">서지 정보</span> : chk?.ok ? <span className="pill ok" title={chk.note || ''}>링크 확인 {chk.date}</span> : <span className="pill warn">링크 미확인</span>}</li>;
  })}</ol><p className="muted small">서지 정보는 교재·논문의 출판 정보이며 URL을 만들어 넣지 않았습니다. 링크 확인 표시는 해당 날짜에 페이지가 열리고 제목이 일치함을 확인했다는 뜻입니다.</p></section>;
}

export function Article({ id }) {
  const a = KB.ART[id];
  const s = useLearning();
  const [html, setHtml] = useState(null);
  const [err, setErr] = useState('');
  const proseRef = useRef(null);
  const level = prog(id).level || s.settings.reading_level || 1;

  useEffect(() => {
    if (!a) return;
    document.title = `${a.title} · Curio`;
    // 읽기 기록(상태는 바꾸지 않음: 사용자가 직접 변경)
    store.update((st) => {
      const cur = st.progress[id] || { status: 'unread', bookmarked: false, notes: '', last_read_at: null, review_due_at: null };
      st.progress[id] = { ...cur, last_read_at: new Date().toISOString() };
      const last = st.readLog[st.readLog.length - 1];
      if (!last || last.id !== id || Date.now() - Date.parse(last.at) > 30 * 60000) st.readLog.push({ id, at: new Date().toISOString() });
      st.readLog = st.readLog.slice(-300);
    });
    let live = true;
    loadArticleBody(id).then((h) => { if (live) setHtml(h); }).catch((e) => { if (live) setErr(e.message); });
    return () => { live = false; };
  }, [id]);

  // 본문 안의 문항 채점·시각화·직접 해보기는 본문 HTML에 직접 붙인다
  useEffect(() => {
    const root = proseRef.current;
    if (!html || !root) return;
    let alive = true;
    const disposers = [attachGrades(root, (d) => d.dataset.qid)];
    const io = new IntersectionObserver((ents) => {
      for (const en of ents) if (en.isIntersecting) { io.unobserve(en.target); mountViz(en.target).then((v) => { if (!alive) v.dispose(); else disposers.push(() => v.dispose()); }); }
    }, { rootMargin: '300px' });
    root.querySelectorAll('.viz[data-viz]').forEach((el) => { el.innerHTML = '<p class="viz-loading">시각화를 불러오는 중…</p>'; io.observe(el); });
    const ivzIo = new IntersectionObserver((ents) => {
      for (const en of ents) if (en.isIntersecting) { ivzIo.unobserve(en.target); try { const b = mountIvz(en.target); disposers.push(() => b.dispose()); } catch (e) { console.warn('[curio ivz]', e); } }
    }, { rootMargin: '300px' });
    root.querySelectorAll('.ivz[data-ivz]').forEach((el) => ivzIo.observe(el));
    root.querySelectorAll('.play[data-play]').forEach((el) => { const pl = mountPlay(el); disposers.push(() => pl.dispose()); });
    return () => { alive = false; io.disconnect(); ivzIo.disconnect(); disposers.forEach((d) => { try { d(); } catch (e) { console.warn(e); } }); };
  }, [html]);

  if (!a) return <header className="page-head"><h1>책을 찾을 수 없습니다</h1><p className="lede">{id}는 아직 공개되지 않았거나 없는 ID입니다. <a href={href('/library')}>서재</a>에서 검색해 보세요.</p></header>;

  const c = KB.CON[a.concept];
  const nb = neighbors(a.concept, KB.relations);
  const seq = a.track === 'foundations' ? KB.ORDER : KB.ARTICLES.filter((x) => x.track === a.track);
  const i = seq.findIndex((x) => x.id === id); const prev = seq[i - 1], next = seq[i + 1];
  const setLevel = (lv) => { setProgress(id, { level: lv }); store.update((st) => { st.settings.reading_level = lv; }); };
  const hidden = a.toc.filter((t) => (t.level || 3) > level).length;
  const goToc = (e, target) => {
    e.preventDefault();
    const el = document.getElementById(target);
    el?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
    el?.focus({ preventScroll: true });
  };
  const RelBlock = ({ label, list }) => (list.length ? <div><h3>{label}</h3><ul>{list.map((x) => <li key={x}><ConceptLink cid={x} /></li>)}</ul></div> : null);

  return <article className="article" data-id={a.id} style={{ '--dc': `var(${DISCIPLINE_COLOR[c.discipline]})` }}>
    <header className="art-head">
      <div className="book-cover" aria-hidden="true"><span className="cover-lane">{TRACK_KO[a.track]}</span><span className="cover-title">{a.title}</span><span className="cover-id mono">{a.id}</span></div>
      <div className="art-head-text">
        <p className="eyebrow mono">{a.id} · {TRACK_KO[a.track]} · {KB.disciplines[c.discipline].en}</p>
        <h1>{a.title}</h1>
        <p className="en">{a.title_en}</p>
        <div className="chips"><ArticleDisc a={a} /><span className="chip">{a.difficulty}</span><span className="chip mono" title="학습 깊이 L1 개념 · L2 원리 · L3 판단 · L4 응용">{a.depth.join('·')}</span><Minutes a={a} /><span className="chip mono">v{a.version} · 검증 {a.verified_at}</span>{a.track === 'trends' ? <BriefBadge a={a} /> : null}<PendingPill a={a} /></div>
      </div>
    </header>

    <div className="art-layout" data-hasrail="1">
      <nav className="toc" aria-label="목차" data-show-level={level}>
        <details open><summary>목차</summary><ol>{a.toc.map((t) => <li key={t.id} data-level={t.level || 3}><a href={artHref(a.id)} data-target={t.id} onClick={(e) => goToc(e, t.id)}>{t.text}</a></li>)}</ol></details>
      </nav>

      <div className="art-main">
        {a.track === 'trends' ? <section className="brief-links" aria-label="이어지는 설명집"><h2>이 동향을 이해하는 데 필요한 설명집</h2><ul>{(a.related_articles || []).filter((x) => KB.ART[x]).map((x) => <li key={x}><a href={artHref(x)}>{KB.ART[x].title}</a> <span className="mono muted">{x}</span></li>)}</ul>{briefStale(a) ? <p className="small"><span className="pill warn">재확인 필요</span> 유효기간이 지난 브리프입니다. 최신 공식 문서에서 다시 확인하세요.</p> : null}</section> : null}
        <section className="learn-card" aria-label="학습 정보">
          <div><h2>학습 목표</h2><ul>{a.objectives.map((o, k) => <li key={k}>{o}</li>)}</ul></div>
          <div><h2>선행 지식</h2><ul>{(a.prerequisites || []).map((o, k) => <li key={k}>{o}</li>)}</ul>{(a.roles || []).length ? <><h2>관련 직무</h2><p>{a.roles.join(', ')}</p></> : null}</div>
        </section>
        <div className="level-bar" role="group" aria-label="학습 단계">
          <span className="muted small">학습 단계</span>
          <Seg name="lvl" legend="학습 단계" value={level} options={[[1, '1 입문'], [2, '2 기본'], [3, '3 심화']]} onChange={(v) => setLevel(Number(v))} className="lvl-seg" id="lvl-seg" />
          <span className="muted small" id="lvl-note">{hidden ? <>{LEVEL_KO[level]} 단계에서는 {hidden}개 절을 접어 두었습니다. <button type="button" className="linkish" onClick={() => setLevel(level + 1)}>{LEVEL_KO[level + 1]} 단계로 더 보기 →</button></> : '모든 절을 보고 있습니다.'}</span>
        </div>
        {html == null
          ? (err ? <p className="empty" role="alert">본문을 불러오지 못했습니다: {err}. 네트워크를 확인하고 새로고침해 주세요.</p> : <div className="prose-skeleton" aria-busy="true" aria-label="본문을 불러오는 중"><span /><span /><span /><span /></div>)
          : <div className="prose" id="prose" ref={proseRef} data-show-level={level} dangerouslySetInnerHTML={{ __html: html }} />}
        <Sources a={a} />
        {a.track === 'domain' ? null : <section className="relations" aria-label="관련 개념"><h2>개념 연결</h2><div className="rel-grid"><RelBlock label="선행 개념" list={nb.prerequisites} /><RelBlock label="후속 개념" list={nb.next} /><RelBlock label="응용되는 곳" list={nb.applications} /><RelBlock label="이 개념에 기반" list={nb.appliedFrom} /><RelBlock label="관련 개념" list={nb.related} /></div></section>}
        <Explain a={a} />
        <Notes id={id} />
        <nav className="pager" aria-label="이전·다음 책">{prev ? <a href={artHref(prev.id)} className="prev">← {prev.title}</a> : <span />}{next ? <a href={artHref(next.id)} className="next">{next.title} →</a> : <span />}</nav>
      </div>

      <aside className="art-rail">
        <MyProgress a={a} />
        {a.track !== 'trends' ? <ConnectedKnowledge a={a} /> : null}
      </aside>
    </div>
  </article>;
}
