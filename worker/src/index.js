// EKB 30초 설명 피드백 중계 Worker (ADR-007).
// 사이트(GitHub Pages)는 키 없이 이 Worker만 부른다. Worker는 Cloudflare Workers AI 바인딩(env.AI)으로
// 공개 모델을 호출하므로 관리할 API 키가 없다.
//
// 남용 방지(이 Worker는 범용 LLM 중계가 아니다):
//  1) 허용 출처(Origin)만 받는다(ALLOWED_ORIGINS).
//  2) 임의 프롬프트를 받지 않는다. 구조화된 필드(제목·학습 목표·핵심 요약·설명)만 받아 길이를 검사하고,
//     프롬프트는 사이트와 같은 함수(src/feedback-prompt.js)로 Worker 안에서 만든다.
//  3) IP별 호출 제한(Rate Limiting 바인딩, 대략적 제한).
//  4) 무료 플랜은 하루 Neurons 한도를 넘으면 실패할 뿐 요금이 생기지 않는다.
//
// 응답: text/event-stream. 모델별 스트림 형식 차이를 여기서 흡수해 단순한 형식으로 바꾼다.
//   data: {"t":"추가된 텍스트"}   …   data: {"done":true}   또는   data: {"error":"사용자용 문구"}
import { feedbackPrompt, EXPLAIN_MIN, EXPLAIN_MAX } from '../../src/feedback-prompt.js';

export const LIMITS = { title: 200, objective: 300, objectives: 12, summary: 4000 };
const DEFAULT_MODEL = '@cf/google/gemma-4-26b-a4b-it';

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });

export function allowedOrigin(origin, env) {
  const list = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return origin && list.includes(origin) ? origin : null;
}

function cors(origin) {
  return { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'Origin' };
}

/** 요청 본문 검사. 통과하면 { a, text }, 아니면 { error } */
export function validatePayload(p) {
  if (!p || typeof p !== 'object') return { error: '요청 형식이 올바르지 않습니다.' };
  const { title, objectives, summaryText, text } = p;
  if (typeof title !== 'string' || !title.trim() || title.length > LIMITS.title) return { error: '제목이 올바르지 않습니다.' };
  if (!Array.isArray(objectives) || !objectives.length || objectives.length > LIMITS.objectives
    || objectives.some((o) => typeof o !== 'string' || !o.trim() || o.length > LIMITS.objective)) return { error: '학습 목표가 올바르지 않습니다.' };
  if (typeof summaryText !== 'string' || summaryText.length > LIMITS.summary) return { error: '핵심 요약이 올바르지 않습니다.' };
  if (typeof text !== 'string') return { error: '설명이 없습니다.' };
  const t = text.trim();
  if (t.length < EXPLAIN_MIN) return { error: `${EXPLAIN_MIN}자 이상 써야 피드백할 수 있습니다.` };
  if (t.length > EXPLAIN_MAX) return { error: `설명은 ${EXPLAIN_MAX}자 이내로 써 주세요.` };
  return { a: { title: title.trim(), objectives: objectives.map((o) => o.trim()), summaryText }, text: t };
}

/** Workers AI 스트림의 data: 줄 하나 → 추가 텍스트(없으면 ''). 추론(reasoning) 조각은 버린다. */
export function textOfChunk(payload) {
  if (!payload || payload === '[DONE]') return '';
  let j; try { j = JSON.parse(payload); } catch { return ''; }
  if (typeof j.response === 'string') return j.response; // 구형 모델 형식
  const d = j.choices?.[0]?.delta;
  return typeof d?.content === 'string' ? d.content : '';
}

/** 업스트림 SSE(바이트) → 단순 SSE(바이트) 변환 스트림 */
export function normalizeStream(upstream) {
  const dec = new TextDecoder(); const enc = new TextEncoder();
  let buf = '', any = false;
  const emit = (ctl, obj) => ctl.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
  const handle = (ctl, line) => {
    if (!line.startsWith('data:')) return;
    const t = textOfChunk(line.slice(5).trim());
    if (t) { any = true; emit(ctl, { t }); }
  };
  return upstream.pipeThrough(new TransformStream({
    transform(chunk, ctl) {
      buf += dec.decode(chunk, { stream: true });
      const lines = buf.split(/\r?\n/); buf = lines.pop();
      for (const l of lines) handle(ctl, l);
    },
    flush(ctl) {
      if (buf) handle(ctl, buf);
      emit(ctl, any ? { done: true } : { error: '빈 응답을 받았습니다. 다시 시도하세요.' });
    },
  }));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = allowedOrigin(request.headers.get('origin'), env);
    if (url.pathname !== '/feedback') return json(404, { error: 'not found' });
    if (!origin) return json(403, { error: '허용되지 않은 출처입니다.' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== 'POST') return json(405, { error: 'POST만 받습니다.' }, cors(origin));
    if (Number(request.headers.get('content-length') || 0) > 16384) return json(413, { error: '요청이 너무 큽니다.' }, cors(origin));

    if (env.RATE_LIMITER) {
      const ip = request.headers.get('cf-connecting-ip') || 'unknown';
      const { success } = await env.RATE_LIMITER.limit({ key: ip });
      if (!success) return json(429, { error: '요청이 너무 잦습니다. 1분 뒤 다시 시도하세요.' }, cors(origin));
    }

    let payload; try { payload = await request.json(); } catch { return json(400, { error: '요청 형식이 올바르지 않습니다.' }, cors(origin)); }
    const v = validatePayload(payload);
    if (v.error) return json(400, { error: v.error }, cors(origin));

    let upstream;
    try {
      upstream = await env.AI.run(env.MODEL || DEFAULT_MODEL, {
        messages: [{ role: 'user', content: feedbackPrompt(v.a, v.text) }],
        stream: true,
        max_completion_tokens: Number(env.MAX_TOKENS || 3000),
        temperature: 0.3,
      });
    } catch (e) {
      const msg = String(e?.message || e);
      // 하루 무료 Neurons 소진 등은 사용자에게 한도 안내로 보인다
      const quota = /neuron|quota|limit|429|capacity/i.test(msg);
      return json(quota ? 429 : 502, { error: quota ? '오늘의 무료 AI 사용량을 다 썼습니다. 내일(한국 시간 오전 9시 이후) 다시 시도하세요.' : 'AI 모델 호출에 실패했습니다. 잠시 뒤 다시 시도하세요.' }, cors(origin));
    }
    return new Response(normalizeStream(upstream), { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', ...cors(origin) } });
  },
};
