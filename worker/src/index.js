// EKB 학습 노트 Worker (ADR-007·008). Cloudflare 무료 플랜 하나로:
//   /            학습 페이지(정적 파일, ../dist) — env.ASSETS
//   /api/me      로그인 사용자 확인
//   /api/state   학습 기록 읽기·쓰기(D1, 사용자별) — 기기 간 동기화
//   /api/feedback 30초 설명 AI 피드백(Workers AI, 키 없음)
//
// 인증: Cloudflare Access가 Worker 앞에서 로그인을 요구한다. 정적 파일을 쓰는 Worker에는 ctx.access가
// 전달되지 않으므로(공식 문서) Access가 붙이는 Cf-Access-Jwt-Assertion 토큰을 jose로 직접 검증한다
// (iss = 팀 도메인, aud = 애플리케이션 AUD, 서명 = 팀 공개키). 설정이 없으면 /api/*는 401(정적 페이지는 그대로).
//
// 남용 방지: 피드백은 로그인 사용자만, 구조화 입력만 받아 서버에서 프롬프트를 만들고(범용 LLM 중계 아님),
// 사용자별 60초 5회 제한. 무료 플랜은 하루 Neurons 한도를 넘으면 실패할 뿐 요금이 없다.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { feedbackPrompt, EXPLAIN_MIN, EXPLAIN_MAX } from '../../src/feedback-prompt.js';
import { sanitizeState } from '../../src/store.js';

export const LIMITS = { title: 200, objective: 300, objectives: 12, summary: 4000, stateBytes: 512 * 1024, feedbackBytes: 16384 };
const DEFAULT_MODEL = '@cf/google/gemma-4-26b-a4b-it';

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

// ---------- 인증 ----------
const jwksByTeam = new Map();
/** 기본 검증기: Access 애플리케이션 토큰(RS256) 검증 → payload */
export async function verifyAccessJwt(token, env) {
  const team = String(env.ACCESS_TEAM_DOMAIN).replace(/\/+$/, '');
  if (!jwksByTeam.has(team)) jwksByTeam.set(team, createRemoteJWKSet(new URL(`${team}/cdn-cgi/access/certs`)));
  const { payload } = await jwtVerify(token, jwksByTeam.get(team), { issuer: team, audience: env.ACCESS_AUD });
  return payload;
}

/** → { user: { id, email } } | { error, reason } */
export async function identify(request, env, verify = verifyAccessJwt) {
  const host = new URL(request.url).hostname;
  // 로컬 개발 전용(wrangler dev): .dev.vars의 DEV_USER. 배포 주소에서는 절대 쓰지 않는다.
  if (env.DEV_USER && (host === 'localhost' || host === '127.0.0.1')) return { user: { id: `dev:${env.DEV_USER}`, email: env.DEV_USER } };
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return { error: '로그인(Cloudflare Access)이 아직 설정되지 않았습니다.', reason: 'not_configured' };
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token) return { error: '로그인이 필요합니다.', reason: 'login' };
  try {
    const p = await verify(token, env);
    const id = typeof p.sub === 'string' && p.sub ? p.sub : typeof p.email === 'string' ? p.email.toLowerCase() : '';
    if (!id) return { error: '로그인 정보에 사용자 식별자가 없습니다.', reason: 'login' };
    return { user: { id, email: typeof p.email === 'string' ? p.email : '' } };
  } catch {
    return { error: '로그인 토큰이 유효하지 않습니다. 새로고침해 다시 로그인하세요.', reason: 'login' };
  }
}

// ---------- 학습 기록(D1) ----------
let ready = new WeakSet(); // 스키마를 확인한 DB 바인딩
async function ensureSchema(db) {
  if (ready.has(db)) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS state (user_id TEXT PRIMARY KEY, email TEXT NOT NULL DEFAULT \'\', data TEXT NOT NULL, saved_at TEXT, updated_at TEXT NOT NULL)').run();
  // AI 피드백 사용량: 사용자·날짜(UTC, Workers AI 무료 한도와 같은 기준)별 횟수
  await db.prepare('CREATE TABLE IF NOT EXISTS usage (user_id TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day))').run();
  ready.add(db);
}
export function resetSchemaFlag() { ready = new WeakSet(); } // 테스트용

const today = () => new Date().toISOString().slice(0, 10);
export const dailyLimit = (env) => Math.max(0, Number(env.DAILY_LIMIT ?? 30) || 0);
async function usedToday(env, user) {
  if (!env.DB) return 0;
  await ensureSchema(env.DB);
  const row = await env.DB.prepare('SELECT count FROM usage WHERE user_id = ?1 AND day = ?2').bind(user.id, today()).first();
  return row ? Number(row.count) : 0;
}
/** 오늘 사용량을 1 늘리고 늘린 값을 돌려준다(D1이 없으면 제한 없음 → 0) */
async function countUse(env, user) {
  if (!env.DB) return 0;
  await ensureSchema(env.DB);
  const row = await env.DB.prepare('INSERT INTO usage (user_id, day, count) VALUES (?1, ?2, 1) ON CONFLICT(user_id, day) DO UPDATE SET count = count + 1 RETURNING count')
    .bind(user.id, today()).first();
  return Number(row?.count || 0);
}

