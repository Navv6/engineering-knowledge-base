import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { quizStats, neighbors, STATUS, STATUS_KEYS } from '../../core.js';
import { mountViz, DISCIPLINE_COLOR } from '../../viz.js';
import { mountPlay } from '../../play.js';
import { mountIvz } from '../../visualization/runtime.js';
import { EXPLAIN_MIN, EXPLAIN_MAX } from '../../feedback-prompt.js';
import { workerGenerate } from '../../ai-worker.js';
import { apiUrl, loginUrl } from '../../server.js';
import { KB, TRACK_KO, STAGE_KO, LEVEL_KO, notesLinking, loadArticleBody } from '../data.js';
import { store, useLearning, prog, setProgress, SERVER } from '../store-hook.js';
import { href } from '../router.js';
import { attachGrades } from '../grading.js';
import { tocGroups } from '../../reader.js';
import { reducedMotion, usePrefs, setPrefs, SIZES, LEADINGS } from '../prefs.js';
import { DiscChip, ArticleDisc, StatusPill, Minutes, PendingPill, ConceptLink, Seg, AutoText, artHref } from '../components.jsx';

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
    return art ? <li><a href={artHref(art.id)}>{c.title_ko}</a> {meta}</li>
      : <li className="planned">{c.title_ko} <small>준비 중</small> {meta}</li>;
  };
  return <section className="knowledge-links" aria-label="연결된 지식"><h2>연결된 지식</h2><div className="rel-grid">
    {groups.map(([label, xs]) => <div key={label}><h3>{label}</h3><ul>{xs.map((x) => <Item key={x} x={x} />)}</ul></div>)}
    {extra.length ? <div><h3>{a.track === 'domain' ? '이어서 읽을 공학 설명집' : '이 주제와 이어지는 도메인 노트'}</h3><ul>{extra.map((id) => <li key={id}><a href={artHref(id)}>{KB.ART[id].title}</a></li>)}</ul></div> : null}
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
  const n = [...text.trim()].length;
  const [tip, setTip] = useState(false);
  return <section className="nb-part explain" aria-labelledby="explain-h">
    <div className="nb-head"><h3 id="explain-h"><label htmlFor="explain">30초 설명</label></h3><button type="button" className="nb-tip-btn" id="explain-tip" aria-expanded={tip} aria-controls="explain-tips" onClick={() => setTip((x) => !x)}>쓰는 요령<span aria-hidden="true">{tip ? ' ▴' : ' ▾'}</span></button></div>
    <div id="explain-tips" className="nb-tips" hidden={!tip}><p>처음 듣는 사람에게 말하듯 3~4문장으로 씁니다. 한 문장으로 정의하고, 왜 필요한지, 예를 하나 들어 보세요.</p>
      <b>담으면 좋은 내용</b><ul>{a.objectives.slice(0, 3).map((o, k) => <li key={k}>{o}</li>)}</ul></div>
    <AutoText id="explain" rows={5} value={text} onChange={(e) => onInput(e.target.value)} placeholder="이 글의 내용을 내 말로 설명해 보세요." />
    <div className="nb-foot">
      <span className="muted small nb-count">{n ? `${n}자` : ''}</span>
      {usable ? <button type="button" className="btn" id="explain-fb" disabled={busy} onClick={ask}>AI 피드백 받기{srv.model ? ` (${srv.model})` : ''}</button> : null}
      <span className="muted small" id="explain-state" aria-live="polite">{state}</span>
    </div>
    {srv && !usable ? <p className="muted small" id="explain-setup">{srv.login
      ? <>AI 피드백은 로그인한 회원만 쓸 수 있습니다. <a href={loginUrl()} className="login-link">로그인 / 가입</a>(이메일로 받은 일회용 코드로 로그인)</>
      : '지금은 AI 피드백을 쓸 수 없습니다. 쓴 내용은 이 브라우저에 저장됩니다.'}</p> : null}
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
  return <section className="nb-part notes" aria-labelledby="notes-h"><div className="nb-head"><h3 id="notes-h"><label htmlFor="notes">메모</label></h3></div>
    <AutoText id="notes" rows={3} value={v} placeholder="기억할 점이나 헷갈린 점을 적어 두세요."
      onChange={(e) => { const x = e.target.value; setV(x); setSt('입력 중…'); clearTimeout(t.current); t.current = setTimeout(() => { t.current = null; setProgress(id, { notes: x.slice(0, 5000) }); setSt('저장됨'); }, 600); }} />
    <div className="nb-foot"><span className="muted small" id="notes-state" aria-live="polite">{st || (v ? '저장됨' : '쓰면 자동으로 저장됩니다')}</span></div></section>;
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
      <label className="inline small" htmlFor="review-sel">복습 예약 <select id="review-sel" defaultValue="" onChange={(e) => { const d = Number(e.target.value); setProgress(a.id, { review_due_at: d ? new Date(Date.now() + d * 86400000).toISOString() : null }); }}>
        <option value="">없음</option><option value="3">3일 후</option><option value="7">7일 후</option><option value="14">14일 후</option></select></label>
    </div>
    <p className="muted small" id="review-info">{p.review_due_at ? `복습 예약됨: ${new Date(p.review_due_at).toLocaleDateString('ko-KR')}` : ''}</p>
    <p className="muted small" id="quiz-info">{qs.total ? `문항 ${qs.total}개 중 채점 ${qs.graded} · 맞힘 ${qs.mastered}` : ''}{hint ? ` — ${hint}` : ''}</p>
  </section>;
}

