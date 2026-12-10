// Interactive Knowledge Engine 단위 테스트: 모델(독립 기준값), 스키마/의미 검증, 카탈로그, 보안 입력.
// 기준값은 모델 코드가 아니라 손계산·표준값에서 가져왔다(주석에 계산 근거).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELS, evaluateModel, sweepModel, withinTol, formatValue, ModelInputError } from '../src/visualization/models.js';
import { TYPES, FOUNDATIONS, TYPE_BY_ID, LEGACY_ALIAS } from '../src/visualization/catalog.js';
import { RENDERERS } from '../src/visualization/types.js';
import { validateVizBlock } from '../src/visualization/schema.js';
import { cornerMaxFor } from '../src/visualization/runtime.js';
import { VIZ_NAMES, renderArticleBody } from '../scripts/lib.mjs';

const near = (a, e, rel = 1e-9, abs = 1e-12) => assert.ok(withinTol(a, e, { absTol: abs, relTol: rel }), `기대 ${e}, 실제 ${a}`);
const ev = (id, v) => evaluateModel(id, v).outputs;

/* ---------- 모델: 독립 기준 사례 ---------- */
test('axial-elastic-v1: 기획안 사례 F=10 N, E=1500 MPa, L=100 mm, A=10 mm² → σ=1 MPa, ΔL=1/15 mm', () => {
  const o = ev('axial-elastic-v1', { force: 10, young: 1500, lengthMm: 100, areaMm2: 10 });
  near(o.stressMPa, 1); near(o.strain, 1 / 1500); near(o.deltaMm, 0.0666666667, 1e-8);
  const z = ev('axial-elastic-v1', { force: 0 });
  assert.equal(z.stressMPa, 0); assert.equal(z.deltaMm, 0);
  // 강봉: 5 kN, A=50 mm², E=200 GPa, L=1 m → σ=100 MPa, ε=5e-4, ΔL=0.5 mm
  const s = ev('axial-elastic-v1', { force: 5000, areaMm2: 50, young: 200000, lengthMm: 1000 });
  near(s.stressMPa, 100); near(s.strain, 5e-4); near(s.deltaMm, 0.5);
  // 큰 변형률은 경고
  const big = evaluateModel('axial-elastic-v1', { force: 1000, areaMm2: 1, young: 1500 });
  assert.ok(big.diagnostics.some((d) => d.level === 'warn'));
});

test('spring-static-v1: F=20 N, k=10 N/mm → x=2 mm, U=½Fx=20 mJ; 과도 처짐 경고', () => {
  const o = ev('spring-static-v1', { force: 20, k: 10, freeLengthMm: 40 });
  near(o.xMm, 2); near(o.energyMJ, 20); near(o.lengthMm, 38);
  const r = evaluateModel('spring-static-v1', { force: 500, k: 10, freeLengthMm: 40 });
  near(r.outputs.lengthMm, -10);
  assert.ok(r.diagnostics.some((d) => /자유 길이/.test(d.text)));
});

test('slit-flow-v1: w=10 mm, h=20 μm, ΔP=30 kPa, μ=1 Pa·s, L=2 mm → 0.006 mL/min (단위 변환 포함)', () => {
  const base = { widthMm: 10, gapUm: 20, dPkPa: 30, viscosityPas: 1, lengthMm: 2 };
  const o = ev('slit-flow-v1', base);
  // Q = 0.01·(2e-5)³·3e4/(12·1·0.002) = 1e-10 m³/s = 0.006 mL/min
  near(o.flowMlMin, 0.006, 1e-9);
  near(o.meanVelocityMmS, 0.5, 1e-9); // ū = Q/(wh) = 1e-10/2e-7 m/s
  near(o.reynolds, 2e-5, 1e-9); // ρ·ū·2h/μ = 1000·5e-4·4e-5/1
  // 틈새 2배 → 유량 8배(h³), 압력 2배 → 2배, 점도 2배 → ½
  near(ev('slit-flow-v1', { ...base, gapUm: 40 }).flowMlMin / o.flowMlMin, 8, 1e-12);
  near(ev('slit-flow-v1', { ...base, dPkPa: 60 }).flowMlMin / o.flowMlMin, 2, 1e-12);
  near(ev('slit-flow-v1', { ...base, viscosityPas: 2 }).flowMlMin / o.flowMlMin, 0.5, 1e-12);
  // 폭/높이 비가 작으면 경고
  assert.ok(evaluateModel('slit-flow-v1', { ...base, widthMm: 0.1, gapUm: 100 }).diagnostics.length > 0);
});

