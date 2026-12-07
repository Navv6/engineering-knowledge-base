// viz 블록 의미 검증(빌드 타임, Node). 구조 검사는 schemas/visualization.schema.json(Ajv)이 먼저 수행한다.
// 이 파일은 Ajv가 표현하기 어려운 규칙을 검사한다: 등록 유형/모델 조합, 모델 유효 범위와 단위,
// min ≤ default ≤ max, 상수 범위, 출력 키, 그래프 키, 위험 문자열, 크기 제한, 검산(checks).
import { MODELS, evaluateModel, withinTol } from './models.js';
import { TYPE_BY_ID } from './catalog.js';
import fs from 'node:fs';
import Ajv2020Mod from 'ajv/dist/2020.js';

const Ajv2020 = Ajv2020Mod.default || Ajv2020Mod;
export const VIZ_SCHEMA = JSON.parse(fs.readFileSync(new URL('../../schemas/visualization.schema.json', import.meta.url), 'utf8'));
const ajvValidate = new Ajv2020({ allErrors: true, strict: true }).compile(VIZ_SCHEMA);

/** 원문 JSON 문자열 → 구조(Ajv) + 의미 검사. 반환: { cfg, errors, warnings, defaults } */
export function validateVizBlock(raw) {
  let cfg;
  try { cfg = JSON.parse(raw); } catch (e) { return { cfg: null, errors: [`JSON 오류: ${e.message}`], warnings: [] }; }
  if (!ajvValidate(cfg)) {
    return { cfg, errors: ajvValidate.errors.map((e) => `구조 오류 ${e.instancePath || '/'} ${e.message}${e.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ''}`), warnings: [] };
  }
  return { cfg, ...validateVizSemantics(cfg, raw) };
}

