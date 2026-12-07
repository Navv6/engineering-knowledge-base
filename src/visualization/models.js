// Interactive Knowledge Engine — 순수 계산 모델 레지스트리.
// DOM에 의존하지 않는다. 빌드(Node)와 화면(브라우저)이 같은 함수를 쓴다.
// 규칙: evaluate는 결정론적 순수 함수. 범위 밖 입력·NaN·Infinity를 정상값으로 내보내지 않는다.
// 각 모델의 vars는 유효 범위(min/max)와 단위를 고정한다. 콘텐츠(JSON)는 이 범위를 넓힐 수 없다.

const DEG_RAD = Math.PI / 180;

/**
 * 모델 정의 형식
 *  id, version, title
 *  vars:    { key: { label, unit, min, max, default, integer? } }  — 입력 변수(슬라이더 또는 상수)
 *  outputs: { key: { label, unit, digits } }                       — 출력
 *  evaluate(v) -> { outputs, diagnostics: [{level:'warn'|'info', text}] }
 *  assumptions: 모델 자체의 가정(콘텐츠가 추가로 적을 수 있음)
 */
export const MODELS = {
  'axial-elastic-v1': {
    version: 1,
    title: '균일 단면 봉의 단축 인장(선형 탄성)',
    vars: {
      force: { label: '하중 F', unit: 'N', min: 0, max: 100000, default: 10 },
      young: { label: '탄성계수 E', unit: 'MPa', min: 1, max: 400000, default: 1500 },
      lengthMm: { label: '길이 L', unit: 'mm', min: 1, max: 10000, default: 100 },
      areaMm2: { label: '단면적 A', unit: 'mm²', min: 0.01, max: 100000, default: 10 },
    },
    outputs: {
      stressMPa: { label: '응력 σ = F/A', unit: 'MPa', digits: 4 },
      strain: { label: '변형률 ε = σ/E', unit: '', digits: 6 },
      deltaMm: { label: '늘어난 길이 ΔL = εL', unit: 'mm', digits: 5 },
    },
    assumptions: ['균일한 단면의 단축 인장', '선형 탄성(후크 법칙)과 작은 변형'],
    evaluate(v) {
      const stressMPa = v.force / v.areaMm2; // N/mm² = MPa
      const strain = stressMPa / v.young;
      const deltaMm = strain * v.lengthMm;
      const diagnostics = [];
      if (strain > 0.01) diagnostics.push({ level: 'warn', text: `변형률 ${(strain * 100).toFixed(2)}%: 작은 변형(대략 1% 이하) 가정을 벗어난다. 실제 재료는 항복·비선형 거동을 보일 수 있다.` });
      return { outputs: { stressMPa, strain, deltaMm }, diagnostics };
    },
  },

  'spring-static-v1': {
    version: 1,
    title: '선형 스프링의 정적 평형(후크 법칙)',
    vars: {
      force: { label: '하중 F', unit: 'N', min: 0, max: 10000, default: 20 },
      k: { label: '스프링 상수 k', unit: 'N/mm', min: 0.01, max: 10000, default: 10 },
      freeLengthMm: { label: '자유 길이 L₀', unit: 'mm', min: 1, max: 1000, default: 40 },
    },
    outputs: {
      xMm: { label: '처짐 x = F/k', unit: 'mm', digits: 4 },
      lengthMm: { label: '하중 시 길이 L₀ − x', unit: 'mm', digits: 4 },
      energyMJ: { label: '저장 에너지 U = ½Fx', unit: 'mJ', digits: 4 },
    },
    assumptions: ['정적 평형(가속·감쇠 없음)', '선형 스프링: 처짐 범위 안에서 k 일정', '압축 스프링의 밀착(솔리드 높이) 이전 구간'],
    evaluate(v) {
      const xMm = v.force / v.k;
      const lengthMm = v.freeLengthMm - xMm;
      const energyMJ = 0.5 * v.force * xMm; // N·mm = mJ
      const diagnostics = [];
      if (lengthMm <= 0) diagnostics.push({ level: 'warn', text: '처짐이 자유 길이 이상이다. 실제 압축 스프링은 그 전에 코일이 밀착되어 선형 모델이 성립하지 않는다.' });
      else if (xMm > 0.8 * v.freeLengthMm) diagnostics.push({ level: 'warn', text: '처짐이 자유 길이의 80%를 넘는다. 코일 밀착 전에 비선형 구간에 들어갈 수 있다.' });
      return { outputs: { xMm, lengthMm, energyMJ }, diagnostics };
    },
  },

  'slit-flow-v1': {
    version: 1,
    title: '평행 평판 틈새의 압력 구동 층류(평면 푸아죄유)',
    vars: {
      widthMm: { label: '틈새 폭 w', unit: 'mm', min: 0.1, max: 1000, default: 10 },
      gapUm: { label: '틈새 높이 h', unit: 'μm', min: 1, max: 2000, default: 20 },
      dPkPa: { label: '압력차 ΔP', unit: 'kPa', min: 0, max: 10000, default: 30 },
      viscosityPas: { label: '점도 μ', unit: 'Pa·s', min: 0.0001, max: 1000, default: 1 },
      lengthMm: { label: '흐름 길이 L', unit: 'mm', min: 0.1, max: 1000, default: 2 },
      densityKgM3: { label: '밀도 ρ', unit: 'kg/m³', min: 1, max: 20000, default: 1000 },
    },
    outputs: {
      flowMlMin: { label: '유량 Q = wh³ΔP/(12μL)', unit: 'mL/min', digits: 6 },
      meanVelocityMmS: { label: '평균 유속 Q/(wh)', unit: 'mm/s', digits: 5 },
      reynolds: { label: '레이놀즈 수 ρ·u·2h/μ', unit: '', digits: 6 },
    },
    assumptions: ['뉴턴 유체, 비압축성, 정상 층류', '평행한 두 평판 사이의 좁은 틈새(w ≫ h, L ≫ h)', '벽면 미끄럼 없음, 젖음·표면장력·벽 변형 무시'],
    evaluate(v) {
      const w = v.widthMm * 1e-3, h = v.gapUm * 1e-6, dP = v.dPkPa * 1e3, mu = v.viscosityPas, L = v.lengthMm * 1e-3;
      const q = (w * h ** 3 * dP) / (12 * mu * L); // m³/s
      const flowMlMin = q * 1e6 * 60; // m³/s → mL/min
      const u = q / (w * h); // m/s
      const meanVelocityMmS = u * 1e3;
      const reynolds = (v.densityKgM3 * u * 2 * h) / mu; // 수력직경 Dh = 2h
      const diagnostics = [];
      if (v.widthMm * 1e3 < 10 * v.gapUm) diagnostics.push({ level: 'warn', text: `폭/높이 비 ${(v.widthMm * 1e3 / v.gapUm).toFixed(1)}: w ≫ h(대략 10배 이상) 가정을 벗어나 측벽 효과가 커진다.` });
      if (v.lengthMm * 1e3 < 10 * v.gapUm) diagnostics.push({ level: 'warn', text: '흐름 길이가 틈새 높이의 10배보다 짧다. 입구 효과로 완전 발달 유동 가정이 약해진다.' });
      if (reynolds > 1000) diagnostics.push({ level: 'warn', text: `레이놀즈 수 ${reynolds.toFixed(0)}: 층류 가정이 의심되는 영역이다.` });
      return { outputs: { flowMlMin, meanVelocityMmS, reynolds }, diagnostics };
    },
  },

  'diametral-fit-v1': {
    version: 1,
    title: '동심 원통 끼워맞춤의 틈새(명목 강체 치수)',
    vars: {
      holeMm: { label: '구멍 최소 지름 D', unit: 'mm', min: 0.1, max: 2000, default: 15 },
      shaftMm: { label: '축 최대 지름 d', unit: 'mm', min: 0.1, max: 2000, default: 15.05 },
      holeTolUm: { label: '구멍 공차 폭', unit: 'μm', min: 0, max: 1000, default: 0 },
      shaftTolUm: { label: '축 공차 폭', unit: 'μm', min: 0, max: 1000, default: 0 },
    },
    outputs: {
      diametralMm: { label: '지름 틈새 D − d', unit: 'mm', digits: 4 },
      radialMm: { label: '반경 틈새 (D − d)/2', unit: 'mm', digits: 4 },
      maxClearanceUm: { label: '최대 틈새 (D+T_h) − (d−T_s)', unit: 'μm', digits: 2 },
      minClearanceUm: { label: '최소 틈새 D − d', unit: 'μm', digits: 2 },
      fitCode: { label: '판정 코드(1 헐거움, 0 중간, −1 억지)', unit: '', digits: 0 },
    },
    assumptions: ['동심으로 놓인 강체 원통(편심·진원도·변형 무시)', '구멍은 D에서 D+T_h 사이, 축은 d−T_s에서 d 사이 치수', '밀폐·조립력 판정이 아니라 치수 관계만 계산'],
    evaluate(v) {
      const diametralMm = v.holeMm - v.shaftMm;
      const radialMm = diametralMm / 2;
      const minClearanceUm = diametralMm * 1000;
      const maxClearanceUm = minClearanceUm + v.holeTolUm + v.shaftTolUm;
      // 부동소수 잡음(예: 15 − 15.05)을 판정에 쓰지 않도록 0.001 μm 단위로 반올림
      const r = (x) => Math.round(x * 1000) / 1000;
      const fitCode = r(minClearanceUm) > 0 ? 1 : r(maxClearanceUm) < 0 ? -1 : 0;
      const diagnostics = [];
      if (Math.abs(diametralMm) > 0.05 * Math.min(v.holeMm, v.shaftMm)) diagnostics.push({ level: 'info', text: '지름 차가 지름의 5%를 넘는다. 끼워맞춤보다는 서로 다른 크기의 부품 관계에 가깝다.' });
      return { outputs: { diametralMm, radialMm, maxClearanceUm, minClearanceUm, fitCode }, diagnostics };
    },
  },

  'screw-lead-v1': {
    version: 1,
    title: '나사의 피치·줄 수·리드와 축 방향 이동',
    vars: {
      pitchMm: { label: '피치 P', unit: 'mm', min: 0.05, max: 50, default: 1.5 },
      starts: { label: '줄 수 n', unit: '줄', min: 1, max: 8, default: 2, integer: true },
      turns: { label: '회전 수', unit: '회전', min: -20, max: 20, default: 2 },
    },
    outputs: {
      leadMm: { label: '리드 l = nP', unit: 'mm/rev', digits: 4 },
      travelMm: { label: '축 방향 이동 z = l·θ/(2π)', unit: 'mm', digits: 4 },
      angleDeg: { label: '회전각 θ', unit: '°', digits: 1 },
    },
    assumptions: ['이상적 나사 운동(백래시·탄성 변형·미끄럼 없음)', '피치는 인접한 나사산 사이 거리, 리드는 한 바퀴당 전진 거리'],
    evaluate(v) {
      const leadMm = v.pitchMm * v.starts;
      const angleDeg = v.turns * 360;
      const travelMm = (leadMm * (angleDeg * DEG_RAD)) / (2 * Math.PI);
      return { outputs: { leadMm, travelMm, angleDeg }, diagnostics: [] };
    },
  },

  'rotation-2d-v1': {
    version: 1,
    title: '2차원 회전 변환 p′ = R(θ)p',
    vars: {
      x: { label: '점 p의 x', unit: '', min: -100, max: 100, default: 10 },
      y: { label: '점 p의 y', unit: '', min: -100, max: 100, default: 0 },
      angleDeg: { label: '회전각 θ(반시계 +)', unit: '°', min: -360, max: 360, default: 90 },
    },
    outputs: {
      xr: { label: "x′ = x cosθ − y sinθ", unit: '', digits: 4 },
      yr: { label: "y′ = x sinθ + y cosθ", unit: '', digits: 4 },
      norm: { label: '|p′| (= |p|, 회전은 길이 보존)', unit: '', digits: 4 },
      det: { label: 'det R(θ)', unit: '', digits: 4 },
    },
    assumptions: ['원점 기준 회전, 오른손 좌표계(x 오른쪽, y 위쪽)', '각도는 도(°) 입력을 라디안으로 바꿔 계산'],
    evaluate(v) {
      const t = v.angleDeg * DEG_RAD, c = Math.cos(t), s = Math.sin(t);
      const xr = c * v.x - s * v.y;
      const yr = s * v.x + c * v.y;
      return { outputs: { xr, yr, norm: Math.hypot(xr, yr), det: c * c + s * s }, diagnostics: [] };
    },
  },

  'revolve-profile-v1': {
    version: 1,
    title: '직사각형 반단면을 축 둘레로 회전한 회전체(파푸스 정리)',
    vars: {
      outerMm: { label: '바깥 반지름 R', unit: 'mm', min: 0.1, max: 1000, default: 10 },
      innerMm: { label: '안쪽 반지름 r', unit: 'mm', min: 0, max: 999, default: 0 },
      heightMm: { label: '높이 h', unit: 'mm', min: 0.1, max: 1000, default: 20 },
      sweepDeg: { label: '회전 각도', unit: '°', min: 1, max: 360, default: 360 },
    },
    outputs: {
      areaMm2: { label: '반단면 넓이 A = (R − r)h', unit: 'mm²', digits: 3 },
      centroidMm: { label: '도심 반지름 r̄ = (R + r)/2', unit: 'mm', digits: 3 },
      volumePappusMm3: { label: '부피(파푸스) V = A·r̄·φ', unit: 'mm³', digits: 2 },
      volumeDirectMm3: { label: '부피(직접) V = ½φ(R² − r²)h', unit: 'mm³', digits: 2 },
    },
    assumptions: ['반단면은 회전축과 겹치지 않는 직사각형(r ≥ 0)', '교육용 부피 계산이며 B-rep 형상 생성이 아님'],
    validate(v) { return v.innerMm < v.outerMm ? [] : ['안쪽 반지름 r은 바깥 반지름 R보다 작아야 한다']; },
    evaluate(v) {
      const phi = v.sweepDeg * DEG_RAD;
      const areaMm2 = (v.outerMm - v.innerMm) * v.heightMm;
      const centroidMm = (v.outerMm + v.innerMm) / 2;
      const volumePappusMm3 = areaMm2 * centroidMm * phi;
      const volumeDirectMm3 = 0.5 * phi * (v.outerMm ** 2 - v.innerMm ** 2) * v.heightMm;
      return { outputs: { areaMm2, centroidMm, volumePappusMm3, volumeDirectMm3 }, diagnostics: [] };
    },
  },
};