test('diametral-fit-v1: 15.00 − 15.05 = −0.05 mm, 반경 −0.025 mm, 억지; ISO 286 Ø15 H7/g6·H7/k6', () => {
  const o = ev('diametral-fit-v1', { holeMm: 15, shaftMm: 15.05 });
  near(o.diametralMm, -0.05, 1e-9); near(o.radialMm, -0.025, 1e-9); assert.equal(o.fitCode, -1);
  // Ø15(10~18 mm 구간): IT7=18 μm, IT6=11 μm, g의 위 치수차 es=−6 μm → 축 14.983~14.994
  const g6 = ev('diametral-fit-v1', { holeMm: 15, holeTolUm: 18, shaftMm: 14.994, shaftTolUm: 11 });
  near(g6.minClearanceUm, 6, 1e-6); near(g6.maxClearanceUm, 35, 1e-6); assert.equal(g6.fitCode, 1);
  // k의 아래 치수차 ei=+1 μm → 축 15.001~15.012 → 최소 −12 μm, 최대 +17 μm → 중간
  const k6 = ev('diametral-fit-v1', { holeMm: 15, holeTolUm: 18, shaftMm: 15.012, shaftTolUm: 11 });
  near(k6.minClearanceUm, -12, 1e-6); near(k6.maxClearanceUm, 17, 1e-6); assert.equal(k6.fitCode, 0);
  assert.equal(ev('diametral-fit-v1', { holeMm: 15, shaftMm: 15 }).fitCode, 0); // 정확히 0 틈새는 경계(중간)
});

test('screw-lead-v1: 피치 1.5 mm, 2줄 → 리드 3 mm, 2회전 → 6 mm; 역회전은 음수', () => {
  const o = ev('screw-lead-v1', { pitchMm: 1.5, starts: 2, turns: 2 });
  near(o.leadMm, 3); near(o.travelMm, 6); near(o.angleDeg, 720);
  near(ev('screw-lead-v1', { pitchMm: 1.5, starts: 2, turns: -1 }).travelMm, -3);
  assert.throws(() => evaluateModel('screw-lead-v1', { starts: 1.5 }), ModelInputError); // 줄 수는 정수
});

test('rotation-2d-v1: (10,0)을 90° → (0,10); (1,2)를 30°; 길이 보존, det=1', () => {
  const o = ev('rotation-2d-v1', { x: 10, y: 0, angleDeg: 90 });
  near(o.xr, 0, 0, 1e-12); near(o.yr, 10); near(o.norm, 10); near(o.det, 1);
  const c = Math.sqrt(3) / 2;
  const p = ev('rotation-2d-v1', { x: 1, y: 2, angleDeg: 30 });
  near(p.xr, c - 1); near(p.yr, 0.5 + 2 * c); near(p.norm, Math.sqrt(5));
  const id = ev('rotation-2d-v1', { x: 3, y: -4, angleDeg: 360 });
  near(id.xr, 3, 1e-12, 1e-12); near(id.yr, -4, 1e-12, 1e-12);
});