/** 목차: 실제 절 번호(00, 01 …)를 그대로 쓰고 성격이 같은 절끼리 묶는다. 접힌 절(현재 단계보다 깊은 절)은 흐리게, 누르면 그 단계로 펼친다 */
const CRUMB = { foundations: '기초 학문', engineering: '실무 기술', domain: '도메인 노트' };
const nn = (t, i) => String(t.num ?? i).padStart(2, '0');

function Toc({ a, level, active, onGo }) {
  const [open, setOpen] = useState(false); // 좁은 화면에서만 접고 편다
  const groups = tocGroups(a.toc);
  let i = 0;
  return <nav className={`toc${open ? ' open' : ''}`} aria-label="목차" data-show-level={level}>
    <div className="toc-head">
      <b>이 장의 목차</b><span className="muted">전체 {a.toc.length}절</span>
      <button type="button" className="toc-toggle" aria-expanded={open} aria-controls="toc-body" onClick={() => setOpen((x) => !x)}>{open ? '접기' : '펼치기'}</button>
    </div>
    <div className="toc-body" id="toc-body">
      {groups.map((g) => <div className="toc-g" key={g.label}>
        <p className="toc-gh">{g.label}</p>
        <ol>{g.items.map((t) => { const k = i++; const off = (t.level || 3) > level; return <li key={t.id} data-level={t.level || 3} className={off ? 'off' : ''}>
          <a href={artHref(a.id)} data-target={t.id} aria-current={active === t.id ? 'location' : undefined} onClick={(e) => { e.preventDefault(); setOpen(false); onGo(t); }}>
            <span className="toc-n">{nn(t, k)}</span><span className="toc-t">{t.text}</span>{(t.level || 3) === 3 ? <span className="toc-lv">심화</span> : (t.level === 2 && level < 2 ? <span className="toc-lv">기본</span> : null)}
          </a></li>; })}</ol>
      </div>)}
    </div>
  </nav>;
}

/** 오른쪽 여백: 지금 읽는 절에서 굵게 표시한 핵심 용어 */
function MarginTerms({ root, active, html }) {
  const [terms, setTerms] = useState([]);
  const [title, setTitle] = useState('');
  useEffect(() => {
    const h = active && root.current?.querySelector(`#${CSS.escape(active)}`);
    if (!h) { setTerms([]); return; }
    const sec = h.closest('section') || h.parentElement;
    const seen = new Set();
    const list = [...sec.querySelectorAll(':scope > p strong, :scope > ul strong, :scope > ol strong')]
      .map((x) => x.textContent.trim()).map((x) => x.replace(/[.:,]$/, '')).filter((x) => x && x.length <= 16 && !/[=다요]$/.test(x) && !/^[\d.%·×~\s배]+$/.test(x) && !/^(정답|해설|예|주의)$/.test(x) && !seen.has(x) && seen.add(x)).slice(0, 8);
    setTerms(list);
    setTitle(h.textContent.replace(/^\d+/, '').trim());
  }, [active, html]);
  return <aside className="margin" aria-label="이 절의 핵심 용어">
    {terms.length ? <div className="margin-box"><p className="margin-h">이 절의 핵심 용어</p><p className="margin-sec">{title}</p><ul>{terms.map((t) => <li key={t}>{t}</li>)}</ul></div> : null}
  </aside>;
}