export class ModelInputError extends Error {}

/** 모델의 모든 변수 값을 채운다(누락은 모델 기본값). */
export function resolveVars(model, values = {}) {
  const out = {};
  for (const [k, spec] of Object.entries(model.vars)) out[k] = k in values ? values[k] : spec.default;
  return out;
}

/**
 * 안전한 평가 진입점: 입력 범위·유한성 검사 → evaluate → 출력 유한성 검사.
 * 반환: { outputs, diagnostics } 또는 ModelInputError throw
 */
export function evaluateModel(id, values = {}) {
  const model = MODELS[id];
  if (!model) throw new ModelInputError(`알 수 없는 모델: ${id}`);
  for (const k of Object.keys(values)) if (!(k in model.vars)) throw new ModelInputError(`${id}: 알 수 없는 입력 ${k}`);
  const v = resolveVars(model, values);
  for (const [k, spec] of Object.entries(model.vars)) {
    const x = v[k];
    if (typeof x !== 'number' || !Number.isFinite(x)) throw new ModelInputError(`${id}: ${k}는 유한한 숫자여야 한다`);
    if (x < spec.min || x > spec.max) throw new ModelInputError(`${id}: ${k}=${x}가 모델 유효 범위 ${spec.min}~${spec.max} 밖`);
    if (spec.integer && !Number.isInteger(x)) throw new ModelInputError(`${id}: ${k}는 정수여야 한다`);
  }
  const extra = model.validate ? model.validate(v) : [];
  if (extra.length) throw new ModelInputError(`${id}: ${extra.join('; ')}`);
  const r = model.evaluate(v);
  for (const key of Object.keys(model.outputs)) {
    if (!Number.isFinite(r.outputs[key])) throw new ModelInputError(`${id}: 출력 ${key}가 유한하지 않다`);
  }
  return { outputs: r.outputs, diagnostics: r.diagnostics || [] };
}