test('revolve-profile-v1: 원통 V=πR²h, 중공 π(R²−r²)h, 파푸스=직접 계산, r ≥ R 거부', () => {
  const o = ev('revolve-profile-v1', { outerMm: 10, innerMm: 0, heightMm: 20, sweepDeg: 360 });
  near(o.volumeDirectMm3, Math.PI * 100 * 20); near(o.volumePappusMm3, o.volumeDirectMm3);
  const hollow = ev('revolve-profile-v1', { outerMm: 10, innerMm: 5, heightMm: 20, sweepDeg: 360 });
  near(hollow.volumePappusMm3, Math.PI * 75 * 20);
  near(ev('revolve-profile-v1', { outerMm: 10, innerMm: 5, heightMm: 20, sweepDeg: 90 }).volumePappusMm3, (Math.PI * 75 * 20) / 4);
  assert.throws(() => evaluateModel('revolve-profile-v1', { outerMm: 5, innerMm: 5 }), /안쪽 반지름/);
});

test('모델 공통: 범위 밖·NaN·Infinity·알 수 없는 입력 거부', () => {
  for (const id of Object.keys(MODELS)) {
    const [k, spec] = Object.entries(MODELS[id].vars)[0];
    assert.throws(() => evaluateModel(id, { [k]: spec.max + 1 }), ModelInputError, `${id} max+1`);
    assert.throws(() => evaluateModel(id, { [k]: spec.min - 1 }), ModelInputError, `${id} min-1`);
    assert.throws(() => evaluateModel(id, { [k]: NaN }), ModelInputError);
    assert.throws(() => evaluateModel(id, { [k]: Infinity }), ModelInputError);
    assert.throws(() => evaluateModel(id, { [k]: '5' }), ModelInputError);
    assert.throws(() => evaluateModel(id, { __proto__x: 1 }), ModelInputError);
    // 기본값 평가는 항상 성공하고 출력은 모두 유한
    const r = evaluateModel(id, {});
    for (const v of Object.values(r.outputs)) assert.ok(Number.isFinite(v));
  }
  assert.throws(() => evaluateModel('nope-v1', {}), /알 수 없는 모델/);
});

test('sweepModel: 슬릿 유량 곡선은 h³에 비례(로그 기울기 3)', () => {
  const pts = sweepModel('slit-flow-v1', {}, 'gapUm', 'flowMlMin', { min: 10, max: 100, samples: 10 });
  assert.equal(pts.length, 10);
  const slope = Math.log(pts[9][1] / pts[0][1]) / Math.log(pts[9][0] / pts[0][0]);
  near(slope, 3, 1e-9);
});

test('formatValue: 부동소수 잡음 0 처리, 지수 표기', () => {
  assert.equal(formatValue(6.123e-16, 4), '0');
  assert.equal(formatValue(0.0666666667, 4), '0.0667');
  assert.match(formatValue(2e-5, 4), /e-5$/);
  assert.equal(formatValue(NaN), '—');
});

/* ---------- 카탈로그 ---------- */
test('카탈로그: 공통 기반 8개, 유형 48개, ID 유일, P1 24개', () => {
  assert.equal(FOUNDATIONS.length, 8);
  assert.equal(TYPES.length, 48);
  assert.equal(new Set(TYPES.map((t) => t.id)).size, 48);
  assert.equal(TYPES.filter((t) => t.priority === 'P1').length, 24);
});
test('카탈로그: enabled 유형은 렌더러·모델이 있고, 모든 모델은 어떤 enabled 유형에 속함', () => {
  const enabled = TYPES.filter((t) => t.status === 'enabled');
  assert.ok(enabled.length >= 4);
  for (const t of enabled) {
    assert.ok(RENDERERS[t.id], `${t.id} 렌더러`);
    assert.ok(t.models.length && t.models.every((m) => MODELS[m]), `${t.id} 모델`);
  }
  for (const id of Object.keys(MODELS)) assert.ok(enabled.some((t) => t.models.includes(id)), `${id} 소속 유형`);
  for (const id of Object.keys(RENDERERS)) assert.equal(TYPE_BY_ID[id]?.status, 'enabled', `${id}는 enabled여야 함`);
  for (const t of TYPES.filter((x) => x.status === 'planned')) assert.equal(t.models.length, 0);
});
test('카탈로그: 레거시 별칭 5종이 기존 VIZ_NAMES와 정확히 일치', () => {
  assert.deepEqual(Object.keys(LEGACY_ALIAS).sort(), [...VIZ_NAMES].sort());
  assert.equal(LEGACY_ALIAS.bigo, 'complexity-visualizer');
  assert.equal(LEGACY_ALIAS.vector3d, 'vector-playground');
  assert.equal(LEGACY_ALIAS.ci, 'sampling-simulator');
  assert.equal(LEGACY_ALIAS.btree3d, 'tree-visualizer');
  assert.equal(LEGACY_ALIAS.embed3d, 'embedding-visualizer');
});

