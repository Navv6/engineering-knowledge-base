// 30초 설명 피드백: 공통 프롬프트, 핵심 요약 평문 추출, Gemini REST 요청·SSE 파싱·오류 문구(ADR-006)
import test from 'node:test';
import assert from 'node:assert/strict';
import { feedbackPrompt } from '../src/feedback-prompt.js';
import { geminiRequest, parseGeminiSSE, geminiErrorMessage, GEMINI_DEFAULT_MODEL } from '../src/gemini.js';
import { summaryTextOf, protectMath, loadContent, renderArticleBody } from '../scripts/lib.mjs';
import { marked } from 'marked';

test('프롬프트: 제목·학습 목표·요약·설명이 모두 들어가고 근거 지시가 있다', () => {
  const p = feedbackPrompt({ title: '응력', objectives: ['σ=F/A를 설명한다', '단위를 안다'], summaryText: '응력 $\\sigma = F/A$.' }, '내 설명');
  for (const s of ['"응력"', '- σ=F/A를 설명한다', '- 단위를 안다', '$\\sigma = F/A$', '[학습자 설명]\n내 설명', '지어내지 마라']) assert.ok(p.includes(s), s);
});

test('핵심 요약 평문: 수식은 TeX 원문, 강조 태그는 공백 없이, 엔티티 복원', () => {
  const { text, maths } = protectMath('## 1. 핵심 요약\n\n- **응력**은 $\\sigma = F/A$ 이다 & 단위 N/mm²\n\n$$E = \\sigma/\\varepsilon$$\n\n## 2. 다음\n\n본문');
  const html = marked.parse(text, { gfm: true }).replace('<h2>1.', '<h2 id="s-1">1.').replace('<h2>2.', '<h2 id="s-2">2.');
  const s = summaryTextOf(html, maths);
  assert.ok(s.includes('응력은 $\\sigma = F/A$ 이다 & 단위'), s);
  assert.ok(s.includes('$$E = \\sigma/\\varepsilon$$'), s);
  assert.ok(!s.includes('본문') && !s.includes('<'), s);
});

test('핵심 요약 평문: 모든 공개 설명집에서 비어 있지 않고 2,000자 이내', () => {
  const c = loadContent();
  for (const a of c.articles.filter((x) => x.meta.status === 'published')) {
    const t = renderArticleBody(a.body, a.meta.id).summaryText;
    assert.ok(t.length >= 50 && t.length <= 2000, `${a.meta.id}: ${t.length}`);
    assert.ok(!/KXMATH|<\/?[a-z]/.test(t), a.meta.id);
  }
});

test('Gemini 요청: 키는 헤더로만, 스트리밍 SSE 엔드포인트, 프롬프트 본문', () => {
  const { url, init } = geminiRequest({ key: 'AIzaTEST', model: GEMINI_DEFAULT_MODEL }, '안녕');
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:streamGenerateContent?alt=sse');
  assert.ok(!url.includes('AIzaTEST'), '키가 URL에 있음');
  assert.equal(init.headers['x-goog-api-key'], 'AIzaTEST');
  assert.equal(init.referrerPolicy, 'no-referrer');
  assert.deepEqual(JSON.parse(init.body).contents, [{ role: 'user', parts: [{ text: '안녕' }] }]);
});

test('SSE 파싱: 조각 경계, 생각(thought) 부분 제외, 차단 사유', () => {
  const a = 'data: {"candidates":[{"content":{"parts":[{"text":"잘 "}]}}]}\n\ndata: {"candidates":[{"content":{"parts":[{"text":"생각","thought":true},{"text":"했다"}]}}]}\n\ndata: {"cand';
  const r1 = parseGeminiSSE(a);
  assert.deepEqual(r1.texts, ['잘 ', '했다']);
  assert.equal(r1.rest, 'data: {"cand');
  const r2 = parseGeminiSSE(`${r1.rest}idates":[{"content":{"parts":[{"text":"."}]},"finishReason":"STOP"}]}\n`);
  assert.deepEqual(r2.texts, ['.']);
  assert.equal(r2.blocked, null);
  assert.equal(parseGeminiSSE('data: {"promptFeedback":{"blockReason":"SAFETY"}}\n').blocked, 'SAFETY');
  assert.deepEqual(parseGeminiSSE('data: 깨진 JSON\n: 주석\n').texts, []);
});

test('오류 문구: 잘못된 키, 권한, 모델 없음, 한도, 서버', () => {
  assert.match(geminiErrorMessage(400, { error: { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }), /키가 올바르지/);
  assert.match(geminiErrorMessage(403, null), /권한/);
  assert.match(geminiErrorMessage(404, null), /모델을 찾을 수 없/);
  assert.match(geminiErrorMessage(429, null), /한도/);
  assert.match(geminiErrorMessage(503, null), /서버/);
  assert.match(geminiErrorMessage(0, null), /네트워크/);
});
