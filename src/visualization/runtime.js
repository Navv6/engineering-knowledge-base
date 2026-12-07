// Interactive Knowledge Engine — 화면 런타임(Registry 진입점).
// <figure class="ivz" data-ivz="{…}">를 인터랙티브 블록으로 바꾼다. 빌드 때 검증·계산된 JSON만 받는다.
// C01 FormulaSimulator(컨트롤·출력·진단) + C02 FunctionPlotter(훑기 그래프) + 유형별 C03 렌더러.
// 상태는 블록마다 독립(전역 슬라이더 상태 없음). 학습 진도·복습에는 아무것도 기록하지 않는다.
import { MODELS, evaluateModel, sweepModel, formatValue, resolveVars } from './models.js';
import { TYPE_BY_ID, usableType } from './catalog.js';
import { RENDERERS, RENDER_VIEWBOX } from './types.js';
import { svgEl, svgText, svgArrowDefs, linScale, niceTicks } from './svg.js';

let ivzSeq = 0;
const ivzNode = (tag, attrs = {}, text) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
};

/** 슬라이더 범위의 꼭짓점(2^n)에서 함수 최댓값. 단조 모델의 그림 배율을 고정하는 데 쓴다. */
export function cornerMaxFor(cfg, fn) {
  const params = cfg.parameters || [];
  const base = { ...(cfg.constants || {}) };
  let best = -Infinity;
  for (let mask = 0; mask < 1 << params.length; mask++) {
    const vals = { ...base };
    params.forEach((p, i) => { vals[p.key] = mask & (1 << i) ? p.max : p.min; });
    try {
      const r = evaluateModel(cfg.model, vals);
      const x = fn(resolveVars(MODELS[cfg.model], vals), r.outputs);
      if (Number.isFinite(x) && x > best) best = x;
    } catch { /* 모델 제약 위반 꼭짓점(예: r ≥ R)은 제외 */ }
  }
  return Number.isFinite(best) ? best : 1;
}

