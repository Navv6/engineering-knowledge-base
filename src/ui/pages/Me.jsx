// 설정: 매일 읽기 · 화면 · 계정. (학습 기록 저장 구조 'ekb.state.v1'은 그대로 두고 화면만 정리했다)
import { useState } from 'react';
import { loginUrl, logoutUrl } from '../../server.js';
import { LEVEL_KO } from '../data.js';
import { mergeStates } from '../../store.js';
import { store, useLearning, useServer } from '../store-hook.js';
import { usePrefs, setPrefs, resetPrefs, FONT_ROLES, SIZES, LEADINGS, THEMES } from '../prefs.js';
import { PageHead, Seg } from '../components.jsx';

function Daily() {
  const st = useLearning().settings;
  const [msg, setMsg] = useState('');
  const upd = (fn) => { store.update((x) => fn(x.settings)); setMsg('저장했습니다.'); };
  const count = (k) => (e) => upd((x) => { x[k] = Math.max(0, Math.min(3, Number(e.target.value) || 0)); });
  return <form id="prefs-form" className="prefs panel" onSubmit={(e) => e.preventDefault()}>
    <h2 id="daily-h">매일 읽기</h2>
    <fieldset className="plain" aria-labelledby="daily-h">
      <label htmlFor="pf-f">기초 책 / 일<input id="pf-f" type="number" min="0" max="3" value={st.daily_foundation_count} onChange={count('daily_foundation_count')} /></label>
      <label htmlFor="pf-e">실무 책 / 일<input id="pf-e" type="number" min="0" max="3" value={st.daily_engineering_count} onChange={count('daily_engineering_count')} /></label>
      <label htmlFor="pf-lv">책 기본 단계<select id="pf-lv" value={st.reading_level} onChange={(e) => upd((x) => { x.reading_level = Number(e.target.value); })}>{[1, 2, 3].map((v) => <option key={v} value={v}>{v} {LEVEL_KO[v]}</option>)}</select></label>
    </fieldset>
    <p className="muted small" id="pf-msg" aria-live="polite">{msg}</p>
  </form>;
}

