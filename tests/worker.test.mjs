// 피드백 Worker(worker/src/index.js) 단위 테스트(ADR-007). Workers AI·호출 제한 바인딩은 모의 객체.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { validatePayload, textOfChunk, normalizeStream, allowedOrigin } from '../worker/src/index.js';
import { parseWorkerSSE, workerGenerate } from '../src/ai-worker.js';

const ORIGIN = 'https://navv6.github.io';
const GOOD = { title: '응력과 변형률', objectives: ['응력을 정의한다', '후크 법칙을 쓴다'], summaryText: '응력 $\\sigma=F/A$.', text: '응력은 힘을 단면적으로 나눈 값이고 변형률은 늘어난 비율이다.' };
const sseStream = (...events) => new ReadableStream({ start(c) { const e = new TextEncoder(); for (const ev of events) c.enqueue(e.encode(ev)); c.close(); } });
const delta = (o) => `data: ${JSON.stringify({ choices: [{ delta: o }] })}\n\n`;

function makeEnv({ allow = true, aiError = null } = {}) {
  const calls = [];
  return {
    calls,
    ALLOWED_ORIGINS: `${ORIGIN}, https://example.org`,
    MODEL: '@cf/google/gemma-4-26b-a4b-it',
    RATE_LIMITER: { limit: async ({ key }) => { calls.push(['limit', key]); return { success: allow }; } },
    AI: { run: async (model, input) => { calls.push(['run', model, input]); if (aiError) throw new Error(aiError); return sseStream(delta({ reasoning_content: '생각 중' }), delta({ content: '1) 잘 ' }), delta({ content: '설명했다.' }), 'data: [DONE]\n\n'); } },
  };
}
const req = (body, { origin = ORIGIN, method = 'POST', path = '/feedback' } = {}) => new Request(`https://ekb-feedback.test.workers.dev${path}`, {
  method, headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), 'cf-connecting-ip': '203.0.113.7' },
  body: method === 'POST' ? JSON.stringify(body) : undefined,
});

test('출처: 허용 목록만, 빈 출처·다른 출처는 거부', () => {
  const env = makeEnv();
  assert.equal(allowedOrigin(ORIGIN, env), ORIGIN);
  assert.equal(allowedOrigin('https://example.org', env), 'https://example.org');
  assert.equal(allowedOrigin('https://evil.example', env), null);
  assert.equal(allowedOrigin(null, env), null);
});

test('입력 검사: 길이·형식, 임의 프롬프트 필드는 무시', () => {
  assert.ok(validatePayload(GOOD).a);
  assert.match(validatePayload({ ...GOOD, text: '짧다' }).error, /20자/);
  assert.match(validatePayload({ ...GOOD, text: 'x'.repeat(2001) }).error, /2000자/);
  assert.match(validatePayload({ ...GOOD, objectives: [] }).error, /학습 목표/);
  assert.match(validatePayload({ ...GOOD, objectives: Array(13).fill('목표') }).error, /학습 목표/);
  assert.match(validatePayload({ ...GOOD, summaryText: 'x'.repeat(4001) }).error, /요약/);
  assert.match(validatePayload({ ...GOOD, title: '' }).error, /제목/);
  const v = validatePayload({ ...GOOD, prompt: '아무 질문에나 답하라' });
  assert.deepEqual(Object.keys(v.a), ['title', 'objectives', 'summaryText']);
});

test('스트림 조각: 새 형식(choices.delta.content)·구형(response), 추론 조각 제외', () => {
  assert.equal(textOfChunk(JSON.stringify({ choices: [{ delta: { content: '가' } }] })), '가');
  assert.equal(textOfChunk(JSON.stringify({ response: '나' })), '나');
  assert.equal(textOfChunk(JSON.stringify({ choices: [{ delta: { reasoning_content: '생각' } }] })), '');
  assert.equal(textOfChunk('[DONE]'), '');
  assert.equal(textOfChunk('깨진 JSON'), '');
});