function plotSweep(svg, cfg, values, outputs) {
  const W = 440, H = 170, P = { l: 58, r: 14, t: 12, b: 34 };
  const model = MODELS[cfg.model];
  const xKey = cfg.plot.x, yKey = cfg.plot.y;
  const px = cfg.parameters.find((p) => p.key === xKey);
  const { [xKey]: _omit, ...rest } = values;
  const pts = sweepModel(cfg.model, rest, xKey, yKey, { min: px.min, max: px.max, samples: cfg.plot.samples || 80 });
  const logY = !!cfg.plot.logY;
  const ys = pts.map((p) => p[1]).filter((y) => (logY ? y > 0 : true));
  let lo = logY ? Math.log10(Math.min(...ys)) : Math.min(0, ...ys);
  let hi = logY ? Math.log10(Math.max(...ys)) : Math.max(...ys);
  if (!(hi > lo)) { hi = lo + 1; }
  const X = linScale(px.min, px.max, P.l, W - P.r);
  const Y = linScale(lo, hi, H - P.b, P.t);
  const yv = (y) => Y(logY ? Math.log10(Math.max(y, 1e-300)) : y);
  svg.replaceChildren();
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const g = svgEl('g', {}, svg);
  for (const t of niceTicks(lo, hi, 4)) {
    svgEl('line', { x1: P.l, x2: W - P.r, y1: Y(t), y2: Y(t), stroke: 'var(--line)' }, g);
    svgText(g, P.l - 6, Y(t) + 4, logY ? `1e${t}` : formatValue(t, 3), { 'text-anchor': 'end', class: 'ivz-t ivz-tick' });
  }
  for (const t of niceTicks(px.min, px.max, 5)) svgText(g, X(t), H - P.b + 16, formatValue(t, 3), { 'text-anchor': 'middle', class: 'ivz-t ivz-tick' });
  const xl = model.vars[xKey], yl = model.outputs[yKey];
  svgText(g, W - P.r, H - 4, `${px.label || xl.label}${xl.unit ? ` [${xl.unit}]` : ''}`, { 'text-anchor': 'end', class: 'ivz-t ivz-note' });
  svgText(g, P.l, P.t - 2 + 8, `${yl.label}${yl.unit ? ` [${yl.unit}]` : ''}${logY ? ' (로그 축)' : ''}`, { class: 'ivz-t ivz-note' });
  const d = pts.filter((p) => !logY || p[1] > 0).map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${yv(p[1]).toFixed(1)}`).join('');
  svgEl('path', { d, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2 }, g);
  svgEl('circle', { cx: X(values[xKey]), cy: yv(outputs[yKey]), r: 4.5, fill: 'var(--bad)', 'data-role': 'plot-point' }, g);
}

/**
 * 블록 하나를 마운트한다. 반환: { update(values), reset(), dispose(), state() }
 * 실패는 그 블록만 대체 문구로 바꾸고 예외를 밖으로 던지지 않는다.
 */
export function mountIvz(el) {
  let cfg;
  try { cfg = JSON.parse(el.dataset.ivz); } catch (e) { return ivzFail(el, '설정을 읽지 못했습니다'); }
  const type = TYPE_BY_ID[cfg.type];
  if (!type || !usableType(cfg.type)) return ivzFail(el, `지원하지 않는 시각화 유형(${cfg.type})`);
  if (type.status !== 'enabled') return ivzFail(el, `엔진 유형이 아님(${cfg.type})`); // 레거시 유형은 빌드가 기존 data-viz 요소로 바꾼다
  const model = MODELS[cfg.model];
  const renderer = RENDERERS[cfg.type];
  if (!model || !renderer) return ivzFail(el, `모델 또는 렌더러 없음(${cfg.model})`);

  const uid = `ivz${++ivzSeq}-${String(cfg.id).replace(/[^a-z0-9-]/g, '')}`;
  const defaults = Object.fromEntries(cfg.parameters.map((p) => [p.key, p.default]));
  let state = { ...defaults };
  const ac = new AbortController();
  const ctx = { cornerMax: (fn) => cornerMaxFor(cfg, fn) };
  let s;
  try { s = renderer.setup(ctx); } catch (e) { return ivzFail(el, `초기화 실패: ${e.message}`); }

  // ---- DOM ----
  const staticNodes = [...el.children];
  const root = ivzNode('div', { class: 'ivz-live' });
  const head = ivzNode('div', { class: 'ivz-head' });
  head.append(ivzNode('p', { class: 'ivz-title' }, cfg.title), ivzNode('p', { class: 'ivz-objective' }, `관찰할 것: ${cfg.objective}`));
  const stageSvg = svgEl('svg', { viewBox: `0 0 ${RENDER_VIEWBOX.w} ${RENDER_VIEWBOX.h}`, class: 'ivz-svg', role: 'img', 'aria-labelledby': `${uid}-desc` });
  const desc = ivzNode('p', { id: `${uid}-desc`, class: 'sr-only' });
  const controls = ivzNode('div', { class: 'ivz-controls' });
  const inputs = {};
  for (const p of cfg.parameters) {
    const spec = model.vars[p.key];
    const id = `${uid}-${p.key}`;
    const wrap = ivzNode('div', { class: 'ivz-ctl' });
    const lab = ivzNode('label', { for: id }, `${p.label || spec.label}`);
    const inp = ivzNode('input', { type: 'range', id, min: p.min, max: p.max, step: p.step, value: p.default, 'data-key': p.key });
    const out = ivzNode('output', { for: id, class: 'ivz-val' });
    wrap.append(lab, inp, out);
    controls.append(wrap);
    inputs[p.key] = { inp, out, spec, p };
    inp.addEventListener('input', () => { state = { ...state, [p.key]: Number(inp.value) }; render(); }, { signal: ac.signal });
  }
  const resetBtn = ivzNode('button', { type: 'button', class: 'btn small ivz-reset' }, '원래 값으로');
  resetBtn.addEventListener('click', () => api.reset(), { signal: ac.signal });
  controls.append(resetBtn);

  const table = ivzNode('table', { class: 'mini ivz-out' });
  const cap = ivzNode('caption', {}, '계산 결과');
  const tbody = ivzNode('tbody');
  const cells = {};
  for (const k of cfg.outputs) {
    const o = model.outputs[k];
    const tr = ivzNode('tr');
    const td = ivzNode('td', { class: 'num', 'data-out': k });
    tr.append(ivzNode('th', { scope: 'row' }, o.label), td, ivzNode('td', { class: 'ivz-unit' }, o.unit));
    tbody.append(tr); cells[k] = td;
  }
  table.append(cap, tbody);
  const status = ivzNode('p', { class: 'ivz-status', role: 'status', 'aria-live': 'polite' });
  const diag = ivzNode('ul', { class: 'ivz-diag' });
  let plotSvg = null;
  if (cfg.plot) plotSvg = svgEl('svg', { class: 'ivz-svg ivz-plot', role: 'img', 'aria-label': `${model.outputs[cfg.plot.y].label} 대 ${(inputs[cfg.plot.x]?.p.label) || model.vars[cfg.plot.x].label} 그래프. 빨간 점이 현재 값` });
  const details = ivzNode('details', { class: 'ivz-assume' });
  details.append(ivzNode('summary', {}, '가정·한계와 정적 설명'));
  const ul = ivzNode('ul');
  for (const a of [...new Set([...model.assumptions, ...cfg.assumptions])]) ul.append(ivzNode('li', {}, a));
  details.append(ul, ivzNode('p', { class: 'muted small' }, `정적 설명(기본값 기준): ${cfg.fallback}`), ivzNode('p', { class: 'muted small' }, `모델: ${cfg.model} (${model.title}) · 결과는 등록된 순수 계산 함수에서 나오며, 그림은 같은 결과로 그린다.`));

  const grid = ivzNode('div', { class: 'ivz-grid' });
  const left = ivzNode('div', { class: 'ivz-figure' });
  left.append(stageSvg, desc);
  if (plotSvg) left.append(plotSvg);
  const right = ivzNode('div', { class: 'ivz-side' });
  right.append(controls, table, status, diag);
  grid.append(left, right);
  root.append(head, grid, details);
  staticNodes.forEach((n) => { n.hidden = true; });
  el.append(root);
  el.classList.add('ivz-ready');

  let last = null;
  function render() {
    const values = { ...(cfg.constants || {}), ...state };
    for (const [k, c] of Object.entries(inputs)) {
      const v = state[k];
      c.out.textContent = `${formatValue(v, 4)}${c.spec.unit ? ` ${c.spec.unit}` : ''}`;
      c.inp.setAttribute('aria-valuetext', c.out.textContent);
    }
    let r;
    try { r = evaluateModel(cfg.model, values); } catch (e) {
      status.textContent = `계산할 수 없는 조합: ${e.message.replace(/^[\w-]+: /, '')}`;
      status.classList.add('ivz-bad');
      for (const td of Object.values(cells)) { td.textContent = '—'; td.removeAttribute('data-value'); }
      // 그림이 표와 다른 상태를 보여 주지 않도록 지운다
      stageSvg.replaceChildren(); plotSvg?.replaceChildren(); diag.replaceChildren();
      desc.textContent = status.textContent;
      last = null;
      return;
    }
    status.classList.remove('ivz-bad');
    for (const [k, td] of Object.entries(cells)) {
      const x = r.outputs[k];
      td.textContent = formatValue(x, model.outputs[k].digits ?? 4);
      td.dataset.value = String(x);
    }
    diag.replaceChildren(...r.diagnostics.map((d) => ivzNode('li', { class: `ivz-${d.level}` }, `${d.level === 'warn' ? '주의' : '참고'}: ${d.text}`)));
    stageSvg.replaceChildren();
    const heads = svgArrowDefs(stageSvg, uid);
    const g = svgEl('g', {}, stageSvg);
    const text = renderer.draw(g, { values: resolveVars(model, values), outputs: r.outputs, s, heads, uid, cfg });
    desc.textContent = text || '';
    status.textContent = text || '';
    if (plotSvg) plotSweep(plotSvg, cfg, resolveVars(model, values), r.outputs);
    last = { values, outputs: r.outputs };
  }

  const api = {
    update(values) { state = { ...state, ...values }; for (const [k, c] of Object.entries(inputs)) c.inp.value = String(state[k]); render(); },
    reset() { state = { ...defaults }; for (const [k, c] of Object.entries(inputs)) c.inp.value = String(defaults[k]); render(); },
    state: () => last,
    dispose() { ac.abort(); },
  };
  render();
  return api;
}

function ivzFail(el, msg) {
  console.warn('[ekb ivz]', msg);
  el.append(ivzNode('p', { class: 'viz-fallback', role: 'note' }, `인터랙티브 시각화를 표시하지 못했습니다(${msg}). 아래 정적 설명을 참고하세요.`));
  return { dispose() {} };
}
