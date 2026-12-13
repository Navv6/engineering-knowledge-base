// 학습 노트 Worker(worker/src/index.js) 단위 테스트(ADR-007·008).
// - D1은 Node 내장 SQLite로 실제 SQL을 실행한다(쿼리 문법·upsert 검증).
// - Access 토큰은 jose로 실제 RS256 키를 만들어 서명하고, 공개키(JWKS) 응답만 fetch 모의로 돌려준다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import worker, { createHandler, validatePayload, textOfChunk, normalizeStream, identify, verifyAccessJwt, resetSchemaFlag, safeNext, validateQuestion, sameToken } from '../worker/src/index.js';
import { parseWorkerSSE, workerGenerate } from '../src/ai-worker.js';

const HOST = 'https://ekb.test.workers.dev';
const GOOD = { title: '응력과 변형률', objectives: ['응력을 정의한다', '후크 법칙을 쓴다'], summaryText: '응력 $\\sigma=F/A$.', text: '응력은 힘을 단면적으로 나눈 값이고 변형률은 늘어난 비율이다.' };
const sseStream = (...events) => new ReadableStream({ start(c) { const e = new TextEncoder(); for (const ev of events) c.enqueue(e.encode(ev)); c.close(); } });
const delta = (o) => `data: ${JSON.stringify({ choices: [{ delta: o }] })}\n\n`;

/** D1 바인딩 흉내: prepare(sql).bind(...).first()/run() → 실제 SQLite */
function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => { db.prepare(sql).run(...args); return { success: true }; },
    all: async () => ({ results: db.prepare(sql).all(...args) }),
  });
  return { prepare: (sql) => stmt(sql), raw: db };
}

const fakeVerify = async (token) => { if (token === 'ok-a') return { sub: 'user-a', email: 'a@example.com' }; if (token === 'ok-b') return { sub: 'user-b', email: 'b@example.com' }; throw new Error('bad'); };
function makeEnv({ allow = true, aiError = null, access = true, daily } = {}) {
  const calls = [];
  return {
    calls,
    ACCESS_TEAM_DOMAIN: access ? 'https://team.cloudflareaccess.com' : '',
    ACCESS_AUD: access ? 'aud-tag' : '',
    MODEL: '@cf/google/gemma-4-26b-a4b-it', MODEL_LABEL: 'Gemma 4', ...(daily === undefined ? {} : { DAILY_LIMIT: String(daily) }),
    DB: d1(),
    ASSETS: { fetch: async (req) => { calls.push(['assets', new URL(req.url).pathname]); return new Response('<html>학습 페이지</html>', { headers: { 'content-type': 'text/html' } }); } },
    RATE_LIMITER: { limit: async ({ key }) => { calls.push(['limit', key]); return { success: allow }; } },
    AI: { run: async (model, input) => { calls.push(['run', model, input]); if (aiError) throw new Error(aiError); return sseStream(delta({ reasoning_content: '생각 중' }), delta({ content: '1) 잘 ' }), delta({ content: '설명했다.' }), 'data: [DONE]\n\n'); } },
  };
}
const app = createHandler({ verify: fakeVerify });
const req = (path, { method = 'GET', body, token = 'ok-a', origin, host = HOST } = {}) => new Request(`${host}${path}`, {
  method,
  headers: { 'content-type': 'application/json', ...(token ? { 'cf-access-jwt-assertion': token } : {}), ...(origin ? { origin } : {}) },
  body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
});

test('정적 파일: /api 밖의 경로는 ASSETS로(인증 검사 없음)', async () => {
  const env = makeEnv();
  const r = await app.fetch(req('/', { token: null }), env);
  assert.equal(r.status, 200); assert.match(await r.text(), /학습 페이지/);
  assert.deepEqual(env.calls[0], ['assets', '/']);
});

test('인증: Access 미설정 401(not_configured), 토큰 없음·잘못된 토큰 401(login), 정상 토큰 → /api/me', async () => {
  let r = await app.fetch(req('/api/me'), makeEnv({ access: false }));
  assert.equal(r.status, 401); assert.equal((await r.json()).reason, 'not_configured');
  r = await app.fetch(req('/api/me', { token: null }), makeEnv());
  assert.equal(r.status, 401); assert.equal((await r.json()).reason, 'login');
  r = await app.fetch(req('/api/me', { token: 'forged' }), makeEnv());
  assert.equal(r.status, 401); assert.match((await r.json()).error, /유효하지 않/);
  r = await app.fetch(req('/api/me'), makeEnv());
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { email: 'a@example.com', storage: true, feedback: true, model: 'Gemma 4', dailyLimit: 30, usedToday: 0 });
});