/** 읽기 설정: 본문 글꼴·글자 크기·줄 간격(화면 설정과 같은 값, 이 브라우저에만 저장) */
function ReadingSettings() {
  const ui = usePrefs();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  usePopover(ref, open, setOpen, '#read-btn');
  return <div className="pop-wrap" ref={ref}>
    <button type="button" id="read-btn" className="linkish" aria-expanded={open} aria-controls="read-pop" onClick={() => setOpen((x) => !x)}>읽기 설정</button>
    <div className="pop" id="read-pop" hidden={!open}>
      <Seg name="rd-font" id="rd-font" legend="본문 글꼴" value={ui.fonts.body === 'serif' ? 'serif' : 'sans'} options={[['sans', '고딕'], ['serif', '명조']]} onChange={(v) => setPrefs({ fonts: { body: v === 'serif' ? 'serif' : 'system' } })} />
      <Seg name="rd-size" id="rd-size" legend="글자 크기" value={ui.size} options={SIZES} onChange={(v) => setPrefs({ size: v })} />
      <Seg name="rd-lead" id="rd-lead" legend="줄 간격" value={ui.leading} options={LEADINGS.map(([k, t]) => [k, t])} onChange={(v) => setPrefs({ leading: v })} />
      <p className="small"><a href={href('/me')}>화면 설정 전체 →</a></p>
    </div>
  </div>;
}

/** 바깥 누르기·Esc로 닫히는 작은 창 */
function usePopover(ref, open, setOpen, focusSel) {
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector(focusSel)?.focus(); } };
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
}