function Display() {
  const ui = usePrefs();
  return <section className="prefs panel display-prefs" aria-labelledby="disp-h">
    <h2 id="disp-h">화면</h2>
    <p className="muted small">화면 설정은 이 브라우저에만 저장됩니다. 글꼴 파일은 고른 글꼴만 불러옵니다.</p>
    <div className="disp-row"><span className="disp-label">테마</span><Seg name="theme" legend="테마" value={ui.theme} options={THEMES} onChange={(v) => setPrefs({ theme: v })} /></div>
    <div className="disp-row"><span className="disp-label">글자 크기</span><Seg name="size" legend="글자 크기" value={ui.size} options={SIZES} onChange={(v) => setPrefs({ size: v })} /></div>
    <div className="disp-row"><span className="disp-label">본문 줄 간격</span><Seg name="leading" legend="본문 줄 간격" value={ui.leading} options={LEADINGS.map(([k, t]) => [k, t])} onChange={(v) => setPrefs({ leading: v })} /></div>
    <div className="font-roles">
      {FONT_ROLES.map((r) => <div key={r.key} className="font-role">
        <label htmlFor={`font-${r.key}`}><b>{r.label} 글꼴</b> <span className="muted small">{r.hint}</span></label>
        <select id={`font-${r.key}`} value={ui.fonts[r.key]} onChange={(e) => setPrefs({ fonts: { [r.key]: e.target.value } })}>
          {Object.entries(r.list).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
        </select>
        <p className="small muted">{r.list[ui.fonts[r.key]]?.note}</p>
      </div>)}
    </div>
    <div className="font-preview" aria-label="글꼴 미리보기">
      <p className="fp-h">B-Tree는 왜 디스크에 강한가</p>
      <p className="fp-b">한 노드에 키를 수백 개 담아 트리 높이를 3~4로 낮추면, 원하는 값을 찾는 동안 디스크를 읽는 횟수가 그만큼 줄어든다.</p>
      <p className="fp-m">SELECT * FROM t WHERE id = 0x1Il0O;</p>
    </div>
    <button type="button" className="btn ghost small" onClick={resetPrefs}>화면 설정 기본값으로</button>
  </section>;
}

function Account() {
  const srv = useServer();
  return <section className="prefs panel" id="prefs-ai"><h2>계정</h2>
    <div id="account-info" className="small">{!srv ? '확인 중…' : srv.ok ? <>
      <p>로그인: <b>{srv.email}</b> · <a href={logoutUrl()}>로그아웃</a></p>
      <p>AI 피드백: Cloudflare Workers AI{srv.model ? ` · ${srv.model}` : ''}{srv.dailyLimit ? ` · 오늘 ${Number(srv.usedToday) || 0}/${srv.dailyLimit}회 사용(한국 시간 오전 9시 초기화)` : ''}. 입력·응답은 저장되거나 모델 학습에 쓰이지 않습니다.</p>
      <p>학습 기록은 이 계정에 저장되어 다른 기기에서 같은 이메일로 로그인하면 이어집니다.</p></>
      : srv.login ? <>
        <p>책은 누구나 읽을 수 있고, <b>AI 피드백과 기기 간 동기화</b>는 로그인한 회원만 쓸 수 있습니다.</p>
        <p><a className="btn" href={loginUrl()}>로그인 / 가입</a></p>
        <p className="muted">이메일을 넣으면 일회용 코드가 오고, 그 코드로 로그인합니다(처음이면 그대로 가입). 로그인 전 기록은 이 브라우저에 있으며 로그인하면 계정으로 옮겨집니다.</p></>
        : <p>지금은 로그인 없이 쓰는 상태입니다. 학습 기록은 이 브라우저에만 저장되며, 브라우저 데이터를 지우면 함께 사라집니다. AI 피드백은 쓸 수 없습니다.</p>}</div>
  </section>;
}

/** 학습 기록 보관: 파일로 저장하고, 다른 브라우저나 기록을 지운 뒤에 불러와 합친다. 파일은 이 기기 안에서만 다룬다 */
function Records() {
  const s = useLearning();
  const [msg, setMsg] = useState('');
  const n = Object.values(s.progress).filter((p) => p.last_read_at || p.status !== 'unread').length;
  const written = Object.values(s.progress).filter((p) => p.notes || p.explanation).length;
  const save = () => {
    const day = new Date().toLocaleDateString('sv-SE');
    const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'curio', v: 1, exported_at: new Date().toISOString(), state: store.state }, null, 1)], { type: 'application/json' }));
    const el = Object.assign(document.createElement('a'), { href: url, download: `curio-record-${day}.json` });
    el.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg('파일로 저장했습니다. 메모가 들어 있으니 안전한 곳에 두세요.');
  };
  const load = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try {
      if (f.size > 5_000_000) throw new Error('size');
      const d = JSON.parse(await f.text());
      if (d?.app !== 'curio' || !d.state || typeof d.state.progress !== 'object') throw new Error('format');
      const before = Object.keys(store.state.progress).length;
      store.replace(mergeStates(store.state, d.state));
      const added = Object.keys(store.state.progress).length - before;
      setMsg(`불러와 합쳤습니다. 새로 더한 글 기록 ${added}편, 겹치는 글은 더 최근 기록을 남겼습니다.`);
    } catch { setMsg('Curio 학습 기록 파일이 아니어서 불러오지 않았습니다. 지금 기록은 그대로입니다.'); }
  };
  return <section className="prefs panel" id="prefs-rec" aria-labelledby="rec-h"><h2 id="rec-h">학습 기록 보관</h2>
    <p className="small">읽은 글 {n}편, 문항 {Object.keys(s.cards || {}).length}개, 노트를 쓴 글 {written}편. 파일로 저장해 두면 브라우저 데이터를 지워도 되살릴 수 있습니다.</p>
    <div className="rec-act"><button type="button" className="btn" id="rec-save" onClick={save}>파일로 저장</button>
      <label className="btn ghost">파일에서 불러오기<input type="file" id="rec-load" className="sr-only" accept="application/json,.json" onChange={load} /></label></div>
    <p className="muted small" id="rec-msg" role="status">{msg}</p>
  </section>;
}

export function Me() {
  return <div className="me-page">
    <PageHead title="설정" />
    <Account />
    <Records />
    <Daily />
    <Display />
  </div>;
}
