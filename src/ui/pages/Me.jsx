// 설정: 매일 읽기 · 화면 · 계정. (학습 기록 저장 구조 'ekb.state.v1'은 그대로 두고 화면만 정리했다)
import { useState } from 'react';
import { loginUrl, logoutUrl } from '../../server.js';
import { DAYS, LEVEL_KO } from '../data.js';
import { store, useLearning, useServer } from '../store-hook.js';
import { usePrefs, setPrefs, resetPrefs, FONT_ROLES, SIZES, LEADINGS, THEMES } from '../prefs.js';
import { PageHead, Seg } from '../components.jsx';

function Daily() {
  const st = useLearning().settings;
  const [msg, setMsg] = useState('');
  const upd = (fn) => { store.update((x) => fn(x.settings)); setMsg('저장했습니다.'); };
  const count = (k) => (e) => upd((x) => { x[k] = Math.max(0, Math.min(3, Number(e.target.value) || 0)); });
  return <form id="prefs-form" className="prefs" onSubmit={(e) => e.preventDefault()}>
    <fieldset><legend>매일 읽기</legend>
      <label htmlFor="pf-f">기초 책 / 일<input id="pf-f" type="number" min="0" max="3" value={st.daily_foundation_count} onChange={count('daily_foundation_count')} /></label>
      <label htmlFor="pf-e">실무 책 / 일<input id="pf-e" type="number" min="0" max="3" value={st.daily_engineering_count} onChange={count('daily_engineering_count')} /></label>
      <label htmlFor="pf-lv">책 기본 단계<select id="pf-lv" value={st.reading_level} onChange={(e) => upd((x) => { x.reading_level = Number(e.target.value); })}>{[1, 2, 3].map((v) => <option key={v} value={v}>{v} {LEVEL_KO[v]}</option>)}</select></label>
      <label htmlFor="pf-rd">주간 복습 요일<select id="pf-rd" value={st.weekly_review_day} onChange={(e) => upd((x) => { x.weekly_review_day = Number(e.target.value); })}>{DAYS.map((d, i) => <option key={i} value={i}>{d}요일</option>)}</select></label>
    </fieldset>
    <p className="muted small" id="pf-msg" aria-live="polite">{msg}</p>
  </form>;
}

function Display() {
  const ui = usePrefs();
  return <section className="prefs display-prefs" aria-labelledby="disp-h">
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
        : <p>이 주소(GitHub Pages 등)에는 로그인 서버가 없습니다. 학습 기록은 이 브라우저에만 저장되고 AI 피드백은 쓸 수 없습니다.</p>}</div>
  </section>;
}

export function Me() {
  return <div className="me-page">
    <PageHead title="설정" />
    <Account />
    <Daily />
    <Display />
  </div>;
}