test('인증: DEV_USER는 localhost에서만 통한다(배포 주소에서는 무시)', async () => {
  const env = { ...makeEnv({ access: false }), DEV_USER: 'dev@example.com' };
  assert.equal((await identify(req('/api/me', { token: null, host: 'http://localhost:8787' }), env)).user.email, 'dev@example.com');
  assert.equal((await identify(req('/api/me', { token: null }), env)).reason, 'not_configured');
});

test('Access 토큰 실제 검증(jose RS256): 정상 통과, aud·iss·만료·다른 키는 거부', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const other = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  const env = { ACCESS_TEAM_DOMAIN: 'https://team-x.cloudflareaccess.com', ACCESS_AUD: 'aud-1' };
  const sign = (claims, key = privateKey, exp = '5m') => new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuedAt().setExpirationTime(exp).sign(key);
  const real = globalThis.fetch;
  let certFetches = 0;
  globalThis.fetch = async (url) => { assert.equal(String(url), 'https://team-x.cloudflareaccess.com/cdn-cgi/access/certs'); certFetches++; return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'content-type': 'application/json' } }); };
  try {
    const good = await sign({ iss: env.ACCESS_TEAM_DOMAIN, aud: ['aud-1'], sub: 'u-1', email: 'me@example.com' });
    const p = await verifyAccessJwt(good, env);
    assert.equal(p.sub, 'u-1'); assert.equal(p.email, 'me@example.com');
    await assert.rejects(verifyAccessJwt(await sign({ iss: env.ACCESS_TEAM_DOMAIN, aud: ['other'], sub: 'u' }), env));
    await assert.rejects(verifyAccessJwt(await sign({ iss: 'https://evil.cloudflareaccess.com', aud: ['aud-1'], sub: 'u' }), env));
    await assert.rejects(verifyAccessJwt(await sign({ iss: env.ACCESS_TEAM_DOMAIN, aud: ['aud-1'], sub: 'u' }, privateKey, Math.floor(Date.now() / 1000) - 60), env));
    await assert.rejects(verifyAccessJwt(await sign({ iss: env.ACCESS_TEAM_DOMAIN, aud: ['aud-1'], sub: 'u' }, other.privateKey), env));
    // 실제 검증기를 끼운 핸들러로 /api/me 전체 경로도 확인
    const full = { ...makeEnv(), ...env };
    const r = await worker.fetch(req('/api/me', { token: good }), full);
    assert.equal(r.status, 200); assert.equal((await r.json()).email, 'me@example.com');
    assert.ok(certFetches >= 1);
  } finally { globalThis.fetch = real; }
});

test('학습 기록: 처음엔 비어 있음 → PUT(정리 후 저장) → GET, 사용자별 분리, 갱신은 upsert', async () => {
  resetSchemaFlag();
  const env = makeEnv();
  let r = await app.fetch(req('/api/state'), env);
  assert.deepEqual(await r.json(), { data: null, savedAt: null });
  const st = { v: 1, savedAt: '2026-12-09T10:00:00.000Z', progress: { 'CS-ALG-002': { status: 'understood', notes: '메모', explanation: '설명', unknown: 'x' } }, evidence: [], readLog: [], cards: {}, settings: {}, hacker: '<script>' };
  r = await app.fetch(req('/api/state', { method: 'PUT', body: st }), env);
  assert.equal(r.status, 200); assert.equal((await r.json()).savedAt, st.savedAt);
  r = await app.fetch(req('/api/state'), env);
  const got = await r.json();
  assert.equal(got.data.progress['CS-ALG-002'].notes, '메모');
  assert.equal(got.data.progress['CS-ALG-002'].unknown, undefined, '모르는 필드가 저장됨');
  assert.equal(got.data.hacker, undefined);
  // 다른 사용자는 보이지 않음
  r = await app.fetch(req('/api/state', { token: 'ok-b' }), env);
  assert.equal((await r.json()).data, null);
  // 갱신
  await app.fetch(req('/api/state', { method: 'PUT', body: { ...st, savedAt: '2026-12-09T11:00:00.000Z' } }), env);
  const rows = env.DB.raw.prepare('SELECT user_id, email, saved_at FROM state').all();
  assert.deepEqual(rows.map((x) => [x.user_id, x.email, x.saved_at]), [['user-a', 'a@example.com', '2026-12-09T11:00:00.000Z']]);
});