async function getState(env, user) {
  await ensureSchema(env.DB);
  const row = await env.DB.prepare('SELECT data, saved_at FROM state WHERE user_id = ?1').bind(user.id).first();
  if (!row) return json(200, { data: null, savedAt: null });
  let data = null; try { data = sanitizeState(JSON.parse(row.data)); } catch { /* 손상 시 비어 있는 것으로 */ }
  return json(200, { data, savedAt: row.saved_at });
}

async function putState(request, env, user) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > LIMITS.stateBytes) return json(413, { error: '학습 기록이 너무 큽니다.' });
  const raw = await request.text();
  if (raw.length > LIMITS.stateBytes) return json(413, { error: '학습 기록이 너무 큽니다.' });
  let parsed; try { parsed = JSON.parse(raw); } catch { return json(400, { error: '형식이 올바르지 않습니다.' }); }
  const clean = sanitizeState(parsed); // 클라이언트와 같은 함수로 정리(모르는 필드 버림)
  await ensureSchema(env.DB);
  const now = new Date().toISOString();
  await env.DB.prepare('INSERT INTO state (user_id, email, data, saved_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, data = excluded.data, saved_at = excluded.saved_at, updated_at = excluded.updated_at')
    .bind(user.id, user.email, JSON.stringify(clean), clean.savedAt, now).run();
  return json(200, { ok: true, savedAt: clean.savedAt });
}

// ---------- 피드백(Workers AI) ----------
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

/** 업스트림 SSE(바이트) → 단순 SSE: data: {"t"} … {"done":true} | {"error"} */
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

async function feedback(request, env, user) {
  if (Number(request.headers.get('content-length') || 0) > LIMITS.feedbackBytes) return json(413, { error: '요청이 너무 큽니다.' });
  if (env.RATE_LIMITER) {
    const { success } = await env.RATE_LIMITER.limit({ key: user.id });
    if (!success) return json(429, { error: '요청이 너무 잦습니다. 1분 뒤 다시 시도하세요.' });
  }
  let payload; try { payload = await request.json(); } catch { return json(400, { error: '요청 형식이 올바르지 않습니다.' }); }
  const v = validatePayload(payload);
  if (v.error) return json(400, { error: v.error });
  // 가입한 사람끼리 무료 AI 한도를 나눠 쓰므로 한 사람의 하루 사용 횟수를 제한한다.
  const limit = dailyLimit(env);
  if (limit && (await countUse(env, user)) > limit) return json(429, { error: `오늘 AI 피드백 ${limit}회를 모두 썼습니다. 내일(한국 시간 오전 9시 이후) 다시 시도하세요.`, reason: 'daily_limit' });
  let upstream;
  try {
    upstream = await env.AI.run(env.MODEL || DEFAULT_MODEL, {
      messages: [{ role: 'user', content: feedbackPrompt(v.a, v.text) }],
      stream: true,
      max_completion_tokens: Number(env.MAX_TOKENS || 3000),
      temperature: 0.3,
    });
  } catch (e) {
    const quota = /neuron|quota|limit|429|capacity/i.test(String(e?.message || e));
    return json(quota ? 429 : 502, { error: quota ? '오늘의 무료 AI 사용량을 다 썼습니다. 내일(한국 시간 오전 9시 이후) 다시 시도하세요.' : 'AI 모델 호출에 실패했습니다. 잠시 뒤 다시 시도하세요.' });
  }
  return new Response(normalizeStream(upstream), { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' } });
}

// ---------- 라우팅 ----------
/** 로그인 후 돌아갈 주소: 같은 사이트 안의 경로만 허용(//evil.com, https://… 차단) */
export function safeNext(next) {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\') || next.startsWith('/api/')) return '/';
  return next.slice(0, 500);
}

/** deps.verify: 토큰 검증기(테스트에서 바꿔 끼움) */
export function createHandler({ verify = verifyAccessJwt } = {}) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
      // 같은 출처 요청만(사이트와 API가 같은 주소). 다른 출처의 브라우저 요청은 Origin 헤더로 거른다.
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return json(403, { error: '허용되지 않은 출처입니다.' });

      const who = await identify(request, env, verify);
      if (!who.user) return json(401, { error: who.error, reason: who.reason });
      const { user } = who;
      const route = `${request.method} ${url.pathname}`;
      // 로그인 진입점: Access가 /api/*를 지키므로 여기까지 왔다면 로그인된 것. 원래 보던 페이지로 돌려보낸다.
      if (route === 'GET /api/login') return Response.redirect(new URL(safeNext(url.searchParams.get('next')), url.origin).toString(), 302);
      if (route === 'GET /api/me') {
        return json(200, { email: user.email, storage: !!env.DB, feedback: !!env.AI, model: env.MODEL_LABEL || '', dailyLimit: dailyLimit(env), usedToday: await usedToday(env, user) });
      }
      if (url.pathname === '/api/state') {
        if (!env.DB) return json(503, { error: '학습 기록 저장소(D1)가 연결되지 않았습니다.' });
        if (request.method === 'GET') return getState(env, user);
        if (request.method === 'PUT') return putState(request, env, user);
        return json(405, { error: '허용되지 않은 메서드입니다.' });
      }
      if (route === 'POST /api/feedback') {
        if (!env.AI) return json(503, { error: 'AI 피드백이 연결되지 않았습니다.' });
        return feedback(request, env, user);
      }
      return json(404, { error: 'not found' });
    },
  };
}

export default createHandler();
