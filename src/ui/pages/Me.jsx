import { useMemo, useState } from 'react';
import { matchJobText, dedupKey, dueCards } from '../../core.js';
import { sanitizeState, emptyState } from '../../store.js';
import { loginUrl, logoutUrl } from '../../server.js';
import { DISCIPLINE_COLOR } from '../../viz.js';
import { KB, DAYS, LEVEL_KO, discGroup } from '../data.js';
import { store, useLearning, useServer, prog, priorities } from '../store-hook.js';
import { usePrefs, setPrefs, resetPrefs, FONT_ROLES, SIZES, LEADINGS, THEMES, SHELF_VIEWS } from '../prefs.js';
import { Tabs, PageHead, StatusPill, ConceptLink, Seg, artHref } from '../components.jsx';

/* ---------- 진행 ---------- */
function Heatmap({ readLog }) {
  // 최근 16주, 열 = 주(일요일 시작), 칸 = 하루. 값 = 그날 연 책 수(30분 안에 다시 연 것은 한 번)
  const WEEKS = 16;
  const day = (d) => d.toISOString().slice(0, 10);
  const counts = {};
  for (const r of readLog) { const k = String(r.at).slice(0, 10); counts[k] = (counts[k] || 0) + 1; }
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - start.getDay() - (WEEKS - 1) * 7);
  const cells = [];
  for (let i = 0; i < WEEKS * 7; i++) { const d = new Date(start); d.setDate(start.getDate() + i); if (d > today) break; cells.push([day(d), counts[day(d)] || 0, d.getDay()]); }
  const lv = (n) => (n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : 3);
  const active = cells.filter(([, n]) => n).length;
  return <figure className="heatmap">
    <div className="hm-grid" role="img" aria-label={`최근 ${WEEKS}주 동안 책을 연 날 ${active}일`}>
      {cells.map(([k, n, wd]) => <i key={k} className={`hm l${lv(n)}`} style={{ gridRow: wd + 1 }} title={`${k} · ${n}권`} />)}
    </div>
    <figcaption className="small muted">최근 {WEEKS}주 · 책을 연 날 {active}일 <span className="hm-key" aria-hidden="true"><i className="hm l0" /><i className="hm l1" /><i className="hm l2" /><i className="hm l3" /></span></figcaption>
  </figure>;
}