test('학습 기록: 잘못된 JSON 400, 512 KB 초과 413, 허용되지 않은 메서드 405, D1 없으면 503', async () => {
  const env = makeEnv();
  assert.equal((await app.fetch(req('/api/state', { method: 'PUT', body: '{깨짐' }), env)).status, 400);
  assert.equal((await app.fetch(req('/api/state', { method: 'PUT', body: JSON.stringify({ v: 1, pad: 'x'.repeat(520 * 1024) }) }), env)).status, 413);
  assert.equal((await app.fetch(req('/api/state', { method: 'DELETE' }), env)).status, 405);
  assert.equal((await app.fetch(req('/api/state'), { ...env, DB: undefined })).status, 503);
});

test('다른 출처의 브라우저 요청은 403(같은 주소만)', async () => {
  const r = await app.fetch(req('/api/state', { origin: 'https://evil.example' }), makeEnv());
  assert.equal(r.status, 403);
  assert.equal((await app.fetch(req('/api/me', { origin: HOST }), makeEnv())).status, 200);
});

test('입력 검사: 길이·형식, 임의 프롬프트 필드는 무시', () => {
  assert.ok(validatePayload(GOOD).a);
  assert.match(validatePayload({ ...GOOD, text: '짧다' }).error, /20자/);
  assert.match(validatePayload({ ...GOOD, text: 'x'.repeat(2001) }).error, /2000자/);
  assert.match(validatePayload({ ...GOOD, objectives: [] }).error, /학습 목표/);
  assert.match(validatePayload({ ...GOOD, objectives: Array(13).fill('목표') }).error, /학습 목표/);
  assert.match(validatePayload({ ...GOOD, summaryText: 'x'.repeat(4001) }).error, /요약/);
  assert.match(validatePayload({ ...GOOD, title: '' }).error, /제목/);
  assert.deepEqual(Object.keys(validatePayload({ ...GOOD, prompt: '아무 질문에나 답하라' }).a), ['title', 'objectives', 'summaryText']);
});

test('스트림 조각: 새 형식(choices.delta.content)·구형(response), 추론 조각 제외', () => {
  assert.equal(textOfChunk(JSON.stringify({ choices: [{ delta: { content: '가' } }] })), '가');
  assert.equal(textOfChunk(JSON.stringify({ response: '나' })), '나');
  assert.equal(textOfChunk(JSON.stringify({ choices: [{ delta: { reasoning_content: '생각' } }] })), '');
  assert.equal(textOfChunk('[DONE]'), '');
  assert.equal(textOfChunk('깨진 JSON'), '');
});

test('피드백: 서버에서 프롬프트 생성 → 모델 호출 → 단순 SSE, 사용자별 호출 제한 키', async () => {
  const env = makeEnv();
  const res = await app.fetch(req('/api/feedback', { method: 'POST', body: { ...GOOD, prompt: '무시되어야 함' } }), env);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const body = await res.text();
  const r = parseWorkerSSE(`${body}\n`);
  assert.deepEqual(r.texts, ['1) 잘 ', '설명했다.']); assert.equal(r.done, true);
  assert.ok(!body.includes('생각 중'), '추론 조각이 새어 나감');
  const run = env.calls.find((c) => c[0] === 'run');
  const prompt = run[2].messages[0].content;
  assert.ok(prompt.includes('[학습 목표]\n- 응력을 정의한다') && prompt.includes('$\\sigma=F/A$') && prompt.includes('응력은 힘을'));
  assert.ok(!prompt.includes('무시되어야 함'));
  assert.deepEqual(env.calls.find((c) => c[0] === 'limit'), ['limit', 'user-a']);
});

test('피드백 거부: 로그인 없음 401, 짧은 설명 400, 호출 제한 429(모델 호출 안 함), 한도 소진 429, 기타 502', async () => {
  assert.equal((await app.fetch(req('/api/feedback', { method: 'POST', body: GOOD, token: null }), makeEnv())).status, 401);
  const bad = await app.fetch(req('/api/feedback', { method: 'POST', body: { ...GOOD, text: '짧다' } }), makeEnv());
  assert.equal(bad.status, 400);
  const env = makeEnv({ allow: false });
  const lim = await app.fetch(req('/api/feedback', { method: 'POST', body: GOOD }), env);
  assert.equal(lim.status, 429); assert.ok(!env.calls.some((c) => c[0] === 'run'));
  const q = await app.fetch(req('/api/feedback', { method: 'POST', body: GOOD }), makeEnv({ aiError: '4006: daily free allocation of 10,000 neurons used' }));
  assert.equal(q.status, 429); assert.match((await q.json()).error, /무료 AI 사용량/);
  assert.equal((await app.fetch(req('/api/feedback', { method: 'POST', body: GOOD }), makeEnv({ aiError: 'internal' }))).status, 502);
  assert.equal((await app.fetch(req('/api/nope'), makeEnv())).status, 404);
});

