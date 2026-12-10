// C03 DiagramRenderer / C04(2D) 좌표 도우미. 모든 텍스트는 textContent로 넣는다(콘텐츠 문자열을 HTML로 해석하지 않음).
// 색은 CSS 변수(var(--…))를 직접 참조하므로 다크/라이트 전환 시 다시 그릴 필요가 없다.
const SVG_NS = 'http://www.w3.org/2000/svg';

export function svgEl(tag, attrs = {}, parent = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null && v !== false) el.setAttribute(k, typeof v === 'number' ? +v.toFixed(2) : v);
  if (parent) parent.append(el);
  return el;
}
export function svgText(parent, x, y, text, attrs = {}) {
  const t = svgEl('text', { x, y, class: 'ivz-t', ...attrs }, parent);
  t.textContent = text;
  return t;
}
/** 화살표 머리 marker를 인스턴스마다 고유 ID로 만든다(여러 블록이 한 페이지에 있어도 충돌 없음). */
export function svgArrowDefs(svg, uid) {
  const defs = svgEl('defs', {}, svg);
  const ids = {};
  for (const tone of ['ink', 'accent', 'warn', 'bad', 'ok', 'muted']) {
    const id = `${uid}-ah-${tone}`;
    const m = svgEl('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
    svgEl('path', { d: 'M0,0 L10,5 L0,10 z', fill: `var(--${tone === 'ink' ? 'ink' : tone})` }, m);
    ids[tone] = `url(#${id})`;
  }
  return ids;
}
export function svgArrow(parent, x1, y1, x2, y2, heads, tone = 'ink', width = 2, both = false) {
  if (Math.hypot(x2 - x1, y2 - y1) < 0.5) return null;
  return svgEl('line', { x1, y1, x2, y2, stroke: `var(--${tone})`, 'stroke-width': width, 'marker-end': heads[tone], 'marker-start': both ? heads[tone] : null }, parent);
}
/** 치수선: 양쪽 화살표 + 가운데 라벨 */
export function svgDim(parent, x1, y1, x2, y2, label, heads, tone = 'muted') {
  svgArrow(parent, x1, y1, x2, y2, heads, tone, 1.2, true);
  const horiz = Math.abs(y2 - y1) < Math.abs(x2 - x1);
  svgText(parent, (x1 + x2) / 2 + (horiz ? 0 : 6), (y1 + y2) / 2 + (horiz ? -5 : 4), label, { 'text-anchor': horiz ? 'middle' : 'start', class: 'ivz-t ivz-dim' });
}
export function linScale(d0, d1, r0, r1) {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  return (x) => r0 + (x - d0) * k;
}
/** 보기 좋은 눈금(1·2·5 × 10ⁿ) */
export function niceTicks(lo, hi, count = 5) {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) || p * 10;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toPrecision(12));
  return out;
}