/* ---------- 스키마·의미 검증 ---------- */
const GOOD = {
  schemaVersion: 1, id: 'tension-01', type: 'material-deformation', model: 'axial-elastic-v1',
  title: '하중에 따른 인장 변형', objective: '하중과 탄성계수가 변위에 미치는 영향을 관찰한다.',
  parameters: [
    { key: 'force', label: '하중', unit: 'N', min: 0, max: 20, step: 1, default: 10 },
    { key: 'young', label: '탄성계수', unit: 'MPa', min: 500, max: 3000, step: 100, default: 1500 },
  ],
  constants: { lengthMm: 100, areaMm2: 10 },
  outputs: ['stressMPa', 'strain', 'deltaMm'],
  assumptions: ['균일한 단면의 단축 인장', '선형 탄성 및 작은 변형', '그래픽 변위는 과장 표시'],
  fallback: '하중 10 N, 탄성계수 1500 MPa에서 응력은 1 MPa, 변위는 약 0.06667 mm이다.',
  checks: [
    { inputs: { force: 10, young: 1500 }, expected: { stressMPa: 1, deltaMm: 0.0666666667 }, absTol: 1e-7 },
    { inputs: { force: 0, young: 1500 }, expected: { stressMPa: 0, deltaMm: 0 }, absTol: 1e-9 },
  ],
};
const check = (mut) => { const c = structuredClone(GOOD); mut(c); return validateVizBlock(JSON.stringify(c)); };

test('스키마: 기획안 예시(인장) 통과 + 기본값 계산', () => {
  const r = validateVizBlock(JSON.stringify(GOOD));
  assert.deepEqual(r.errors, []);
  near(r.defaults.outputs.deltaMm, 1 / 15);
});
test('스키마: 거부 사례 — 미등록/계획 유형, 모델 조합, 추가 키, 역전 범위, 단위, 모델 범위 확장', () => {
  const cases = [
    [(c) => { c.type = 'no-such'; }, /등록되지 않은 유형/],
    [(c) => { c.type = 'thermal-visualizer'; }, /planned/],
    [(c) => { c.model = 'spring-static-v1'; }, /허용되지 않은 모델/],
    [(c) => { c.extra = 1; }, /구조 오류/],
    [(c) => { c.parameters[0].min = 30; }, /min ≤ default ≤ max|min < max/],
    [(c) => { c.parameters[0].unit = 'kN'; }, /단위/],
    [(c) => { c.parameters[1].max = 900000; }, /모델 유효 범위/],
    [(c) => { c.parameters[0].step = 0; }, /구조 오류/],
    [(c) => { c.parameters[0].key = 'mass'; }, /입력이 아니다/],
    [(c) => { c.constants.areaMm2 = 0; }, /유효 범위/],
    [(c) => { c.outputs.push('volume'); }, /모델 출력이 아니다/],
    [(c) => { c.checks[0].expected.deltaMm = 0.07; }, /기대 0.07/],
    [(c) => { c.checks = [c.checks[1]]; }, /기본값 상태/],
    [(c) => { c.schemaVersion = 2; }, /구조 오류/],
    [(c) => { delete c.fallback; }, /구조 오류/],
    [(c) => { c.plot = { x: 'lengthMm', y: 'deltaMm' }; }, /plot.x/],
    [(c) => { c.parameters[0].step = 0.0001; }, /눈금 수/],
  ];
  for (const [mut, re] of cases) {
    const r = check(mut);
    assert.ok(r.errors.some((e) => re.test(e)), `${re} 기대, 실제: ${r.errors.join(' | ')}`);
  }
});
test('스키마: 보안 — HTML/스크립트/URL/이벤트 속성/제어문자/과대 크기 거부', () => {
  for (const bad of ['<script>alert(1)</script>', 'javascript:alert(1)', '자세히 https://evil.test', 'x onerror=alert(1)', '제어\u0007문자']) {
    const r = check((c) => { c.title = bad; });
    assert.ok(r.errors.length, `거부되어야 함: ${bad}`);
  }
  const huge = validateVizBlock(JSON.stringify(GOOD).replace('"fallback"', `"pad":"${'x'.repeat(40000)}","fallback"`));
  assert.ok(huge.errors.length);
  assert.ok(validateVizBlock('{not json').errors[0].startsWith('JSON 오류'));
  // JSON 원문의 "__proto__" 키는 추가 키로 거부되고 프로토타입을 오염시키지 않는다
  const proto = validateVizBlock(JSON.stringify(GOOD).replace('{', '{"__proto__":{"polluted":1},'));
  assert.ok(proto.errors.length);
  assert.equal(({}).polluted, undefined);
});
test('스키마: 레거시 유형은 기존 시각화로 연결되고 모델·매개변수를 거부', () => {
  const ok = validateVizBlock(JSON.stringify({ schemaVersion: 1, id: 'bigo-1', type: 'complexity-visualizer', title: '복잡도', objective: '증가율 비교', fallback: 'n이 커질수록 차이가 커진다.' }));
  assert.deepEqual(ok.errors, []);
  const bad = validateVizBlock(JSON.stringify({ schemaVersion: 1, id: 'bigo-1', type: 'complexity-visualizer', title: '복잡도', objective: '증가율 비교', fallback: '…', model: 'axial-elastic-v1' }));
  assert.ok(bad.errors.some((e) => /레거시/.test(e)));
});