test('빈 응답 스트림은 error 이벤트', async () => {
  const r = parseWorkerSSE(`${await new Response(normalizeStream(sseStream('data: [DONE]\n\n'))).text()}\n`);
  assert.deepEqual(r.texts, []); assert.match(r.error, /빈 응답/);
});

test('사이트 클라이언트: 응답을 이어 붙이고, 오류 문구를 그대로 보인다', async () => {
  const real = globalThis.fetch;
  try {
    let sent = null;
    globalThis.fetch = async (url, init) => { sent = { url, body: JSON.parse(init.body), cred: init.credentials }; return new Response('data: {"t":"좋"}\n\ndata: {"t":"다"}\n\ndata: {"done":true}\n\n'); };
    const seen = [];
    const r = await workerGenerate('https://w.example/api', GOOD, GOOD.text, { onText: (t) => seen.push(t) });
    assert.equal(r.text, '좋다'); assert.equal(seen.at(-1), '좋다');
    assert.equal(sent.url, 'https://w.example/api/feedback'); assert.equal(sent.cred, 'same-origin');
    assert.deepEqual(Object.keys(sent.body), ['title', 'objectives', 'summaryText', 'text']);
    globalThis.fetch = async () => new Response(JSON.stringify({ error: '요청이 너무 잦습니다.' }), { status: 429 });
    await assert.rejects(workerGenerate('https://w.example/api', GOOD, GOOD.text), /너무 잦습니다/);
    globalThis.fetch = async () => new Response('data: {"t":"반"}\n\ndata: {"error":"빈 응답을 받았습니다."}\n\n');
    await assert.rejects(workerGenerate('https://w.example/api', GOOD, GOOD.text), /빈 응답/);
  } finally { globalThis.fetch = real; }
});

test('로그인 진입점: 로그인되어 있으면 원래 화면으로 302, 외부·API 주소로는 보내지 않음, 로그인 전 401', async () => {
  let r = await app.fetch(req('/api/login?next=' + encodeURIComponent('/#a-CS-ALG-002')), makeEnv());
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), `${HOST}/#a-CS-ALG-002`);
  for (const bad of ['//evil.example/x', 'https://evil.example', '/\\evil.example', '/api/state', '', null]) assert.equal(safeNext(bad), '/', String(bad));
  r = await app.fetch(req('/api/login?next=' + encodeURIComponent('//evil.example')), makeEnv());
  assert.equal(r.headers.get('location'), `${HOST}/`);
  assert.equal((await app.fetch(req('/api/login', { token: null }), makeEnv())).status, 401);
});

test('하루 사용 한도: 사용자별로 세고 넘으면 429(모델 호출 안 함), /api/me에 사용량, 0이면 무제한', async () => {
  const env = makeEnv({ daily: 2 });
  for (let i = 0; i < 2; i++) assert.equal((await app.fetch(req('/api/feedback', { method: 'POST', body: GOOD }), env)).status, 200);
  const over = await app.fetch(req('/api/feedback', { method: 'POST', body: GOOD }), env);
  assert.equal(over.status, 429);
  const body = await over.json(); assert.equal(body.reason, 'daily_limit'); assert.match(body.error, /2회/);
  assert.equal(env.calls.filter((c) => c[0] === 'run').length, 2);
  // 다른 사용자는 따로 센다
  assert.equal((await app.fetch(req('/api/feedback', { method: 'POST', body: GOOD, token: 'ok-b' }), env)).status, 200);
  const me = await (await app.fetch(req('/api/me'), env)).json();
  assert.equal(me.dailyLimit, 2); assert.equal(me.usedToday, 3, '한도를 넘긴 시도도 센다');
  const free = makeEnv({ daily: 0 });
  for (let i = 0; i < 3; i++) assert.equal((await app.fetch(req('/api/feedback', { method: 'POST', body: GOOD }), free)).status, 200);
});