function Progress() {
  const s = useLearning();
  const count = (st) => KB.ARTICLES.filter((a) => prog(a.id).status === st).length;
  const bm = KB.ARTICLES.filter((a) => prog(a.id).bookmarked).length;
  const graded = Object.keys(s.cards || {}).length;
  const due = dueCards(s.cards || {}).length;
  const groups = [['foundations', '기초 학문'], ['engineering', '실무 기술'], ['domain', '도메인']];
  const recent = [...s.readLog].reverse().filter((r, i, arr) => KB.ART[r.id] && arr.findIndex((x) => x.id === r.id) === i).slice(0, 8);
  return <>
    <dl className="stat-row">
      <div><dt>이해 완료</dt><dd>{count('understood')}<small>/{KB.ARTICLES.length}</small></dd></div>
      <div><dt>읽는 중</dt><dd>{count('reading')}</dd></div>
      <div><dt>복습 필요</dt><dd>{count('review')}</dd></div>
      <div><dt>책갈피</dt><dd>{bm}</dd></div>
      <div><dt>채점한 문항</dt><dd>{graded}<small> · 오늘 {due}</small></dd></div>
    </dl>
    <div className="me-grid">
      <section className="panel"><h2>읽은 날</h2><Heatmap readLog={s.readLog} /></section>
      <section className="panel"><h2>분야별 진행</h2><ul className="disc-bars">{groups.map(([g, t]) => {
        const ds = KB.DISC_ORDER.filter((d) => discGroup(d) === g && KB.ARTICLES.some((a) => KB.CON[a.concept].discipline === d));
        return <li key={g}><h3>{t}</h3><ul>{ds.map((d) => {
          const arts = KB.ARTICLES.filter((a) => KB.CON[a.concept].discipline === d);
          const n = arts.filter((a) => prog(a.id).status === 'understood').length;
          return <li key={d} style={{ '--dc': `var(${DISCIPLINE_COLOR[d]})` }}><span className="small">{KB.disciplines[d].ko}</span><span className="bar" aria-hidden="true"><i style={{ width: `${(n / arts.length) * 100}%` }} /></span><span className="mono small">{n}/{arts.length}</span></li>;
        })}</ul></li>;
      })}</ul></section>
      <section className="panel"><h2>최근 연 책</h2>{recent.length ? <ul className="plain-list">{recent.map((r) => <li key={r.id}><a href={artHref(r.id)}>{KB.ART[r.id].title}</a> <span className="muted small">{new Date(r.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span> <StatusPill st={prog(r.id).status} /></li>)}</ul> : <p className="muted small">아직 연 책이 없습니다.</p>}</section>
    </div>
  </>;
}

/* ---------- Skill Gap ---------- */
function Gap() {
  const s = useLearning();
  const pr = useMemo(() => priorities(), [s.savedAt]);
  const [draft, setDraft] = useState(null);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ company: '', title: '', url: '', status: 'active', text: '' });
  const [armed, setArmed] = useState('');
  const postings = new Map(); for (const e of s.evidence) if (!postings.has(e.dedup_key)) postings.set(e.dedup_key, e);
  const activeN = [...postings.values()].filter((p) => p.posting_status !== 'closed').length;
  const fset = (k) => (e) => setForm((x) => ({ ...x, [k]: e.target.value }));
  const REQ = { required: '필수', preferred: '우대', unknown: '미확인' };
  const analyze = () => {
    const company = form.company.trim(), title = form.title.trim(), url = form.url.trim();
    if (!company || !title || form.text.trim().length < 20) { setMsg('회사, 공고 제목, 공고 본문(20자 이상)을 입력하세요.'); return; }
    if (url && !/^https:\/\//.test(url)) { setMsg('URL은 https://로 시작해야 합니다. 없으면 비워 두세요.'); return; }
    const key = dedupKey({ company, title, text: form.text });
    const matches = matchJobText(form.text, KB.concepts).map((m) => ({ ...m, include: true }));
    setDraft({ company, title, url, status: form.status, key, matches });
    setMsg(s.evidence.some((e) => e.dedup_key === key) ? '같은 회사·제목의 공고가 이미 있습니다. 저장하면 기존 근거를 이 결과로 교체합니다(중복 집계 안 함).' : `${matches.length}개 개념이 매칭되었습니다.`);
  };
  const save = () => {
    const now = new Date().toISOString();
    const rows = draft.matches.filter((m) => m.include).map((m) => ({
      id: `${draft.key}|${m.concept_id}`, job_id: draft.key, dedup_key: draft.key, concept_id: m.concept_id, requirement_type: m.requirement_type,
      evidence_text: m.evidence_text, observed_at: now, company: draft.company, title: draft.title, url: draft.url, posting_status: draft.status,
    }));
    store.update((st) => { st.evidence = st.evidence.filter((e) => e.dedup_key !== draft.key).concat(rows); });
    setDraft(null); setMsg('근거를 저장했습니다.');
  };
  const editMatch = (i, patch) => setDraft((d) => ({ ...d, matches: d.matches.map((m, k) => (k === i ? { ...m, ...patch } : m)) }));
  return <>
    <p className="lede small">목표 직무의 요구 역량과 내 학습 상태의 차이입니다. 점수 = 0.35×직무관련성 + 0.25×공고빈도 + 0.25×역량공백 + 0.15×선행개념중요도(각 0~100). 학습 효과나 합격 가능성을 뜻하지 않는 휴리스틱입니다.</p>
    <section className="panel"><h2>목표 직무</h2><div className="role-picks">{KB.roles.map((r) => <label key={r.id} className="inline"><input type="checkbox" className="role-cb" value={r.id} checked={s.settings.selected_roles.includes(r.id)}
      onChange={(e) => store.update((st) => { const set = new Set(st.settings.selected_roles); if (e.target.checked) set.add(r.id); else set.delete(r.id); st.settings.selected_roles = KB.roles.map((x) => x.id).filter((x) => set.has(x)); })} /> {r.name}</label>)}</div>
      <p className="muted small">직무관련성은 명세서에 적힌 목표 직무 기준의 수동 가중치이며 공고 근거가 아닙니다. 공고빈도는 아래에서 붙여넣은 실제 공고(활성 {activeN}건, 같은 공고는 1회 집계)로만 계산합니다.{activeN ? '' : ' 공고가 없으면 빈도를 "미확인"으로 두고 나머지 세 항목의 가중치를 비례 재조정합니다.'}</p></section>
    <section><h2>우선순위</h2><div className="table-wrap"><table className="data" id="gap-table"><thead><tr><th>개념</th><th className="num">직무관련성</th><th className="num">공고빈도</th><th className="num">역량공백</th><th className="num">선행중요도</th><th className="num">계산 점수</th><th>수동 지정</th><th>책</th></tr></thead><tbody>
      {pr.map((r) => <tr key={r.concept_id}><td><ConceptLink cid={r.concept_id} /></td><td className="num">{r.relevance}</td><td className="num">{r.frequency === null ? <span className="muted">미확인</span> : <>{r.frequency} <small className="muted">({r.evidenceCount}건)</small></>}</td><td className="num">{r.gap}</td><td className="num">{r.prereq}</td><td className="num"><b>{r.score}</b></td>
        <td><input type="number" className="manual" min="0" max="100" step="1" data-cid={r.concept_id} defaultValue={r.manual ?? ''} aria-label={`${KB.CON[r.concept_id].title_ko} 수동 우선순위`} placeholder="—"
          onChange={(e) => { const v = e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value))); store.update((st) => { if (v === null || Number.isNaN(v)) delete st.manualPriority[r.concept_id]; else st.manualPriority[r.concept_id] = v; }); }} /></td>
        <td>{KB.FIRST_ART[r.concept_id] ? <StatusPill st={prog(KB.FIRST_ART[r.concept_id].id).status} /> : <span className="muted small">준비 중</span>}</td></tr>)}
    </tbody></table></div><p className="muted small">수동 지정 값(0~100)이 있으면 계산 점수 대신 정렬에 쓰입니다. 비우면 계산 점수로 돌아갑니다.</p></section>
    <section className="jd"><h2>채용공고 근거 추가</h2><p className="muted small">공고 본문을 붙여넣으면 개념 별칭과 대조해 요구 역량을 찾고, "자격요건/필수"·"우대" 제목 아래에 있는지로 필수/우대/미확인을 구분합니다. 저장 전에 결과를 확인할 수 있습니다.</p>
      <form id="jd-form" className="jd-form" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="jd-company">회사<input id="jd-company" maxLength={100} value={form.company} onChange={fset('company')} /></label>
        <label htmlFor="jd-title">공고 제목<input id="jd-title" maxLength={150} value={form.title} onChange={fset('title')} /></label>
        <label htmlFor="jd-url">공고 URL (선택, https)<input id="jd-url" type="url" placeholder="https://" value={form.url} onChange={fset('url')} /></label>
        <label htmlFor="jd-status">상태<select id="jd-status" value={form.status} onChange={fset('status')}><option value="active">활성</option><option value="closed">마감</option></select></label>
        <label htmlFor="jd-text" className="full">공고 본문<textarea id="jd-text" rows={7} value={form.text} onChange={fset('text')} placeholder={'자격요건\n- PostgreSQL 기반 서비스 개발 경험\n우대사항\n- RAG 파이프라인 구축 경험'} /></label>
        <div className="full row"><button type="button" className="btn" id="jd-analyze" onClick={analyze}>분석</button><span className="muted small" id="jd-msg" aria-live="polite">{msg}</span></div>
      </form>
      <div id="jd-preview">{draft ? (draft.matches.length ? <><div className="table-wrap"><table className="data"><thead><tr><th>포함</th><th>개념</th><th>요구 유형</th><th>근거 문장</th></tr></thead><tbody>{draft.matches.map((m, i) => <tr key={i}>
        <td><input type="checkbox" className="jd-inc" checked={m.include} onChange={(e) => editMatch(i, { include: e.target.checked })} aria-label="포함" /></td>
        <td>{KB.CON[m.concept_id].title_ko}<br /><small className="muted">일치: {m.alias}</small></td>
        <td><select className="jd-req" value={m.requirement_type} onChange={(e) => editMatch(i, { requirement_type: e.target.value })} aria-label="요구 유형">{Object.entries(REQ).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
        <td className="small">{m.evidence_text}</td></tr>)}</tbody></table></div><button type="button" className="btn" id="jd-save" onClick={save}>근거 저장</button></>
        : <p className="empty">매칭된 개념이 없습니다. 개념 별칭에 없는 기술이면 아직 지식 그래프에 없는 주제일 수 있습니다.</p>) : null}</div>
    </section>
    <section><h2>수집한 근거 <small>{postings.size}개 공고 · {s.evidence.length}개 매칭</small></h2>{postings.size ? <div className="table-wrap"><table className="data"><thead><tr><th>공고</th><th>상태</th><th>매칭 개념(요구 유형)</th><th>수집일</th><th /></tr></thead><tbody>
      {[...postings.entries()].map(([k, p]) => { const ev = s.evidence.filter((e) => e.dedup_key === k); return <tr key={k}>
        <td>{p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer">{p.company} · {p.title}</a> : `${p.company} · ${p.title}`}</td>
        <td><button type="button" className="btn small toggle-post" onClick={() => store.update((st) => { st.evidence.forEach((e) => { if (e.dedup_key === k) e.posting_status = e.posting_status === 'closed' ? 'active' : 'closed'; }); })}>{p.posting_status === 'closed' ? '마감' : '활성'}</button></td>
        <td>{ev.map((e) => <span key={e.id} className={`chip req-${e.requirement_type}`} title={e.evidence_text}>{KB.CON[e.concept_id]?.title_ko || e.concept_id} · {REQ[e.requirement_type]}</span>)}</td>
        <td className="mono small">{p.observed_at.slice(0, 10)}</td>
        <td><button type="button" className={`btn small ${armed === k ? 'danger' : 'ghost'} del-post`} onClick={() => { if (armed === k) { store.update((st) => { st.evidence = st.evidence.filter((e) => e.dedup_key !== k); }); setArmed(''); } else setArmed(k); }}>{armed === k ? '정말 삭제' : '삭제'}</button></td>
      </tr>; })}
    </tbody></table></div> : <p className="empty">아직 수집한 공고가 없습니다. 관심 공고 본문을 위 양식에 붙여넣으면 근거 문장과 함께 저장됩니다.</p>}</section>
  </>;
}

/* ---------- 설정: 학습 + 화면 ---------- */
function Settings() {
  const s = useLearning();
  const ui = usePrefs();
  const st = s.settings;
  const [msg, setMsg] = useState('');
  const upd = (fn) => { store.update((x) => fn(x.settings)); setMsg('학습 설정을 저장했습니다.'); };
  return <>
    <form id="prefs-form" className="prefs" onSubmit={(e) => e.preventDefault()}>
      <fieldset><legend>매일 읽기</legend>
        <label htmlFor="pf-tz">시간대<select id="pf-tz" value={st.timezone} onChange={(e) => upd((x) => { x.timezone = e.target.value; })}>{['Asia/Seoul', 'UTC', 'America/Los_Angeles', 'Europe/London'].map((z) => <option key={z}>{z}</option>)}</select></label>
        <label htmlFor="pf-f">기초 책 / 일<input id="pf-f" type="number" min="0" max="3" value={st.daily_foundation_count} onChange={(e) => upd((x) => { x.daily_foundation_count = Math.max(0, Math.min(3, Number(e.target.value) || 0)); })} /></label>
        <label htmlFor="pf-e">실무 책 / 일<input id="pf-e" type="number" min="0" max="3" value={st.daily_engineering_count} onChange={(e) => upd((x) => { x.daily_engineering_count = Math.max(0, Math.min(3, Number(e.target.value) || 0)); })} /></label>
        <label htmlFor="pf-lv">책 기본 단계<select id="pf-lv" value={st.reading_level} onChange={(e) => upd((x) => { x.reading_level = Number(e.target.value); })}>{[1, 2, 3].map((v) => <option key={v} value={v}>{v} {LEVEL_KO[v]}</option>)}</select></label>
        <label htmlFor="pf-rd">주간 복습 요일<select id="pf-rd" value={st.weekly_review_day} onChange={(e) => upd((x) => { x.weekly_review_day = Number(e.target.value); })}>{DAYS.map((d, i) => <option key={i} value={i}>{d}요일</option>)}</select></label>
      </fieldset>
      <p className="muted small" id="pf-msg" aria-live="polite">{msg}</p>
    </form>

    <section className="prefs display-prefs" aria-labelledby="disp-h">
      <h2 id="disp-h">화면</h2>
      <p className="muted small">화면 설정은 이 브라우저에만 저장되고 학습 기록과 함께 동기화되지 않습니다. 글꼴 파일은 고른 글꼴만 불러옵니다.</p>
      <div className="disp-row">
        <span className="disp-label">테마</span><Seg name="theme" legend="테마" value={ui.theme} options={THEMES} onChange={(v) => setPrefs({ theme: v })} />
      </div>
      <div className="disp-row">
        <span className="disp-label">글자 크기</span><Seg name="size" legend="글자 크기" value={ui.size} options={SIZES} onChange={(v) => setPrefs({ size: v })} />
      </div>
      <div className="disp-row">
        <span className="disp-label">본문 줄 간격</span><Seg name="leading" legend="본문 줄 간격" value={ui.leading} options={LEADINGS.map(([k, t]) => [k, t])} onChange={(v) => setPrefs({ leading: v })} />
      </div>
      <div className="disp-row">
        <span className="disp-label">홈 서재 보기</span><Seg name="shelfView" id="pf-shelf" legend="홈 서재 보기" value={ui.shelfView} options={SHELF_VIEWS} onChange={(v) => setPrefs({ shelfView: v })} />
      </div>
      <h3>글꼴</h3>
      <div className="font-roles">
        {FONT_ROLES.map((r) => <div key={r.key} className="font-role">
          <label htmlFor={`font-${r.key}`}><b>{r.label}</b> <span className="muted small">{r.hint}</span></label>
          <select id={`font-${r.key}`} value={ui.fonts[r.key]} onChange={(e) => setPrefs({ fonts: { [r.key]: e.target.value } })}>
            {Object.entries(r.list).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
          </select>
          <p className="small muted">{r.list[ui.fonts[r.key]]?.note}</p>
        </div>)}
      </div>
      <div className="font-preview" aria-label="글꼴 미리보기">
        <p className="fp-h">B-Tree는 왜 디스크에 강한가</p>
        <p className="fp-b">한 노드에 키를 수백 개 담아 트리 높이를 3~4로 낮추면, 원하는 값을 찾는 동안 디스크를 읽는 횟수가 그만큼 줄어든다.</p>
        <p className="fp-u">Foundations · 중급 · 12분 · 이해 완료</p>
        <p className="fp-m">SELECT * FROM t WHERE id = 0x1Il0O;</p>
      </div>
      <button type="button" className="btn ghost small" onClick={resetPrefs}>화면 설정 기본값으로</button>
    </section>
  </>;
}

/* ---------- 계정·백업·자동화 ---------- */
const RUN_KO = { success: '성공', partial: '부분 성공', failed: '실패', skipped: '건너뜀' };
function Runs() {
  const RUNS = KB.runs || [];
  if (!RUNS.length) return <p className="muted small">실행 기록: 아직 없음</p>;
  const name = (id) => (KB.ART[id] ? <a key={id} href={artHref(id)}>{KB.ART[id].title}</a> : id);
  return <div className="table-wrap"><table className="data"><caption>최근 실행 기록</caption><thead><tr><th>시작(UTC)</th><th>결과</th><th>공개</th><th>초안·건너뜀</th></tr></thead><tbody>
    {RUNS.slice(0, 10).map((r, i) => <tr key={i}><td className="mono small">{String(r.started_at || '').slice(0, 16).replace('T', ' ')}</td>
      <td><span className={`pill ${r.status === 'success' ? 'ok' : r.status === 'failed' ? 'warn' : 'ghost'}`}>{RUN_KO[r.status] || r.status}</span>{r.kind === 'review' ? <> <span className="chip">검수</span></> : r.kind === 'brief' ? <> <span className="chip">동향</span></> : null}</td>
      <td>{(r.created || []).length ? (r.created || []).map((id, k) => <span key={id}>{k ? ', ' : ''}{name(id)}</span>) : '—'}</td>
      <td className="small">{[...(r.drafts || []).map((d) => `${d}(초안)`), ...(r.skipped || []).map((x) => `${x.concept || ''}: ${x.reason || ''}`), ...(r.errors || []).map((e) => `오류: ${e}`)].join(' / ') || '—'}</td></tr>)}
  </tbody></table></div>;
}

function Account() {
  const s = useLearning();
  const srv = useServer();
  const [exp, setExp] = useState(null);
  const [copyLabel, setCopyLabel] = useState('클립보드 복사');
  const [imText, setImText] = useState('');
  const [preview, setPreview] = useState(null);
  const [armed, setArmed] = useState(false);
  const mode = store.mode;
  const modeText = { server: `학습 노트 서버(로그인 계정${srv?.email ? ` ${srv.email}` : ''}, 기기 간 동기화)${store.syncError ? ' — 최근 동기화 실패, 이 브라우저에는 저장됨' : ''}`, local: '이 브라우저(localStorage). 다른 기기·브라우저와 공유되지 않습니다', memory: '저장되지 않음(브라우저 저장소 차단). 새로고침하면 사라집니다. 아래 내보내기로 백업하세요' }[mode];
  const exportText = () => JSON.stringify(store.state, null, 2);
  const auto = KB.automation || {};
  const p = KB.profile;
  return <>
    <section className="prefs panel" id="prefs-ai"><h2>계정과 AI 피드백</h2>
      <div id="account-info" className="small">{!srv ? '확인 중…' : srv.ok ? <>
        <p>로그인: <b>{srv.email}</b> · <a href={logoutUrl()}>로그아웃</a></p>
        <p>AI 피드백: Cloudflare Workers AI{srv.model ? ` · ${srv.model}` : ''}{srv.dailyLimit ? ` · 오늘 ${Number(srv.usedToday) || 0}/${srv.dailyLimit}회 사용(한국 시간 오전 9시 초기화)` : ''}. 입력·응답은 저장되거나 모델 학습에 쓰이지 않습니다.</p>
        <p>학습 기록은 이 계정에 저장되어 다른 기기에서 같은 이메일로 로그인하면 이어집니다.</p></>
        : srv.login ? <>
          <p>책은 누구나 읽을 수 있고, <b>AI 피드백과 기기 간 동기화</b>는 로그인한 회원만 쓸 수 있습니다.</p>
          <p><a className="btn" href={loginUrl()}>로그인 / 가입</a></p>
          <p className="muted">이메일을 넣으면 일회용 코드가 오고, 그 코드로 로그인합니다(처음이면 그대로 가입). 로그인 전 기록은 이 브라우저에 있으며 로그인하면 계정으로 옮겨집니다.</p></>
          : <p>이 주소(GitHub Pages 등)에는 로그인 서버가 없습니다. 학습 기록은 이 브라우저에만 저장되고 AI 피드백은 쓸 수 없습니다.</p>}</div>
    </section>
    <section className="prefs panel"><h2>저장과 백업</h2>
      <p>현재 저장 위치: <b>{modeText}</b></p>
      <p className="muted small">학습 상태 {Object.keys(s.progress).length}건 · 공고 근거 {s.evidence.length}건 · 읽기 기록 {s.readLog.length}건. 콘텐츠가 갱신되어도 학습 상태는 책 ID로 연결되어 유지됩니다.</p>
      <div className="row">
        <button type="button" className="btn" id="ex-btn" onClick={() => setExp(exportText())}>내보내기(JSON)</button>
        <button type="button" className="btn" id="ex-copy" onClick={async () => { const t = exportText(); setExp(t); try { await navigator.clipboard.writeText(t); setCopyLabel('복사됨'); } catch { setCopyLabel('직접 선택해 복사하세요'); } }}>{copyLabel}</button>
        <button type="button" className="btn" id="ex-dl" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportText()], { type: 'application/json' })); a.download = `curio-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }}>파일로 저장</button>
      </div>
      {exp != null ? <><label htmlFor="ex-text" className="sr-only">내보낸 JSON</label><textarea id="ex-text" rows={5} readOnly value={exp} onFocus={(e) => e.target.select()} /></> : null}
      <h3>가져오기</h3>
      <label htmlFor="im-text">백업 JSON 붙여넣기</label><textarea id="im-text" rows={4} placeholder='{"v":1,"progress":{...}}' value={imText} onChange={(e) => setImText(e.target.value)} />
      <div className="row"><label className="inline" htmlFor="im-file">또는 파일 선택 <input id="im-file" type="file" accept="application/json,.json" onChange={async (e) => { const f = e.target.files[0]; if (f) setImText(await f.text()); }} /></label>
        <button type="button" className="btn" id="im-check" onClick={() => { try { setPreview({ clean: sanitizeState(JSON.parse(imText)) }); } catch { setPreview({ error: true }); } }}>확인</button></div>
      <div id="im-preview" aria-live="polite">{preview?.error ? <p className="bad">JSON 형식이 올바르지 않습니다. 내보내기로 만든 텍스트 전체를 붙여넣으세요.</p>
        : preview?.done ? <p className="ok">가져왔습니다.</p>
          : preview ? <><p>학습 상태 {Object.keys(preview.clean.progress).length}건, 공고 근거 {preview.clean.evidence.length}건, 읽기 기록 {preview.clean.readLog.length}건을 가져옵니다. 현재 기록은 이 내용으로 교체됩니다.</p><button type="button" className="btn" id="im-apply" onClick={() => { store.replace(preview.clean); setPreview({ done: true }); }}>가져오기 실행</button></> : null}</div>
      <h3>초기화</h3>
      <button type="button" className={`btn ${armed ? 'danger' : 'ghost'}`} id="reset-btn" onClick={() => { if (armed) { store.replace(emptyState()); setArmed(false); } else setArmed(true); }}>{armed ? '한 번 더 누르면 모두 지웁니다' : '모든 학습 기록 지우기'}</button>
    </section>
    <section className="prefs panel"><h2>책 자동 작성 {auto.status === 'connected' ? <span className="pill ok">연동됨</span> : <span className="pill warn">미연동</span>}</h2>
      {auto.status === 'connected' ? <p className="small">예약 실행: <b>{auto.schedule_text}</b> · 하루 {auto.per_run?.total ?? 1}편(이미 공개된 책의 빠진 선행 개념을 먼저 채움), 일요일은 새 책 대신 그 주 책을 다시 검산하는 검수 실행. 검증 게이트와 테스트를 통과한 것만 서재에 꽂고, 실패한 초안은 공개하지 않고 기록만 남깁니다.</p>
        : <p className="muted small">새 책을 작성·검증·배포하는 예약 실행이 연결되어 있지 않습니다.</p>}
      <Runs />
      <p className="small">프로젝트 프로필: {p?.verified_facts ? `확인된 사실 ${p.verified_facts}개(${p.projects.filter((x) => x.verified).map((x) => x.name).join(', ')})` : '아직 확인된 사실 없음'}.</p>
      <p className="muted small">콘텐츠 빌드 {String(KB.generatedAt).slice(0, 16).replace('T', ' ')} UTC · 공개 {KB.ARTICLES.length}편 · 비공개 초안 {KB.draftCount ?? 0}편</p>
    </section>
  </>;
}

export function Me({ tab }) {
  const t = ['gap', 'settings', 'account'].includes(tab) ? tab : '';
  return <div className="me-page">
    <PageHead title="나" />
    <Tabs label="내 정보" current={t} items={[['', '진행', '/me'], ['gap', 'Skill Gap', '/me/gap'], ['settings', '설정', '/me/settings'], ['account', '계정·백업', '/me/account']]} />
    {t === 'gap' ? <Gap /> : t === 'settings' ? <Settings /> : t === 'account' ? <Account /> : <Progress />}
  </div>;
}
