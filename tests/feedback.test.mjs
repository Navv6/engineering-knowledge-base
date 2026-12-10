// 30초 설명 피드백: 공통 프롬프트, 핵심 요약 평문 추출(ADR-007)
import test from 'node:test';
import assert from 'node:assert/strict';
import { feedbackPrompt } from '../src/feedback-prompt.js';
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