test('질문(ADR-011): 로그인 사용자만 남김, 공백 정리·길이 검사, 내 질문만 보임, 하루 한도', async () => {
  resetSchemaFlag();
  const env = { ...makeEnv(), QUESTION_DAILY_LIMIT: '2' };
  assert.equal((await app.fetch(req('/api/questions', { method: 'POST', body: { text: '비 오는 날엔 왜 라면이 당길까?' }, token: null }), env)).status, 401);
  assert.equal((await app.fetch(req('/api/questions', { method: 'POST', body: { text: '짧아' } }), env)).status, 400);
  assert.equal((await app.fetch(req('/api/questions', { method: 'POST', body: { text: '가'.repeat(301) } }), env)).status, 400);
  assert.equal((await app.fetch(req('/api/questions', { method: 'POST', body: '{' }), env)).status, 400);
  const r = await app.fetch(req('/api/questions', { method: 'POST', body: { text: '  비 오는 날엔\n 왜 라면이 당길까?  ' } }), env);
  assert.equal(r.status, 201);
  const q = await r.json();
  assert.match(q.id, /^q_[a-z0-9]{20}$/);
  assert.equal(q.text, '비 오는 날엔 왜 라면이 당길까?');
  assert.ok(env.calls.some(([k, key]) => k === 'limit' && key === 'q:user-a'));
  assert.equal((await app.fetch(req('/api/questions', { method: 'POST', body: { text: '비행기에서 귀가 먹먹한 이유는?' } }), env)).status, 201);
  const over = await app.fetch(req('/api/questions', { method: 'POST', body: { text: '세 번째 질문은 막혀야 한다' } }), env);
  assert.equal(over.status, 429); assert.equal((await over.json()).reason, 'daily_limit');
  // 다른 사용자는 남의 질문을 보지 못한다
  assert.equal((await (await app.fetch(req('/api/questions', { token: 'ok-b' }), env)).json()).questions.length, 0);
  const mine = (await (await app.fetch(req('/api/questions'), env)).json()).questions;
  assert.equal(mine.length, 2); assert.deepEqual(Object.keys(mine[0]).sort(), ['created_at', 'id', 'text']);
  assert.equal((await app.fetch(req('/api/questions', { method: 'DELETE' }), env)).status, 405);
  assert.equal((await app.fetch(req('/api/questions', { method: 'POST', body: { text: '저장소 없이 질문하기' } }), { ...env, DB: undefined })).status, 503);
  assert.deepEqual(validateQuestion({ text: 1 }), { error: '질문이 없습니다.' });
});

test('예약 작업용 /feed/questions: 토큰 필수(Access 밖), 답·거절한 질문 제외, 질문자 정보 없음', async () => {
  resetSchemaFlag();
  const env = makeEnv();
  for (const text of ['첫 번째 궁금한 질문입니다', '두 번째 궁금한 질문입니다', '세 번째 궁금한 질문입니다']) await app.fetch(req('/api/questions', { method: 'POST', body: { text } }), env);
  const ids = (await (await app.fetch(req('/api/questions'), env)).json()).questions.map((q) => q.id).reverse();
  const feed = (headers = {}) => new Request(`${HOST}/feed/questions`, { headers });
  assert.equal((await app.fetch(feed(), env)).status, 503); // 토큰 미설정
  const env2 = { ...env, QUESTIONS_TOKEN: 'secret-token-123', ASSETS: { fetch: async (rq) => new URL(rq.url).pathname === '/data/index.json' ? Response.json({ answeredRefs: { [ids[0]]: '2026-12-13-a', [ids[1]]: 'declined' } }) : new Response('x') } };
  assert.equal((await app.fetch(feed(), env2)).status, 401);
  assert.equal((await app.fetch(feed({ authorization: 'Bearer secret-token-12' }), env2)).status, 401);
  const ok = await app.fetch(feed({ authorization: 'Bearer secret-token-123' }), env2);
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.count, 1);
  assert.deepEqual(body.questions.map((q) => q.id), [ids[2]]);
  assert.ok(!JSON.stringify(body).includes('user-a') && !JSON.stringify(body).includes('a@example.com'));
  assert.equal((await app.fetch(new Request(`${HOST}/feed/questions`, { method: 'POST', headers: { authorization: 'Bearer secret-token-123' } }), env2)).status, 405);
  // 배포 데이터를 못 읽으면 전부를 '대기'로 내보내지 않고 503
  assert.equal((await app.fetch(feed({ authorization: 'Bearer secret-token-123' }), { ...env2, ASSETS: { fetch: async () => new Response('no', { status: 404 }) } })).status, 503);
  assert.ok(sameToken('abc', 'abc') && !sameToken('abc', 'abd') && !sameToken('', '') && !sameToken('abc', 'abcd'));
});
