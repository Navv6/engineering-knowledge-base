// 전문 시각화 유형 렌더러(enabled). 각 렌더러는 모델 출력만 사용해 그림을 그린다(그림용 별도 계산 금지).
// 과장 배율은 인스턴스 생성 시 슬라이더 범위 꼭짓점에서 계산한 최댓값으로 고정한다 →
// 같은 블록 안에서는 그림 크기 변화가 실제 값 변화에 비례한다. 과장 배율은 그림에 표시한다.
import { svgEl, svgText, svgArrow, svgDim, linScale, niceTicks } from './svg.js';
import { formatValue } from './models.js';

const VB = { w: 440, h: 230 };
const unitTxt = (x, u, d = 4) => `${formatValue(x, d)}${u ? ` ${u}` : ''}`;
const clampNum = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export const RENDERERS = {
  /* 인장: 벽 — 봉 — 하중 화살표. 늘어난 길이는 과장 배율로 표시 */
  'material-deformation': {
    setup(ctx) {
      const maxDelta = ctx.cornerMax((v, o) => o.deltaMm);
      const maxL = ctx.cornerMax((v) => v.lengthMm);
      const maxA = ctx.cornerMax((v) => v.areaMm2);
      return { pxPerMm: 230 / maxL, exaggerate: maxDelta > 0 ? 70 / maxDelta : 1, maxA, maxF: Math.max(1e-9, ctx.cornerMax((v) => v.force)) };
    },
    draw(g, { values: v, outputs: o, s, heads }) {
      const x0 = 40, cy = 110;
      const L = v.lengthMm * s.pxPerMm, dL = o.deltaMm * s.exaggerate;
      const th = clampNum(8 + 30 * Math.sqrt(v.areaMm2 / s.maxA), 8, 40);
      svgEl('rect', { x: x0 - 14, y: cy - 50, width: 14, height: 100, fill: 'var(--surface-2)', stroke: 'var(--muted)' }, g);
      for (let i = 0; i < 6; i++) svgEl('line', { x1: x0 - 14, y1: cy - 44 + i * 18, x2: x0 - 4, y2: cy - 54 + i * 18, stroke: 'var(--muted)' }, g);
      svgEl('rect', { x: x0, y: cy - th / 2, width: L, height: th, fill: 'none', stroke: 'var(--muted)', 'stroke-dasharray': '4 3' }, g);
      svgEl('rect', { x: x0, y: cy - th / 2, width: L + dL, height: th, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.5, 'data-role': 'bar' }, g);
      const fLen = v.force > 0 ? 24 + 36 * Math.min(1, v.force / s.maxF) : 0;
      if (fLen) svgArrow(g, x0 + L + dL + 2, cy, x0 + L + dL + 2 + fLen, cy, heads, 'bad', 2.5);
      svgText(g, x0 + L + dL + 6, cy - th / 2 - 8, `F = ${unitTxt(v.force, 'N')}`, { class: 'ivz-t ivz-strong' });
      svgDim(g, x0, cy + th / 2 + 18, x0 + L, cy + th / 2 + 18, `L = ${unitTxt(v.lengthMm, 'mm')}`, heads);
      if (dL > 3) svgDim(g, x0 + L, cy + th / 2 + 40, x0 + L + dL, cy + th / 2 + 40, `ΔL`, heads, 'accent');
      svgText(g, 12, 22, `σ = ${unitTxt(o.stressMPa, 'MPa')} · ΔL = ${unitTxt(o.deltaMm, 'mm', 5)}`, { class: 'ivz-t ivz-strong' });
      svgText(g, 12, VB.h - 10, dL < 1 ? `현재 ΔL은 그림에서 1 px 미만(배율 ×${formatValue(s.exaggerate, 3)}): 실제로 매우 작다` : `그림의 ΔL은 ×${formatValue(s.exaggerate, 3)} 과장(점선 = 원래 길이)`, { class: 'ivz-t ivz-note' });
      return `봉 길이 ${unitTxt(v.lengthMm, 'mm')}, 하중 ${unitTxt(v.force, 'N')}에서 응력 ${unitTxt(o.stressMPa, 'MPa')}, 늘어난 길이 ${unitTxt(o.deltaMm, 'mm', 5)}`;
    },
  },

  /* 스프링: 벽 — 지그재그 스프링 — 블록 ← 하중 */
  'spring-mass-simulator': {
    setup(ctx) {
      const maxL0 = ctx.cornerMax((v) => v.freeLengthMm);
      return { pxPerMm: 280 / maxL0, maxF: ctx.cornerMax((v) => v.force) };
    },
    draw(g, { values: v, outputs: o, s, heads }) {
      const x0 = 40, cy = 120, L0 = v.freeLengthMm * s.pxPerMm;
      const Lnow = Math.max(6, o.lengthMm * s.pxPerMm);
      svgEl('rect', { x: x0 - 14, y: cy - 45, width: 14, height: 90, fill: 'var(--surface-2)', stroke: 'var(--muted)' }, g);
      svgEl('rect', { x: x0 + L0, y: cy - 22, width: 44, height: 44, fill: 'none', stroke: 'var(--muted)', 'stroke-dasharray': '4 3' }, g);
      const coils = 9, amp = 16;
      let d = `M${x0},${cy}`;
      for (let i = 1; i <= coils * 2; i++) d += ` L${x0 + (Lnow * i) / (coils * 2 + 1)},${cy + (i % 2 ? -amp : amp)}`;
      d += ` L${x0 + Lnow},${cy}`;
      const bad = o.lengthMm <= 0;
      svgEl('path', { d, fill: 'none', stroke: bad ? 'var(--bad)' : 'var(--accent)', 'stroke-width': 2, 'data-role': 'spring' }, g);
      svgEl('rect', { x: x0 + Lnow, y: cy - 22, width: 44, height: 44, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.5 }, g);
      if (v.force > 0) svgArrow(g, x0 + Lnow + 44 + 18 + 40 * (v.force / s.maxF), cy, x0 + Lnow + 46, cy, heads, 'bad', 2.5);
      svgDim(g, x0, cy + 46, x0 + L0, cy + 46, `L₀ = ${unitTxt(v.freeLengthMm, 'mm')}`, heads);
      if (o.xMm * s.pxPerMm > 4) svgDim(g, x0 + Lnow, cy - 40, x0 + Math.min(L0, Lnow + o.xMm * s.pxPerMm), cy - 40, `x = ${unitTxt(o.xMm, 'mm')}`, heads, 'accent');
      svgText(g, 12, 22, `x = F/k = ${unitTxt(o.xMm, 'mm')} · U = ${unitTxt(o.energyMJ, 'mJ')}`, { class: 'ivz-t ivz-strong' });
      svgText(g, 12, VB.h - 10, bad ? '처짐이 자유 길이를 넘음: 선형 모델 범위 밖' : '실제 축척(점선 = 하중 전 위치)', { class: `ivz-t ivz-note${bad ? ' ivz-bad' : ''}` });
      return `자유 길이 ${unitTxt(v.freeLengthMm, 'mm')}인 스프링이 하중 ${unitTxt(v.force, 'N')}으로 ${unitTxt(o.xMm, 'mm')} 줄어듦`;
    },
  },

  /* 평행 틈새: 두 평판 단면 + 포물선 속도 분포 */
  'fluid-simulator': {
    setup(ctx) {
      return { maxGap: ctx.cornerMax((v) => v.gapUm) };
    },
    draw(g, { values: v, outputs: o, s, heads }) {
      const x0 = 70, x1 = 380, cy = 125;
      const gapPx = clampNum(16 + 104 * (v.gapUm / s.maxGap), 16, 120);
      const top = cy - gapPx / 2, bot = cy + gapPx / 2;
      svgEl('rect', { x: x0, y: top - 16, width: x1 - x0, height: 16, fill: 'var(--surface-2)', stroke: 'var(--muted)' }, g);
      svgEl('rect', { x: x0, y: bot, width: x1 - x0, height: 16, fill: 'var(--surface-2)', stroke: 'var(--muted)' }, g);
      // u(y) = 6ū·η(1−η), η = y/h: 평면 푸아죄유 속도 분포(모델 출력 ū 사용)
      // 블록 안 유속 범위가 수만 배라 화살표 길이는 현재 최대 유속(1.5ū)으로 정규화: 모양만 보여 주고 크기는 표의 값
      const uMaxPx = 120;
      const px = (eta) => (o.meanVelocityMmS > 0 ? uMaxPx * 4 * eta * (1 - eta) : 0);
      let d = `M${x0 + 110},${top}`;
      for (let i = 1; i <= 24; i++) { const eta = i / 24; d += ` L${x0 + 110 + px(eta)},${top + eta * gapPx}`; }
      svgEl('line', { x1: x0 + 110, y1: top, x2: x0 + 110, y2: bot, stroke: 'var(--muted)', 'stroke-dasharray': '3 3' }, g);
      svgEl('path', { d, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2, 'data-role': 'profile' }, g);
      for (let i = 1; i < 6; i++) { const eta = i / 6; svgArrow(g, x0 + 110, top + eta * gapPx, x0 + 110 + px(eta), top + eta * gapPx, heads, 'accent', 1.3); }
      svgText(g, x0 - 6, cy + 4, `P+ΔP`, { 'text-anchor': 'end', class: 'ivz-t ivz-strong' });
      svgText(g, x1 + 6, cy + 4, 'P', { class: 'ivz-t ivz-strong' });
      svgDim(g, x1 - 80, top, x1 - 80, bot, `h = ${unitTxt(v.gapUm, 'μm')}`, heads);
      svgText(g, 12, 22, `Q = ${unitTxt(o.flowMlMin, 'mL/min', 5)} · ū = ${unitTxt(o.meanVelocityMmS, 'mm/s')}`, { class: 'ivz-t ivz-strong' });
      svgText(g, 12, VB.h - 10, '단면 모식도: 틈새 높이는 블록 안 최댓값 기준 비례, 속도 화살표는 분포 모양(최대 = 1.5ū)', { class: 'ivz-t ivz-note' });
      return `틈새 ${unitTxt(v.gapUm, 'μm')}, 압력차 ${unitTxt(v.dPkPa, 'kPa')}에서 유량 ${unitTxt(o.flowMlMin, 'mL/min', 5)}`;
    },
  },

  /* 끼워맞춤: 공차역 그림(구멍·축 치수 범위를 μm 축에) + 판정 */
  'contact-simulator': {
    setup(ctx) {
      const lo = -ctx.cornerMax((v) => Math.max(0, (v.shaftMm - v.holeMm) * 1000 + 0)) - ctx.cornerMax((v) => v.shaftTolUm);
      const hi = ctx.cornerMax((v) => v.holeTolUm) + ctx.cornerMax((v) => Math.max(0, (v.holeMm - v.shaftMm) * 1000));
      const pad = Math.max(5, 0.1 * (hi - lo));
      return { lo: Math.min(-5, lo) - pad, hi: Math.max(5, hi) + pad };
    },
    draw(g, { values: v, outputs: o, s }) {
      const y = linScale(s.lo, s.hi, 190, 40);
      const ax = 110;
      for (const t of niceTicks(s.lo, s.hi, 6)) {
        svgEl('line', { x1: ax - 4, y1: y(t), x2: 400, y2: y(t), stroke: 'var(--line)' }, g);
        svgText(g, ax - 8, y(t) + 4, `${t}`, { 'text-anchor': 'end', class: 'ivz-t ivz-tick' });
      }
      svgEl('line', { x1: ax, y1: y(0), x2: 400, y2: y(0), stroke: 'var(--ink)', 'stroke-width': 1.5 }, g);
      svgText(g, ax + 4, y(0) - 4, `기준 D = ${formatValue(v.holeMm, 3)} mm`, { class: 'ivz-t ivz-note' });
      svgText(g, ax - 8, 32, 'μm', { 'text-anchor': 'end', class: 'ivz-t ivz-tick' });
      const holeLo = 0, holeHi = v.holeTolUm;
      const shaftHi = -o.minClearanceUm, shaftLo = shaftHi - v.shaftTolUm; // 축 치수 − D (μm)
      const band = (x, a, b, tone, label, role) => {
        const top = y(Math.max(a, b)), hgt = Math.max(2, Math.abs(y(a) - y(b)));
        svgEl('rect', { x, y: top - (hgt === 2 ? 1 : 0), width: 70, height: hgt, fill: `var(--${tone})`, 'fill-opacity': 0.35, stroke: `var(--${tone})`, 'stroke-width': 1.5, 'data-role': role }, g);
        svgText(g, x + 35, top - 6, label, { 'text-anchor': 'middle', class: 'ivz-t ivz-strong' });
      };
      band(190, holeLo, holeHi, 'c2', '구멍', 'hole-band');
      band(300, shaftLo, shaftHi, 'c4', '축', 'shaft-band');
      const verdict = o.fitCode === 1 ? ['헐거움 끼워맞춤(항상 틈새)', 'ok'] : o.fitCode === -1 ? ['억지 끼워맞춤(항상 죔새)', 'bad'] : ['중간 끼워맞춤(틈새 또는 죔새)', 'warn'];
      svgText(g, 12, 22, `${verdict[0]} · 최소 ${unitTxt(o.minClearanceUm, 'μm', 2)} / 최대 ${unitTxt(o.maxClearanceUm, 'μm', 2)}`, { class: `ivz-t ivz-strong ivz-${verdict[1]}`, 'data-role': 'verdict' });
      svgText(g, 12, VB.h - 10, '음수 틈새 = 죔새(축이 구멍보다 큼). 공차역 그림, 실제 축척 아님', { class: 'ivz-t ivz-note' });
      return `${verdict[0]}. 최소 틈새 ${unitTxt(o.minClearanceUm, 'μm', 2)}, 최대 틈새 ${unitTxt(o.maxClearanceUm, 'μm', 2)}`;
    },
  },

  /* 나사: 나사산(줄 수별 색) + 너트 위치 + 회전 다이얼 */
  'mechanism-simulator': {
    setup(ctx) {
      const maxTravel = ctx.cornerMax((v, o) => Math.abs(o.travelMm));
      const maxLead = ctx.cornerMax((v, o) => o.leadMm);
      return { pxPerMm: 130 / Math.max(maxTravel, 1e-9), threadPx: 30 / Math.max(ctx.cornerMax((v) => v.pitchMm), 1e-9) };
    },
    draw(g, { values: v, outputs: o, s, heads, uid }) {
      const cx = 220, y0 = 95, y1 = 150, half = 150;
      svgEl('rect', { x: cx - half, y: y0, width: half * 2, height: y1 - y0, fill: 'var(--surface-2)', stroke: 'var(--muted)' }, g);
      const P = v.pitchMm * s.threadPx, lead = o.leadMm * s.threadPx; // 나사산은 별도 축척(이동 거리 축척보다 크게)
      const tones = ['c2', 'c4', 'c5', 'c3', 'c6', 'c1', 'c2', 'c4'];
      if (P >= 3) {
        // 측면에서 본 나사산: 같은 줄은 리드 간격, 이웃 줄은 피치 간격. 한 줄의 앞면은 반 리드만큼 기울어진 선
        const clip = svgEl('clipPath', { id: `${uid}-screw` }, g);
        svgEl('rect', { x: cx - half, y: y0, width: half * 2, height: y1 - y0 }, clip);
        const lines = svgEl('g', { 'clip-path': `url(#${uid}-screw)` }, g);
        for (let k = 0; k < v.starts; k++) {
          for (let x = cx - half - lead + k * P - Math.ceil(half / lead) * lead; x < cx + half + lead; x += lead) {
            svgEl('line', { x1: x, y1: y1, x2: x + lead / 2, y2: y0, stroke: `var(--${tones[k]})`, 'stroke-width': 1.6 }, lines);
          }
        }
      }
      const nx = cx + o.travelMm * s.pxPerMm;
      svgEl('rect', { x: nx - 16, y: y0 - 18, width: 32, height: y1 - y0 + 36, fill: 'var(--accent-soft)', 'fill-opacity': 0.75, stroke: 'var(--accent)', 'stroke-width': 1.5, 'data-role': 'nut' }, g);
      svgEl('line', { x1: cx, y1: y0 - 26, x2: cx, y2: y1 + 26, stroke: 'var(--muted)', 'stroke-dasharray': '4 3' }, g);
      if (Math.abs(nx - cx) > 4) svgArrow(g, cx, y1 + 30, nx, y1 + 30, heads, 'accent', 1.6);
      svgText(g, (cx + nx) / 2, y1 + 46, `z = ${unitTxt(o.travelMm, 'mm')}`, { 'text-anchor': 'middle', class: 'ivz-t ivz-strong' });
      // 다이얼
      const dx = 405, dy = 32, r = 16, a = ((o.angleDeg % 360) * Math.PI) / 180;
      svgEl('circle', { cx: dx, cy: dy, r, fill: 'none', stroke: 'var(--muted)' }, g);
      svgArrow(g, dx, dy, dx + r * Math.cos(-a), dy + r * Math.sin(-a), heads, 'bad', 1.6);
      svgText(g, 12, 22, `리드 = ${v.starts}줄 × ${formatValue(v.pitchMm, 3)} mm = ${unitTxt(o.leadMm, 'mm/rev')}`, { class: 'ivz-t ivz-strong' });
      svgText(g, 12, 40, `회전 ${formatValue(v.turns, 3)}회(θ = ${formatValue(o.angleDeg, 1)}°)`, { class: 'ivz-t' });
      svgText(g, 12, 58, '나사산 무늬와 너트 이동은 서로 다른 축척(값은 표 기준)', { class: 'ivz-t ivz-note' });
      return `피치 ${unitTxt(v.pitchMm, 'mm')}, ${v.starts}줄 나사의 리드 ${unitTxt(o.leadMm, 'mm')}. ${formatValue(v.turns, 3)}회전에 ${unitTxt(o.travelMm, 'mm')} 이동`;
    },
  },

  /* 회전 변환: 좌표 격자, 원래 점 p, 회전한 점 p′, 회전된 기저(R의 열벡터) */
  'matrix-transformer': {
    setup(ctx) {
      return { R: Math.max(1e-9, ctx.cornerMax((v) => Math.hypot(v.x, v.y))) };
    },
    draw(g, { values: v, outputs: o, s, heads }) {
      const cx = 220, cy = 122, rad = 92, k = rad / s.R;
      const X = (x) => cx + x * k, Y = (y) => cy - y * k;
      for (const t of niceTicks(-s.R, s.R, 4)) {
        svgEl('line', { x1: X(t), y1: Y(-s.R), x2: X(t), y2: Y(s.R), stroke: 'var(--line)' }, g);
        svgEl('line', { x1: X(-s.R), y1: Y(t), x2: X(s.R), y2: Y(t), stroke: 'var(--line)' }, g);
      }
      svgArrow(g, X(-s.R), cy, X(s.R) + 8, cy, heads, 'muted', 1);
      svgArrow(g, cx, Y(-s.R), cx, Y(s.R) - 8, heads, 'muted', 1);
      const t = (v.angleDeg * Math.PI) / 180, e = s.R * 0.35;
      // 회전된 기저 e1′=(cosθ, sinθ), e2′=(−sinθ, cosθ) = R의 열
      svgArrow(g, cx, cy, X(e * Math.cos(t)), Y(e * Math.sin(t)), heads, 'c3', 1.6);
      svgArrow(g, cx, cy, X(-e * Math.sin(t)), Y(e * Math.cos(t)), heads, 'c6', 1.6);
      svgArrow(g, cx, cy, X(v.x), Y(v.y), heads, 'muted', 2);
      svgArrow(g, cx, cy, X(o.xr), Y(o.yr), heads, 'accent', 2.5);
      svgEl('circle', { cx: X(o.xr), cy: Y(o.yr), r: 4, fill: 'var(--accent)', 'data-role': 'rotated' }, g);
      const r0 = Math.min(26, Math.hypot(v.x, v.y) * k * 0.5);
      if (r0 > 4 && Math.abs(v.angleDeg) > 0.5) {
        const a0 = Math.atan2(v.y, v.x), n = 30;
        let d = '';
        for (let i = 0; i <= n; i++) { const a = a0 + (t * i) / n; d += `${i ? 'L' : 'M'}${X(Math.cos(a) * r0 / k)},${Y(Math.sin(a) * r0 / k)}`; }
        svgEl('path', { d, fill: 'none', stroke: 'var(--bad)', 'stroke-width': 1.4 }, g);
      }
      svgText(g, X(v.x) + 6, Y(v.y) - 6, 'p', { class: 'ivz-t' });
      svgText(g, X(o.xr) + 6, Y(o.yr) - 6, "p′", { class: 'ivz-t ivz-strong' });
      svgText(g, 12, 22, `p′ = (${formatValue(o.xr, 3)}, ${formatValue(o.yr, 3)})`, { class: 'ivz-t ivz-strong' });
      svgText(g, 12, 40, `R(θ) = [[${formatValue(Math.cos(t), 3)}, ${formatValue(-Math.sin(t), 3)}], [${formatValue(Math.sin(t), 3)}, ${formatValue(Math.cos(t), 3)}]]`, { class: 'ivz-t ivz-tick' });
      svgText(g, 12, VB.h - 10, '초록·보라 화살표 = 회전된 기저 e₁′, e₂′ (R의 열벡터)', { class: 'ivz-t ivz-note' });
      return `점 (${formatValue(v.x, 3)}, ${formatValue(v.y, 3)})를 ${formatValue(v.angleDeg, 1)}° 회전하면 (${formatValue(o.xr, 3)}, ${formatValue(o.yr, 3)})`;
    },
  },

  /* 회전체: 정면 반단면(왼쪽) + 평면도의 환형 부채꼴(오른쪽) — 두 정투영 */
  'cad-operation-visualizer': {
    setup(ctx) {
      return { R: ctx.cornerMax((v) => v.outerMm), H: ctx.cornerMax((v) => v.heightMm) };
    },
    draw(g, { values: v, outputs: o, s, heads }) {
      const k = Math.min(170 / s.R, 150 / s.H) * 0.95;
      const ax = 40, base = 195;
      svgEl('line', { x1: ax, y1: 40, x2: ax, y2: base + 10, stroke: 'var(--bad)', 'stroke-dasharray': '8 3 2 3' }, g);
      svgText(g, ax + 4, 52, '회전축', { class: 'ivz-t ivz-note' });
      svgEl('rect', { x: ax + v.innerMm * k, y: base - v.heightMm * k, width: (v.outerMm - v.innerMm) * k, height: v.heightMm * k, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.5, 'data-role': 'profile' }, g);
      const cxp = ax + o.centroidMm * k, cyp = base - (v.heightMm * k) / 2;
      svgEl('circle', { cx: cxp, cy: cyp, r: 3.5, fill: 'var(--bad)' }, g);
      svgDim(g, ax, base + 14, cxp, base + 14, `r̄ = ${unitTxt(o.centroidMm, 'mm', 3)}`, heads, 'bad');
      // 평면도: 중심(300,118), 바깥 R, 안쪽 r, 각도 φ
      const pc = { x: 318, y: 118 }, kk = 95 / s.R, phi = (v.sweepDeg * Math.PI) / 180;
      const Ro = v.outerMm * kk, Ri = v.innerMm * kk;
      const pt = (r, a) => `${pc.x + r * Math.cos(a)},${pc.y - r * Math.sin(a)}`;
      let d;
      if (v.sweepDeg >= 359.999) {
        d = `M${pc.x + Ro},${pc.y} A${Ro},${Ro} 0 1 0 ${pc.x - Ro},${pc.y} A${Ro},${Ro} 0 1 0 ${pc.x + Ro},${pc.y} Z`;
        if (Ri > 0) d += ` M${pc.x + Ri},${pc.y} A${Ri},${Ri} 0 1 1 ${pc.x - Ri},${pc.y} A${Ri},${Ri} 0 1 1 ${pc.x + Ri},${pc.y} Z`;
      } else {
        const large = phi > Math.PI ? 1 : 0;
        d = `M${pt(Ro, 0)} A${Ro},${Ro} 0 ${large} 0 ${pt(Ro, phi)} L${pt(Ri, phi)} ${Ri > 0 ? `A${Ri},${Ri} 0 ${large} 1 ${pt(Ri, 0)}` : ''} Z`;
      }
      svgEl('path', { d, fill: 'var(--accent-soft)', 'fill-rule': 'evenodd', stroke: 'var(--accent)', 'stroke-width': 1.5, 'data-role': 'plan' }, g);
      svgEl('circle', { cx: pc.x, cy: pc.y, r: 2.5, fill: 'var(--bad)' }, g);
      svgText(g, pc.x, 214, `평면도(φ = ${formatValue(v.sweepDeg, 1)}°)`, { 'text-anchor': 'middle', class: 'ivz-t ivz-note' });
      svgText(g, 12, 22, `V = A·r̄·φ = ${unitTxt(o.volumePappusMm3, 'mm³', 2)}`, { class: 'ivz-t ivz-strong' });
      return `반단면 넓이 ${unitTxt(o.areaMm2, 'mm²', 3)}, 도심 반지름 ${unitTxt(o.centroidMm, 'mm', 3)}, ${formatValue(v.sweepDeg, 1)}° 회전 부피 ${unitTxt(o.volumePappusMm3, 'mm³', 2)}`;
    },
  },
};

export const RENDER_VIEWBOX = VB;
