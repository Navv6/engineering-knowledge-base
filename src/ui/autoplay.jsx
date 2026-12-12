// 배너·카드뉴스 자동 넘김(3초). 마우스를 올리거나 키보드 초점이 들어오면 멈추고,
// 정지 버튼으로 끌 수 있다(WCAG 2.2.2). 움직임 줄이기 설정이면 꺼진 채로 시작한다.
import { useEffect, useRef, useState } from 'react';

export const AUTOPLAY_MS = 3000;
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useAutoplay(advance, { ms = AUTOPLAY_MS, enabled = true } = {}) {
  const [paused, setPaused] = useState(reduceMotion);
  const [hold, setHold] = useState(false);
  const fn = useRef(advance);
  fn.current = advance;
  useEffect(() => {
    if (!enabled || paused || hold) return undefined;
    const t = setInterval(() => { if (!document.hidden) fn.current(); }, ms);
    return () => clearInterval(t);
  }, [enabled, paused, hold, ms]);
  const holdProps = {
    onMouseEnter: () => setHold(true),
    onMouseLeave: () => setHold(false),
    onFocus: () => setHold(true),
    onBlur: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHold(false); },
  };
  return { playing: enabled && !paused, paused, toggle: () => setPaused((p) => !p), holdProps };
}

/** 재생/정지 버튼 */
export function PlayToggle({ ap, className = '' }) {
  return <button type="button" className={`ap-toggle ${className}`} aria-pressed={!ap.paused} onClick={ap.toggle}>
    <span aria-hidden="true">{ap.paused ? '▶' : '❚❚'}</span><span className="sr-only">{ap.paused ? '자동 넘김 켜기' : '자동 넘김 멈추기'}</span>
  </button>;
}
