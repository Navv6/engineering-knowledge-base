// Curio 진입점: 화면 설정 적용 → 콘텐츠 색인 불러오기 → 앱 그리기 → (있으면) 학습 노트 서버 연결
import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import './tokens.css';
import './content.css';
import './app.css';
import { applyPrefs } from './prefs.js';
import { loadIndex, KB } from './data.js';
import { normalizeLegacy } from './router.js';
import { store, connectRemote } from './store-hook.js';
import { App } from './App.jsx';

applyPrefs();
normalizeLegacy();
const root = createRoot(document.getElementById('root'));

loadIndex().then(() => {
  root.render(<App />);
  connectRemote().catch(() => {});
  // 페이지를 떠날 때 기다리던 저장을 바로 보낸다(서버 모드는 쓰기를 2.5초 묶음)
  window.addEventListener('pagehide', () => store.flush());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') store.flush(); });
  window.__ekb = { store, KB, DEPTH: KB.DEPTH }; // 테스트·디버깅용
}).catch((e) => {
  console.error(e);
  root.render(<div className="boot-error" role="alert"><h1>Curio를 불러오지 못했습니다</h1><p>{String(e.message || e)}</p><p>네트워크 연결을 확인하고 새로고침해 주세요.</p></div>);
});
