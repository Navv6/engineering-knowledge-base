// 화면 설정(테마·글꼴·글자 크기). 학습 기록(ekb.state.v1)과 별도로 이 브라우저에만 저장한다.
// 글꼴 파일은 고른 글꼴만 불러온다(npm 패키지에서 빌드에 포함된 자체 호스팅 파일, 외부 CDN 없음).
import { useSyncExternalStore } from 'react';

const KEY = 'curio.ui.v1';
const SANS_FALLBACK = '"Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';

/** 고를 수 있는 글꼴. load()는 해당 글꼴 CSS를 한 번만 불러온다. */
export const FONTS = {
  system: { label: '시스템 기본', note: '기기 기본 글꼴(macOS·iOS: Apple SD Gothic Neo, Windows: 맑은 고딕, Android: Noto Sans)', stack: 'var(--font-system)' },
  pretendard: { label: 'Pretendard', note: '화면용 산세리프. 자간이 고르고 숫자·영문이 또렷함', stack: `"Pretendard Variable", Pretendard, ${SANS_FALLBACK}`, load: () => import('pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css') },
  noto: { label: 'Noto Sans KR', note: '본고딕. 획이 균일해 긴 글에 무난함', stack: `"Noto Sans KR", ${SANS_FALLBACK}`, load: () => Promise.all([import('@fontsource/noto-sans-kr/400.css'), import('@fontsource/noto-sans-kr/600.css')]) },
  plex: { label: 'IBM Plex Sans KR', note: '기술 문서 느낌의 산세리프. 영문 코드·용어와 잘 어울림', stack: `"IBM Plex Sans KR", ${SANS_FALLBACK}`, load: () => Promise.all([import('@fontsource/ibm-plex-sans-kr/400.css'), import('@fontsource/ibm-plex-sans-kr/600.css')]) },
  nanum: { label: '나눔고딕', note: '획이 넓어 작은 크기에서도 잘 보임', stack: `"Nanum Gothic", ${SANS_FALLBACK}`, load: () => Promise.all([import('@fontsource/nanum-gothic/400.css'), import('@fontsource/nanum-gothic/700.css')]) },
  serif: { label: 'Noto Serif KR', note: '본명조. 종이책처럼 천천히 읽을 때', stack: '"Noto Serif KR", "AppleMyungjo", Batang, Georgia, serif', load: () => Promise.all([import('@fontsource/noto-serif-kr/400.css'), import('@fontsource/noto-serif-kr/600.css')]) },
};
export const MONO_FONTS = {
  system: { label: '시스템 고정폭', note: 'SF Mono·Menlo·Consolas', stack: 'var(--font-system-mono)' },
  jetbrains: { label: 'JetBrains Mono', note: '0/O, 1/l 구분이 분명한 코드 글꼴', stack: '"JetBrains Mono", var(--font-system-mono)', load: () => Promise.all([import('@fontsource/jetbrains-mono/400.css'), import('@fontsource/jetbrains-mono/600.css')]) },
};

/** 글꼴을 바꿀 수 있는 자리 */
export const FONT_ROLES = [
  { key: 'heading', label: '제목', hint: '페이지·글 제목, 절 제목', css: '--font-heading', list: FONTS },
  { key: 'body', label: '본문 설명', hint: '설명집 본문, 정답 해설', css: '--font-body', list: FONTS },
  { key: 'ui', label: '메뉴·부가 정보', hint: '메뉴, 버튼, 칩, 표, 캡션', css: '--font-ui', list: FONTS },
  { key: 'mono', label: '코드·수치', hint: '코드, ID, 수치 읽기 값', css: '--font-mono', list: MONO_FONTS },
];

export const SIZES = [['s', '작게'], ['m', '보통'], ['l', '크게'], ['xl', '아주 크게']];
export const LEADINGS = [['compact', '촘촘', 1.65], ['normal', '보통', 1.8], ['relaxed', '넉넉', 1.95]];
export const THEMES = [['system', '시스템'], ['light', '밝게'], ['dark', '어둡게']];
/** 홈 서재 보기 방식(같은 데이터, 다른 그림) */
export const SHELF_VIEWS = [['waffle', '점 격자'], ['bars', '진도 막대'], ['tiles', '면적 타일'], ['rings', '진도 링']];

const DEFAULT = { theme: 'system', size: 'm', leading: 'normal', shelfView: 'waffle', fonts: { heading: 'system', body: 'system', ui: 'system', mono: 'system' } };

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const fonts = { ...DEFAULT.fonts };
    for (const r of FONT_ROLES) if (raw.fonts && r.list[raw.fonts[r.key]]) fonts[r.key] = raw.fonts[r.key];
    return {
      theme: THEMES.some(([k]) => k === raw.theme) ? raw.theme : DEFAULT.theme,
      size: SIZES.some(([k]) => k === raw.size) ? raw.size : DEFAULT.size,
      leading: LEADINGS.some(([k]) => k === raw.leading) ? raw.leading : DEFAULT.leading,
      shelfView: SHELF_VIEWS.some(([k]) => k === raw.shelfView) ? raw.shelfView : DEFAULT.shelfView,
      fonts,
    };
  } catch { return { ...DEFAULT, fonts: { ...DEFAULT.fonts } }; }
}

let prefs = read();
const listeners = new Set();
const loaded = new Set();

export function applyPrefs(p = prefs) {
  const root = document.documentElement;
  if (p.theme === 'system') delete root.dataset.theme; else root.dataset.theme = p.theme;
  if (p.size === 'm') delete root.dataset.size; else root.dataset.size = p.size;
  root.style.setProperty('--body-leading', String(LEADINGS.find(([k]) => k === p.leading)?.[2] ?? 1.8));
  for (const r of FONT_ROLES) {
    const f = r.list[p.fonts[r.key]] || r.list.system;
    root.style.setProperty(r.css, f.stack);
    const id = `${r.key === 'mono' ? 'm' : 's'}:${p.fonts[r.key]}`;
    if (f.load && !loaded.has(id)) { loaded.add(id); f.load().catch((e) => { loaded.delete(id); console.warn('[curio] 글꼴을 불러오지 못해 대체 글꼴로 표시합니다', e); }); }
  }
}

export function setPrefs(patch) {
  prefs = { ...prefs, ...patch, fonts: { ...prefs.fonts, ...(patch.fonts || {}) } };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* 저장소 차단: 이번 방문 동안만 적용 */ }
  applyPrefs();
  listeners.forEach((f) => f());
}
export function resetPrefs() { setPrefs({ ...DEFAULT, fonts: { ...DEFAULT.fonts } }); }
export function usePrefs() {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => prefs);
}
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
