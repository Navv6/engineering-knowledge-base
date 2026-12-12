import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { useRoute, href } from './router.js';
import { store, useServer, useStoreVersion } from './store-hook.js';
import { loginUrl } from '../server.js';
import { KB } from './data.js';
import { Palette } from './Palette.jsx';
import { Home } from './pages/Home.jsx';
import { Library } from './pages/Library.jsx';
import { Article } from './pages/Article.jsx';
import { Review } from './pages/Review.jsx';
import { Me } from './pages/Me.jsx';
import { MapPage, FieldPage } from './pages/Map.jsx';
import { NewsPage } from './News.jsx';

const NAV = [
  ['home', '오늘', '/', 'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z'],
  ['library', '서재', '/library', 'M5 4h3v16H5zM10 4h3v16h-3zM15.5 4.6l2.9-.8 4.2 15.4-2.9.8z'],
  ['map', '지도', '/map', 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14'],
  ['review', '복습', '/review', 'M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4M12 8v4l3 2'],
  ['me', '설정', '/me', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-2.8-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.8H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.8-1.2V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 2.8 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.8H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'],
];
const Icon = ({ d }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

/** 로고: 파비콘(public/favicon.svg)과 같은 그림, 같은 색. 테마와 관계없이 고정 */
export function BrandMark({ size = 30 }) {
  return <svg className="brand-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" fill="#1d3fd8" />
    <g transform="translate(4.8 4.8) scale(.85)">
      <rect x="14" y="14" width="10" height="38" rx="2" fill="#fff" />
      <rect x="27" y="18" width="10" height="34" rx="2" fill="#fff" opacity=".8" />
      <rect x="40" y="12" width="10" height="40" rx="2" fill="#fff" transform="rotate(8 45 32)" />
      <path d="M30 10v16l3-3 3 3V10z" fill="#d0342c" />
    </g>
  </svg>;
}

const TITLES = { home: '오늘', news: '소식', library: '서재', map: '지도', field: '분야', review: '복습', me: '설정' };

function StorageBadge() {
  useStoreVersion();
  const srv = useServer();
  const m = store.mode;
  const err = m === 'server' && store.syncError;
  const text = { server: err ? '동기화 실패' : '계정에 저장', local: '이 브라우저에 저장', memory: '저장 안 됨' }[m] || '확인 중';
  const title = m === 'memory' ? '브라우저 저장소를 쓸 수 없어 새로고침하면 기록이 사라집니다. 나 → 계정·백업에서 내보내기로 백업하세요.'
    : err ? `서버 저장 실패(${store.syncError}). 이 브라우저에는 저장했습니다. 로그인이 만료되었으면 다시 로그인하세요.`
      : m === 'local' && srv?.login ? '로그인하면 기기 간 동기화됩니다.' : '';
  return <a href={href('/me')} id="store-badge" className={`store-badge ${err ? 'memory' : m}`} title={title}>{text}</a>;
}
function AccountLink() {
  const srv = useServer();
  if (srv?.ok) return <a id="account-link" className="account-link" href={href('/me')} title="계정·AI 사용량">{srv.email || '내 계정'}</a>;
  if (srv?.login) return <a id="account-link" className="account-link" href={loginUrl()} title="AI 피드백과 기기 간 동기화는 로그인 후 사용">로그인 / 가입</a>;
  return null;
}

export function App() {
  const route = useRoute();
  const [palette, setPalette] = useState(false);
  const mainRef = useRef(null);
  const first = useRef(true);
  const page = route.page === 'a' ? 'article' : route.page;
  const navKey = page === 'article' ? 'library' : page === 'field' ? 'map' : page === 'news' ? 'home' : page;

  useEffect(() => {
    if (page !== 'article') document.title = `${TITLES[page] || '오늘'} · Curio`;
    if (first.current) { first.current = false; return; }
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [route.path]);

  useEffect(() => {
    const onKey = (e) => {
      const typing = /input|textarea|select/i.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setPalette((v) => !v); }
      else if (e.key === '/' && !typing) { e.preventDefault(); setPalette(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  let view;
  if (page === 'article') view = <Article key={route.parts[1]} id={route.parts[1]} />;
  else if (page === 'library') view = <Library tab={route.sub} query={route.query} />;
  else if (page === 'map') view = <MapPage mode={route.sub} />;
  else if (page === 'field') view = <FieldPage d={route.sub} />;
  else if (page === 'review') view = <Review tab={route.sub} />;
  else if (page === 'me') view = <Me />;
  else if (page === 'news') view = <NewsPage />;
  else view = <Home />;

  return <>
    <button type="button" className="skip" onClick={() => mainRef.current?.focus()}>본문으로 건너뛰기</button>
    <header className="topbar">
      <div className="topbar-in">
        <a className="brand" href={href('/')}>
          <BrandMark />
          <span className="brand-text"><b>Curio</b><span>탐구의 서재</span></span>
        </a>
        <nav className="nav" aria-label="주 메뉴">
          {NAV.map(([k, t, to]) => <a key={k} href={href(to)} aria-current={navKey === k ? 'page' : undefined}>{t}</a>)}
        </nav>
        <div className="top-tools">
          <button type="button" className="search-btn" onClick={() => setPalette(true)} aria-label="검색 및 이동 (/ 또는 Ctrl+K)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <span className="search-label">검색</span><kbd>/</kbd>
          </button>
          <div id="topbar-slot" className="topbar-slot" />
          <StorageBadge />
          <AccountLink />
        </div>
      </div>
    </header>
    <main id="main" ref={mainRef} tabIndex={-1} className={`main page-${page}`}>
      <div className="container">{view}</div>
    </main>
    <footer className="foot"><div className="container small muted"><span className="slogan">호기심에서 이해로, 이해에서 통찰로.</span> Curio · 탐구의 서재 — 공개 글 {KB.ARTICLES.length}편 · 콘텐츠 빌드 {String(KB.generatedAt).slice(0, 10)}</div></footer>
    <nav className="tabbar" aria-label="주 메뉴(하단)">
      {NAV.map(([k, t, to, d]) => <a key={k} href={href(to)} aria-current={navKey === k ? 'page' : undefined}><Icon d={d} /><span>{t}</span></a>)}
    </nav>
    {palette ? <Palette onClose={() => setPalette(false)} /> : null}
  </>;
}