export const VIZ_LIMITS = { bytes: 32 * 1024, params: 8, samples: 2000, stepsPerRange: 10000 };
const KEYS_LEGACY = new Set(['schemaVersion', 'id', 'type', 'title', 'objective', 'fallback', 'caption', 'assumptions']);
const DANGER = [/[<>]/, /javascript:/i, /:\/\//, /\bon\w+\s*=/i, /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/];

function texts(cfg) {
  const out = [];
  for (const k of ['title', 'objective', 'fallback', 'caption']) if (typeof cfg[k] === 'string') out.push([k, cfg[k]]);
  (cfg.assumptions || []).forEach((s, i) => out.push([`assumptions[${i}]`, s]));
  (cfg.parameters || []).forEach((p, i) => { if (p.label) out.push([`parameters[${i}].label`, p.label]); if (p.unit) out.push([`parameters[${i}].unit`, p.unit]); });
  return out;
}

/**
 * @param cfg 파싱된 JSON
 * @param raw 원문(크기 검사)
 * @returns {{errors: string[], warnings: string[], defaults?: object}}
 */
export function validateVizSemantics(cfg, raw = '') {
  const errors = []; const warnings = [];
  if (Buffer.byteLength(raw || JSON.stringify(cfg), 'utf8') > VIZ_LIMITS.bytes) errors.push(`블록 크기가 ${VIZ_LIMITS.bytes / 1024} KiB를 넘는다`);
  for (const [k, s] of texts(cfg)) for (const re of DANGER) if (re.test(s)) { errors.push(`${k}: 허용하지 않는 문자열(HTML·URL·스크립트·제어 문자) — ${String(s).slice(0, 40)}`); break; }

  const type = TYPE_BY_ID[cfg.type];
  if (!type) { errors.push(`등록되지 않은 유형: ${cfg.type}`); return { errors, warnings }; }
  if (type.status === 'planned') { errors.push(`유형 ${cfg.type}은 아직 계획(planned) 상태라 사용할 수 없다. 글은 정적 설명으로 작성하고 runs notes에 제안을 남긴다`); return { errors, warnings }; }

  if (type.status === 'legacy') {
    for (const k of Object.keys(cfg)) if (!KEYS_LEGACY.has(k)) errors.push(`레거시 유형 ${cfg.type}에는 ${k}를 쓸 수 없다(기존 시각화의 고정 동작을 그대로 사용)`);
    return { errors, warnings };
  }

  // enabled: 모델 필수
  const model = MODELS[cfg.model];
  if (!cfg.model || !model) { errors.push(`모델 없음 또는 미등록: ${cfg.model}`); return { errors, warnings }; }
  if (!type.models.includes(cfg.model)) { errors.push(`유형 ${cfg.type}에 허용되지 않은 모델 ${cfg.model} (허용: ${type.models.join(', ')})`); return { errors, warnings }; }
  for (const k of ['parameters', 'outputs', 'assumptions', 'checks']) if (!Array.isArray(cfg[k]) || !cfg[k].length) errors.push(`${k}가 필요하다`);
  if (errors.length) return { errors, warnings };

  const seen = new Set();
  for (const p of cfg.parameters) {
    const spec = model.vars[p.key];
    const where = `parameters.${p.key}`;
    if (!spec) { errors.push(`${where}: 모델 ${cfg.model}의 입력이 아니다 (가능: ${Object.keys(model.vars).join(', ')})`); continue; }
    if (seen.has(p.key)) errors.push(`${where}: 중복`);
    seen.add(p.key);
    if (p.unit !== undefined && p.unit !== spec.unit) errors.push(`${where}: 단위 ${p.unit}는 모델 단위 ${spec.unit || '(무차원)'}와 다르다`);
    if (!(p.min <= p.default && p.default <= p.max)) errors.push(`${where}: min ≤ default ≤ max가 아니다`);
    if (p.min >= p.max) errors.push(`${where}: min < max가 아니다`);
    if (p.min < spec.min || p.max > spec.max) errors.push(`${where}: 범위 ${p.min}~${p.max}가 모델 유효 범위 ${spec.min}~${spec.max}를 넘는다`);
    if (!(p.step > 0)) errors.push(`${where}: step은 0보다 커야 한다`);
    else if ((p.max - p.min) / p.step > VIZ_LIMITS.stepsPerRange) errors.push(`${where}: 눈금 수가 ${VIZ_LIMITS.stepsPerRange}개를 넘는다`);
    if (spec.integer && ![p.min, p.max, p.default, p.step].every(Number.isInteger)) errors.push(`${where}: 정수 변수다`);
  }
  for (const [k, v] of Object.entries(cfg.constants || {})) {
    const spec = model.vars[k];
    if (!spec) errors.push(`constants.${k}: 모델 입력이 아니다`);
    else if (seen.has(k)) errors.push(`constants.${k}: 슬라이더 매개변수와 겹친다`);
    else if (v < spec.min || v > spec.max) errors.push(`constants.${k}=${v}: 모델 유효 범위 ${spec.min}~${spec.max} 밖`);
  }
  for (const o of cfg.outputs) if (!model.outputs[o]) errors.push(`outputs: ${o}는 모델 출력이 아니다 (가능: ${Object.keys(model.outputs).join(', ')})`);
  if (cfg.plot) {
    if (!seen.has(cfg.plot.x)) errors.push(`plot.x(${cfg.plot.x})는 슬라이더 매개변수여야 한다`);
    if (!model.outputs[cfg.plot.y]) errors.push(`plot.y(${cfg.plot.y})는 모델 출력이어야 한다`);
  }
  if (errors.length) return { errors, warnings };

  // 기본 상태 계산(정적 대체 표시에 사용) + 검산
  const base = { ...(cfg.constants || {}) };
  for (const p of cfg.parameters) base[p.key] = p.default;
  let defaults;
  try { defaults = evaluateModel(cfg.model, base); } catch (e) { errors.push(`기본값 계산 실패: ${e.message}`); return { errors, warnings }; }
  let hasDefaultCheck = false;
  cfg.checks.forEach((c, i) => {
    const where = `checks[${i}]`;
    const unknown = Object.keys(c.inputs).filter((k) => !seen.has(k));
    if (unknown.length) { errors.push(`${where}: 슬라이더가 아닌 입력 ${unknown.join(', ')}`); return; }
    for (const k of Object.keys(c.expected)) if (!model.outputs[k]) errors.push(`${where}: ${k}는 모델 출력이 아니다`);
    const inputs = { ...base, ...c.inputs };
    if (cfg.parameters.every((p) => inputs[p.key] === p.default)) hasDefaultCheck = true;
    const outOfSlider = cfg.parameters.filter((p) => inputs[p.key] < p.min || inputs[p.key] > p.max).map((p) => p.key);
    if (outOfSlider.length) errors.push(`${where}: 슬라이더 범위 밖 입력 ${outOfSlider.join(', ')}`);
    const tol = { absTol: c.absTol ?? 0, relTol: c.relTol ?? 0 };
    if (!tol.absTol && !tol.relTol) tol.relTol = 1e-9, tol.absTol = 1e-12;
    let r;
    try { r = evaluateModel(cfg.model, inputs); } catch (e) { errors.push(`${where}: 계산 실패 — ${e.message}`); return; }
    for (const [k, e] of Object.entries(c.expected)) {
      if (!model.outputs[k]) continue;
      if (!withinTol(r.outputs[k], e, tol)) errors.push(`${where}: ${k} 기대 ${e}, 실제 ${r.outputs[k]} (허용 abs ${tol.absTol}, rel ${tol.relTol})`);
    }
  });
  if (!hasDefaultCheck) errors.push('checks에 기본값 상태(모든 슬라이더 default) 검산이 최소 1개 필요하다 — 본문·fallback 수치와 계산 일치 확인');
  return { errors, warnings, defaults };
}
