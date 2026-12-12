// 해시 라우터: 정적 호스팅(GitHub Pages·Worker 정적 파일)에서 새로고침해도 404가 나지 않는다.
//  새 주소: #/  #/ask[/ID]  #/news[/ID]  #/library[/tab]  #/map[/mode]  #/field/DISC  #/review[/tab]  #/me  #/a/ID
//  예전 주소(#a-ID, #today, #foundations …)는 새 주소로 바꿔 준다.
import { useSyncExternalStore } from 'react';

const LEGACY = {
  today: '/', library: '/library', foundations: '/library/foundations', engineering: '/library/engineering', trends: '/library/trends', domain: '/library/domain',
  explore: '/map/concepts', map: '/map', review: '/review', interview: '/review/questions', gap: '/me', prefs: '/me',
};

export function parseHash(hash = location.hash) {
  let h = decodeURIComponent(hash.replace(/^#/, ''));
  if (!h.startsWith('/')) {
    if (h.startsWith('a-')) h = `/a/${h.slice(2)}`;
    else h = LEGACY[h] ?? '/';
  }
  const [path, query = ''] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  return { path, parts, page: parts[0] || 'home', sub: parts[1] || '', query: new URLSearchParams(query) };
}

/** 예전 주소로 들어오면 주소창을 새 형식으로 바꾼다(기록은 늘리지 않음) */
export function normalizeLegacy() {
  const raw = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (raw && !raw.startsWith('/')) history.replaceState(null, '', `#${parseHash().path}`);
}

let current = parseHash();
const listeners = new Set();
window.addEventListener('hashchange', () => { normalizeLegacy(); current = parseHash(); listeners.forEach((f) => f()); });
export function useRoute() {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => current);
}
export const href = (path) => `#${path}`;
export function navigate(path, { replace = false } = {}) {
  if (replace) { history.replaceState(null, '', `#${path}`); current = parseHash(); listeners.forEach((f) => f()); }
  else location.hash = path;
}

/** 화면 전환 효과(View Transitions) 안에서 쓰는 동기 이동: hashchange를 기다리지 않고 바로 다시 그린다 */
export function navigateNow(path) {
  history.pushState(null, '', `#${path}`);
  current = parseHash();
  listeners.forEach((f) => f());
}