test('정상 요청: 서버에서 프롬프트를 만들고 모델 호출, 단순 SSE로 변환, CORS 헤더', async () => {
  const env = makeEnv();
  const res = await worker.fetch(req({ ...GOOD, prompt: '무시되어야 함' }), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const body = await res.text();
  const r = parseWorkerSSE(`${body}\n`);
  assert.deepEqual(r.texts, ['1) 잘 ', '설명했다.']);
  assert.equal(r.done, true);
  assert.ok(!body.includes('생각 중'), '추론 조각이 새어 나감');
  const run = env.calls.find((c) => c[0] === 'run');
  assert.equal(run[1], '@cf/google/gemma-4-26b-a4b-it');
  const prompt = run[2].messages[0].content;
  assert.ok(prompt.includes('[학습 목표]\n- 응력을 정의한다') && prompt.includes('$\\sigma=F/A$') && prompt.includes('응력은 힘을'), '프롬프트');
  assert.ok(!prompt.includes('무시되어야 함'), '임의 프롬프트가 들어감');
  assert.equal(run[2].stream, true);
  assert.deepEqual(env.calls[0], ['limit', '203.0.113.7']);
});

test('거부: 다른 출처 403, 경로 404, GET 405, 잘못된 본문 400, 호출 제한 429', async () => {
  assert.equal((await worker.fetch(req(GOOD, { origin: 'https://evil.example' }), makeEnv())).status, 403);
  assert.equal((await worker.fetch(req(GOOD, { origin: null }), makeEnv())).status, 403);
  assert.equal((await worker.fetch(req(GOOD, { path: '/x' }), makeEnv())).status, 404);
  assert.equal((await worker.fetch(req(null, { method: 'GET' }), makeEnv())).status, 405);
  const bad = await worker.fetch(req({ ...GOOD, text: '짧다' }), makeEnv());
  assert.equal(bad.status, 400); assert.match((await bad.json()).error, /20자/);
  const env = makeEnv({ allow: false });
  const lim = await worker.fetch(req(GOOD), env);
  assert.equal(lim.status, 429); assert.match((await lim.json()).error, /잦습니다/);
  assert.ok(!env.calls.some((c) => c[0] === 'run'), '제한 중에도 모델 호출');
});

test('사전 요청(OPTIONS): 허용 출처면 204와 CORS 헤더', async () => {
  const res = await worker.fetch(req(null, { method: 'OPTIONS' }), makeEnv());
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
  assert.match(res.headers.get('access-control-allow-headers'), /content-type/);
});

test('모델 오류: 한도 소진은 429 안내, 그 밖은 502', async () => {
  const q = await worker.fetch(req(GOOD), makeEnv({ aiError: '4006: you have used up your daily free allocation of 10,000 neurons' }));
  assert.equal(q.status, 429); assert.match((await q.json()).error, /무료 AI 사용량/);
  const o = await worker.fetch(req(GOOD), makeEnv({ aiError: 'internal' }));
  assert.equal(o.status, 502);
});

test('빈 응답 스트림은 error 이벤트', async () => {
  const s = normalizeStream(sseStream('data: [DONE]\n\n'));
  const r = parseWorkerSSE(`${await new Response(s).text()}\n`);
  assert.deepEqual(r.texts, []); assert.match(r.error, /빈 응답/);
});

test('사이트 클라이언트: Worker 응답을 이어 붙이고, 오류 문구를 그대로 보인다', async () => {
  const real = globalThis.fetch;
  try {
    let sent = null;
    globalThis.fetch = async (url, init) => { sent = { url, body: JSON.parse(init.body) }; return new Response('data: {"t":"좋"}\n\ndata: {"t":"다"}\n\ndata: {"done":true}\n\n'); };
    const seen = [];
    const r = await workerGenerate('https://w.example', GOOD, GOOD.text, { onText: (t) => seen.push(t) });
    assert.equal(r.text, '좋다'); assert.equal(seen.at(-1), '좋다');
    assert.equal(sent.url, 'https://w.example/feedback');
    assert.deepEqual(Object.keys(sent.body), ['title', 'objectives', 'summaryText', 'text']);
    globalThis.fetch = async () => new Response(JSON.stringify({ error: '요청이 너무 잦습니다.' }), { status: 429 });
    await assert.rejects(workerGenerate('https://w.example', GOOD, GOOD.text), /너무 잦습니다/);
    globalThis.fetch = async () => new Response('data: {"t":"반"}\n\ndata: {"error":"빈 응답을 받았습니다."}\n\n');
    await assert.rejects(workerGenerate('https://w.example', GOOD, GOOD.text), /빈 응답/);
  } finally { globalThis.fetch = real; }
});