/** 한 변수를 범위에서 훑어 출력 곡선을 만든다(그래프용). 실패한 점은 건너뛴다. */
export function sweepModel(id, values, xKey, yKey, { min, max, samples = 60 } = {}) {
  const model = MODELS[id];
  const spec = model.vars[xKey];
  const lo = min ?? spec.min, hi = max ?? spec.max;
  const pts = [];
  const n = Math.max(2, Math.min(2000, samples));
  for (let i = 0; i < n; i++) {
    let x = lo + ((hi - lo) * i) / (n - 1);
    if (spec.integer) x = Math.round(x);
    try { pts.push([x, evaluateModel(id, { ...values, [xKey]: x }).outputs[yKey]]); } catch { /* 유효 범위 밖 점 제외 */ }
  }
  return pts;
}

/** 허용 오차 비교: |a−e| ≤ absTol + relTol·|e| */
export function withinTol(actual, expected, { absTol = 0, relTol = 0 } = {}) {
  return Math.abs(actual - expected) <= absTol + relTol * Math.abs(expected);
}

/** 숫자 표시(유효숫자·단위). 아주 작은 부동소수 잡음은 0으로 보인다. */
export function formatValue(x, digits = 4) {
  if (!Number.isFinite(x)) return '—';
  if (Math.abs(x) < 1e-12) return '0';
  const a = Math.abs(x);
  if (a !== 0 && (a < 1e-4 || a >= 1e9)) return x.toExponential(Math.max(1, Math.min(3, digits - 1)));
  return String(+x.toFixed(digits));
}