/** 상단 막대의 학습 도구: 책갈피(바로 누름) + 학습 상태·복습 예약(펼침) */
function ArticleTools({ a }) {
  const [slot, setSlot] = useState(null);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const p = prog(a.id);
  useEffect(() => { setSlot(document.getElementById('topbar-slot')); }, []);
  usePopover(ref, open, setOpen, '#tools-btn');
  if (!slot) return null;
  return createPortal(<div className="art-tools" ref={ref}>
    <button type="button" className={`icon-btn bm-btn${p.bookmarked ? ' on' : ''}`} id="bm-btn" aria-pressed={p.bookmarked} onClick={() => setProgress(a.id, { bookmarked: !p.bookmarked })} title={p.bookmarked ? '책갈피 빼기' : '책갈피 꽂기'}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill={p.bookmarked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z" /></svg>
      <span className="sr-only">{p.bookmarked ? '책갈피 꽂힘' : '책갈피'}</span>
    </button>
    <button type="button" className="tools-btn" id="tools-btn" aria-expanded={open} aria-controls="tools-pop" onClick={() => setOpen((x) => !x)}>학습 도구<span className="caret" aria-hidden="true" /></button>
    <div className="pop tools-pop" id="tools-pop" hidden={!open}><MyProgress a={a} /></div>
  </div>, slot);
}

/** 글을 다 읽은 자리: 이해했는지 기록하고 다음 글로. 상태는 기존 학습 기록(status)만 바꾼다 */
function Finish({ a, next }) {
  const s = useLearning();
  const st = prog(a.id).status;
  const qs = quizStats(a.qids || [], s.cards || {});
  const done = st === 'understood';
  const set = (v) => setProgress(a.id, { status: v });
  return <section className={`finish${done ? ' done' : ''}`} aria-labelledby="finish-h">
    <div className="finish-ask" aria-live="polite">
      <h2 id="finish-h">{done ? '이해한 글로 기록했습니다' : '이 글을 이해했나요?'}</h2>
      <p className="muted small">{qs.graded ? `확인 문항 ${qs.total}개 중 ${qs.mastered}개를 맞혔습니다.` : '자기 말로 설명할 수 있으면 이해한 것입니다.'}{st === 'review' ? ' 다시 볼 글로 표시해 두었습니다.' : ''}</p>
      {done ? <button type="button" className="linkish small" onClick={() => set('reading')}>기록 취소</button>
        : <div className="finish-act"><button type="button" className="btn" id="finish-done" onClick={() => set('understood')}>이해했어요</button>
          <button type="button" className="btn ghost" id="finish-again" aria-pressed={st === 'review'} onClick={() => set('review')}>다시 볼게요</button></div>}
    </div>
    {next ? <a className="finish-next" href={artHref(next.id)}><small>다음 글</small><b>{next.title}</b><span className="muted small">{next.difficulty} · {next.reading_minutes}분</span><span className="finish-arrow" aria-hidden="true">→</span></a> : null}
  </section>;
}

const SOURCE_KO = { official: '공식 자료', 'official-doc': '공식 문서', official_doc: '공식 문서', textbook: '교재', paper: '논문', standard: '표준', lecture: '강의', 'book-web': '온라인 책', article: '글' };
function Trust({ a }) {
  const ok = a.sources.filter((x) => x.url && KB.sourceChecks?.[x.url]?.ok).length;
  return <p className="art-trust small"><a href="#src-h" onClick={(e) => { e.preventDefault(); const h = document.getElementById('src-h'); h?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' }); h?.focus({ preventScroll: true }); }}>출처 {a.sources.length}곳</a>{ok ? <span>링크 확인 {ok}곳</span> : null}<span>내용 확인 {String(a.verified_at || '').replaceAll('-', '.')}</span></p>;
}

function Sources({ a }) {
  const srcV = KB.sourceChecks || {};
  return <section className="sources" aria-labelledby="src-h"><h2 id="src-h" tabIndex={-1}>참고 자료 및 검증</h2><ol>{a.sources.map((s, i) => {
    const chk = s.url ? srcV[s.url] : null;
    return <li key={i}>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title} <span className="chip">{SOURCE_KO[s.source_type] || s.source_type}</span>{' '}
      {!s.url ? <span className="pill ghost">서지 정보</span> : chk?.ok ? <span className="pill ok" title={chk.note || ''}>링크 확인 {chk.date}</span> : <span className="pill warn">링크 미확인</span>}</li>;
  })}</ol><p className="muted small">서지 정보는 교재·논문의 출판 정보이며 URL을 만들어 넣지 않았습니다. 링크 확인 표시는 해당 날짜에 페이지가 열리고 제목이 일치함을 확인했다는 뜻입니다.</p></section>;
}

export function Article({ id }) {
  const a = KB.ART[id];
  const s = useLearning();
  const [html, setHtml] = useState(null);
  const [err, setErr] = useState('');
  const proseRef = useRef(null);
  const [info, setInfo] = useState(false);
  const [active, setActive] = useState('');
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

  // 지금 읽는 절: 화면 위쪽 30% 안에 들어온 마지막 절 제목(목차 강조·여백 용어에 씀)
  useEffect(() => {
    const root = proseRef.current;
    if (!html || !root) return undefined;
    const hs = [...root.querySelectorAll('h2[id]')];
    const pick = () => {
      const line = window.innerHeight * 0.3;
      let cur = '';
      for (const h of hs) { if (h.offsetParent && h.getBoundingClientRect().top <= line) cur = h.id; }
      setActive(cur || hs.find((h) => h.offsetParent)?.id || '');
    };
    pick();
    let raf = 0;
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(pick); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, [html, level]);

  if (!a) return <header className="page-head"><h1>책을 찾을 수 없습니다</h1><p className="lede">{id}는 아직 공개되지 않았거나 없는 ID입니다. <a href={href('/library')}>서재</a>에서 검색해 보세요.</p></header>;

  const c = KB.CON[a.concept];
  const nb = neighbors(a.concept, KB.relations);
  const seq = a.track === 'foundations' ? KB.ORDER : KB.ARTICLES.filter((x) => x.track === a.track);
  const i = seq.findIndex((x) => x.id === id); const prev = seq[i - 1], next = seq[i + 1];
  const setLevel = (lv) => { setProgress(id, { level: lv }); store.update((st) => { st.settings.reading_level = lv; }); };
  const hidden = a.toc.filter((t) => (t.level || 3) > level).length;
  const goTo = (target) => {
    const el = document.getElementById(target);
    el?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
    el?.focus({ preventScroll: true });
  };
  const RelBlock = ({ label, list }) => (list.length ? <div><h3>{label}</h3><ul>{list.map((x) => <li key={x}><ConceptLink cid={x} /></li>)}</ul></div> : null);
  const nextLevel = level < 3 && hidden ? level + 1 : 0;
  const disc = KB.disciplines[c.discipline];

  return <article className="article reader" data-id={a.id} style={{ '--dc': `var(${DISCIPLINE_COLOR[c.discipline]})` }}>
    <ArticleTools a={a} />
    <Toc a={a} level={level} active={active} onGo={(t) => { if ((t.level || 3) > level) setLevel(t.level || 3); requestAnimationFrame(() => goTo(t.id)); }} />

    <div className="reader-main">
      <header className="art-head">
        <div className="art-crumb">
          <p className="eyebrow">{CRUMB[a.track] || TRACK_KO[a.track]} <span aria-hidden="true">/</span> <a href={href(`/library${a.track === 'domain' ? '/domain' : ''}?disc=${c.discipline}`)}>{disc.ko}</a></p>
          <div className="art-ctl">
            <Seg name="lvl" legend="학습 단계" value={level} options={[[1, '입문'], [2, '기본'], [3, '심화']]} onChange={(v) => setLevel(Number(v))} className="lvl-seg" id="lvl-seg" />
            <ReadingSettings />
          </div>
        </div>
        <h1>{a.title}</h1>
        <div className="art-sub">
          <p className="en">{a.title_en}</p>
          <p className="art-meta"><Minutes a={a} /><span aria-hidden="true"> · </span>
            <button type="button" className="linkish info-btn" aria-expanded={info} aria-controls="learn-info" onClick={() => setInfo((x) => !x)}>학습 정보<span className="caret" aria-hidden="true" /></button></p>
        </div>
        <div className="art-badges"><ArticleDisc a={a} /><span className="chip">{a.difficulty}</span><PendingPill a={a} /><StatusPill st={prog(id).status} /></div>
        <Trust a={a} />
        <section className="learn-card" id="learn-info" aria-label="학습 정보" hidden={!info}>
          <div><h2>학습 목표</h2><ul>{a.objectives.map((o, k) => <li key={k}>{o}</li>)}</ul></div>
          <div><h2>선행 지식</h2><ul>{(a.prerequisites || []).map((o, k) => <li key={k}>{o}</li>)}</ul></div>
          <p className="learn-ver mono small">깊이 {a.depth.join('·')} · v{a.version} · 검증 {a.verified_at}</p>
        </section>
      </header>

      {html == null
        ? (err ? <p className="empty" role="alert">본문을 불러오지 못했습니다: {err}. 네트워크를 확인하고 새로고침해 주세요.</p> : <div className="prose-skeleton" aria-busy="true" aria-label="본문을 불러오는 중"><span /><span /><span /><span /></div>)
        : <div className="prose" id="prose" ref={proseRef} data-show-level={level} dangerouslySetInnerHTML={{ __html: html }} />}
      <p className="lvl-more" id="lvl-note">{nextLevel ? <>{LEVEL_KO[level]} 단계는 여기까지입니다. 접어 둔 {hidden}개 절은 <button type="button" className="linkish" onClick={() => setLevel(nextLevel)}>{LEVEL_KO[nextLevel]} 단계로 이어 읽기 →</button></> : '이 글의 모든 절을 읽고 있습니다.'}</p>

      <Finish a={a} next={next} />
      {prev ? <nav className="pager" aria-label="이전 글"><a href={artHref(prev.id)} className="prev"><small>이전 글</small>{prev.title}</a></nav> : null}
      <section className="notebook" aria-labelledby="nb-h"><h2 id="nb-h">내 노트</h2><div className="nb-sheet"><Explain a={a} /><Notes id={id} /></div></section>
      {a.track === 'domain' ? null : <section className="relations" aria-label="관련 개념"><h2>개념 연결</h2><div className="rel-grid"><RelBlock label="선행 개념" list={nb.prerequisites} /><RelBlock label="후속 개념" list={nb.next} /><RelBlock label="응용되는 곳" list={nb.applications} /><RelBlock label="이 개념에 기반" list={nb.appliedFrom} /><RelBlock label="관련 개념" list={nb.related} /></div></section>}
      <ConnectedKnowledge a={a} />
      <Sources a={a} />
    </div>

    <MarginTerms root={proseRef} active={active} html={html} />
  </article>;
}