/* ---------- 마크다운 연결 ---------- */
test('renderArticleBody: viz 블록 → 정적 대체(기본값 결과) + data-ivz, 레거시 → data-viz', () => {
  const md = `## 1. 직접 해보기\n\n\`\`\`viz\n${JSON.stringify(GOOD)}\n\`\`\`\n\n\`\`\`viz\n${JSON.stringify({ schemaVersion: 1, id: 'b1', type: 'complexity-visualizer', title: '복잡도', objective: '비교', fallback: '설명' })}\n\`\`\`\n`;
  const r = renderArticleBody(md, 'TEST-VIZ-001');
  assert.equal(r.vizBlocks.length, 2);
  assert.ok(r.vizBlocks.every((b) => !b.errors.length));
  assert.match(r.html, /<figure class="ivz" data-ivz="\{&quot;schemaVersion/);
  assert.match(r.html, />0\.06667</); // 기본값 ΔL 정적 표시(digits 5)
  assert.match(r.html, /data-viz="bigo"/);
  assert.doesNotMatch(r.html, /<script/);
  const bad = renderArticleBody('```viz\n{"schemaVersion":1,"id":"x","type":"material-deformation","title":"<b>","objective":"o","fallback":"f"}\n```\n', 'TEST-VIZ-002');
  assert.ok(bad.vizBlocks[0].errors.length);
  assert.doesNotMatch(bad.html, /<b>/);
});

test('cornerMaxFor: 슬라이더 꼭짓점 최댓값(인장 ΔL 최대 = F최대·L/(A·E최소))', () => {
  near(cornerMaxFor(GOOD, (v, o) => o.deltaMm), (20 * 100) / (10 * 500));
});

test('docs/VISUALIZATION_CATALOG.md가 코드 카탈로그와 일치(npm run catalog로 갱신)', async () => {
  const { catalogMarkdown } = await import('../scripts/viz-catalog.mjs');
  const fs = await import('node:fs');
  const doc = fs.readFileSync(new URL('../docs/VISUALIZATION_CATALOG.md', import.meta.url), 'utf8');
  assert.equal(doc, catalogMarkdown());
});
