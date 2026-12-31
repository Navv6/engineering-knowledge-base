import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/core.js';
import { planRefill, pickByRotation, pickByPriority, validatePriority, REFILL, LENGTH_CAP, isolatedArticles } from '../scripts/lib.mjs';
import { detectCycles, protectMath, renderArticleBody, validateAll, loadContent, planDomainNext, validateNews, validateAnswers } from '../scripts/lib.mjs';
import { sanitizeState, mergeStates } from '../src/store.js';
import { DOC_ID, docTitles, makeIdHider } from '../scripts/hide-ids.mjs';

test('IR 지표: 설명집 6장 예제 값과 일치', () => {
  const m = core.irMetrics(['d3', 'd2', 'd8', 'd5', 'd1'], ['d2', 'd5', 'd7'], 5);
  assert.equal(m.precision, 0.4);
  assert.ok(Math.abs(m.recall - 2 / 3) < 1e-9);
  assert.equal(m.rr, 0.5);
  assert.ok(Math.abs(m.ndcg - 0.498) < 0.001, `nDCG ${m.ndcg}`);
});

test('IR 지표: 면접 Q1 nDCG@4 ≈ 0.877', () => {
  const m = core.irMetrics(['d4', 'd2', 'd3', 'd1'], ['d1', 'd4'], 4);
  assert.ok(Math.abs(m.ndcg - 0.877) < 0.001);
});

test('코사인: MATH-LA-001 예제 (1,2,2)·(2,0,1)', () => {
  assert.ok(Math.abs(core.cosine([1, 2, 2], [2, 0, 1]) - 4 / (3 * Math.sqrt(5))) < 1e-12);
  assert.ok(Number.isNaN(core.cosine([0, 0, 0], [1, 0, 0])));
});

test('분위수: z_0.975=1.960, t_0.975,15≈2.131', () => {
  assert.ok(Math.abs(core.zQuantile(0.975) - 1.95996) < 1e-4);
  assert.ok(Math.abs(core.tQuantile(0.975, 15) - 2.131) < 0.002);
  assert.ok(Math.abs(core.tQuantile(0.975, 4) - 2.776) < 0.01);
});

test('B-Tree: 예제 1 분할 결과와 불변식', () => {
  const t = new core.BTree(3);
  [10, 20, 30, 40].forEach((k) => t.insert(k));
  assert.deepEqual(t.root.keys, [30]);
  assert.deepEqual(t.root.children.map((c) => c.keys), [[10, 20], [40]]);
  t.insert(50);
  assert.deepEqual(t.root.children[1].keys, [40, 50]);
  const r = core.rng(7);
  const t2 = new core.BTree(3);
  for (let i = 0; i < 300; i++) t2.insert(Math.floor(r() * 1000));
  assert.ok(t2.check(), 'B-Tree 불변식 위반');
  assert.equal(t2.search(t2.root.keys[0]).found, true);
  assert.equal(t2.insert(t2.root.keys[0]), false, '중복 키 삽입 방지');
});

test('선행 관계 순환 검출', () => {
  const nodes = ['a', 'b', 'c', 'd'];
  assert.equal(detectCycles(nodes, [{ from: 'a', to: 'b', type: 'prerequisite' }, { from: 'b', to: 'c', type: 'prerequisite' }]).length, 0);
  const cyc = detectCycles(nodes, [{ from: 'a', to: 'b', type: 'prerequisite' }, { from: 'b', to: 'c', type: 'prerequisite' }, { from: 'c', to: 'a', type: 'prerequisite' }]);
  assert.equal(cyc.length, 1);
  assert.deepEqual(cyc[0], ['a', 'b', 'c', 'a']);
  // related 관계의 순환은 허용
  assert.equal(detectCycles(nodes, [{ from: 'a', to: 'b', type: 'related' }, { from: 'b', to: 'a', type: 'related' }]).length, 0);
});

test('수식 보호: 코드 블록·인라인 코드의 $는 건드리지 않음', () => {
  const { text, maths } = protectMath('값 $x^2$ 와 `echo $HOME`\n```sh\nprice=$5 $6\n```\n$$a+b$$');
  assert.equal(maths.length, 2);
  assert.ok(text.includes('`echo $HOME`'));
  assert.ok(text.includes('price=$5 $6'));
});

test('렌더링: 문항 추출과 잘못된 LaTeX 검출', () => {
  const r = renderArticleBody('## 1. 핵심 요약\n\n- $a$\n\n## 2. 문제\n\n<details class="qa" data-type="concept"><summary>Q</summary>\n\n**정답.** x\n\n**해설.** y\n\n</details>\n', 'T');
  assert.equal(r.questions.length, 1);
  assert.equal(r.questions[0].qid, 'T#0');
  assert.ok(r.html.includes('data-level="2"'), '단계 표시');
  assert.equal(r.toc.length, 2);
  assert.throws(() => renderArticleBody('$\\frac{1}{$', 'T'));
});

test('콘텐츠 전체 검증 통과 + 중복 문서 생성 거부', () => {
  const content = loadContent();
  assert.deepEqual(validateAll(content).errors, []);
  const dup = structuredClone(content);
  const copy = structuredClone(dup.articles[0]);
  copy.meta.id = 'CS-ALG-999'; copy.file = 'CS-ALG-999.md';
  dup.articles.push(copy);
  assert.ok(validateAll(dup).errors.some((e) => e.includes('중복 생성 금지')));
});

test('도메인 노트: 개념·폴더·트랙 짝 검사, 필수 절, 의료·보건 전문가 안내 문구', () => {
  const content = loadContent();
  const note = content.articles.find((a) => a.meta.id === 'IND-ERP-001');
  assert.ok(note && note.dir === 'domain' && note.meta.track === 'domain');
  assert.ok(content.graph.domainDisciplines.includes('IND'));
  const run = (mut) => { const c = structuredClone(content); mut(c); return validateAll(c).errors; };
  // 도메인 노트를 공학 폴더에 두면 거부
  assert.ok(run((c) => { c.articles.find((a) => a.meta.id === 'IND-ERP-001').dir = 'articles'; }).some((e) => e.includes('content/domain/')));
  // 공학 개념으로 도메인 노트를 쓰면 거부
  assert.ok(run((c) => { c.articles.find((a) => a.meta.id === 'IND-ERP-001').meta.concept = 'caching'; }).some((e) => e.includes('domain-concepts.json의 개념만')));
  // 필수 절 누락
  assert.ok(run((c) => { const a = c.articles.find((x) => x.meta.id === 'IND-ERP-001'); a.body = a.body.replace('## 4. 확실한 것과 논쟁 중인 것', '## 4. 정리'); }).some((e) => e.includes('확실한 것과 논쟁 중인 것')));
  // 의료·보건 분야는 전문가 상담 안내가 필요
  assert.ok(run((c) => { const a = c.articles.find((x) => x.meta.id === 'IND-ERP-001'); a.meta.concept = 'sleep-science'; a.body = a.body.replace(/전문가/g, '담당자'); }).some((e) => e.includes('전문가 상담')));
  // related_articles는 공개 문서만(아직 글이 없는 계획 ID를 그때그때 고른다 — 특정 ID를 적으면 그 글이 공개되는 날 깨진다)
  const written = new Set(content.articles.map((a) => a.meta.id));
  const planned = content.graph.concepts.map((k) => k.planned_article).find((id) => id && !written.has(id)) || 'INT-NONE-001';
  assert.ok(run((c) => { c.articles.find((a) => a.meta.id === 'IND-ERP-001').meta.related_articles = [planned]; }).some((e) => e.includes('공개된 문서가 아님')));
});

test('도메인 노트 품질 하한: 새 노트는 오류, 기존 노트(quality_pending)는 경고, 플래그 남용 거부', () => {
  const content = loadContent();
  const run = (mut) => { const c = structuredClone(content); mut(c); return validateAll(c); };
  // 기준 노트(IND-ERP-001)는 하한 통과
  assert.ok(!validateAll(content).errors.some((e) => e.startsWith('IND-ERP-001')));
  // 짧게 줄이면 오류
  const short = run((c) => { const a = c.articles.find((x) => x.meta.id === 'IND-ERP-001'); a.body = a.body.replace(/## 3\. 자세히 보기[\s\S]*?(?=## 4\.)/, '## 3. 자세히 보기\n\n짧음.\n\n'); });
  assert.ok(short.errors.some((e) => e.includes('IND-ERP-001') && e.includes('품질 하한') && e.includes('본문')));
  // 교재·논문 출처가 없으면 오류
  const noBook = run((c) => { c.articles.find((x) => x.meta.id === 'IND-ERP-001').meta.sources.forEach((x) => { x.source_type = 'official'; }); });
  assert.ok(noBook.errors.some((e) => e.includes('교재·논문')));
  // 내 프로젝트에서는 소절이 없으면 오류
  const noProj = run((c) => { const a = c.articles.find((x) => x.meta.id === 'IND-ERP-001'); a.body = a.body.replace('### 내 프로젝트에서는', '### 사례'); });
  assert.ok(noProj.errors.some((e) => e.includes('내 프로젝트에서는')));
  // 기존 노트(플래그 + 기준일 이전 작성)는 같은 미달이라도 경고만. 실제 보강 대기 노트가 모두 없어져도 검사되도록 기준 노트로 만든다
  const pending = run((c) => {
    const a = c.articles.find((x) => x.meta.id === 'IND-ERP-001');
    a.meta.quality_pending = true; a.meta.created_at = '2026-12-01';
    a.body = a.body.replace(/## 3\. 자세히 보기[\s\S]*?(?=## 4\.)/, '## 3. 자세히 보기\n\n짧음.\n\n');
  });
  assert.ok(pending.warnings.some((w) => w.startsWith('IND-ERP-001') && w.includes('보강 예정')));
  assert.ok(!pending.errors.some((e) => e.startsWith('IND-ERP-001')), pending.errors.join(' | '));
  // 새 날짜 노트에 플래그를 붙이면 거부
  const abuse = run((c) => { const a = c.articles.find((x) => x.meta.id === 'IND-ERP-001'); a.meta.quality_pending = true; a.meta.created_at = '2026-12-20'; });
  assert.ok(abuse.errors.some((e) => e.includes('quality_pending은')));
});

test('학습 분야: 세부 분야·단계 필수, 단계↔난이도, 실무 절과 현장(IND) 응용 연결', () => {
  const content = loadContent();
  const g = content.graph;
  for (const d of ['IND', 'ACC', 'ECON', 'MGT', 'MED', 'HUM']) assert.ok(g.domainDisciplines.includes(d), d);
  const run = (mut) => { const c = structuredClone(content); mut(c); return validateAll(c); };
  // 단계 없는 학습 개념, 목록에 없는 세부 분야는 거부
  assert.ok(run((c) => { delete c.graph.concepts.find((x) => x.id === 'cost-concepts').stage; }).errors.some((e) => e.includes('cost-concepts')));
  assert.ok(run((c) => { c.graph.concepts.find((x) => x.id === 'cost-concepts').subfield = '없는분야'; }).errors.some((e) => e.includes('cost-concepts')));
  // application은 학습 개념 → 산업(IND) 개념만
  assert.ok(run((c) => { c.graph.relations.push({ from: 'cost-concepts', to: 'cvp-analysis', type: 'application' }); }).errors.some((e) => e.includes('application')));
  // 학습 노트: 난이도는 단계와 같아야 하고, 실무에서는 절이 있어야 함
  const asLearning = (c, mut) => { const a = c.articles.find((x) => x.meta.id === 'IND-ERP-001'); a.meta.concept = 'cost-concepts'; mut(a); };
  assert.ok(run((c) => asLearning(c, (a) => { a.meta.difficulty = '심화'; })).errors.some((e) => e.includes('difficulty는 "입문"')));
  assert.ok(run((c) => asLearning(c, (a) => { a.meta.difficulty = '입문'; })).errors.some((e) => e.includes('실무에서는')));
});

test('도메인 순서: 보강 → 산업 1편 → 그 산업에 쓰이는 학습 1~2편', () => {
  const content = loadContent();
  const { graph, articles } = content;
  // 보강 대기 노트가 있으면 보강이 먼저
  if (articles.some((a) => a.meta.quality_pending)) assert.equal(planDomainNext({ graph, articles, history: [] }).mode, 'upgrade');
  const noPending = articles.map((a) => ({ ...a, meta: { ...a.meta, quality_pending: false } }));
  const indId = (cid) => noPending.find((a) => a.meta.concept === cid)?.meta.id;
  // 직전 기록이 산업 노트면 학습 차례
  const afterInd = planDomainNext({ graph, articles: noPending, history: [indId('erp-business-flow')] });
  assert.equal(afterInd.mode, 'learning');
  assert.notEqual(afterInd.pick.discipline, 'IND');
  // 공개 글이 가장 적은 분야가 먼저(2026-12-31 사용자 결정), 같은 편수 안에서는 방금 쓴 산업과 가까운 지식이 먼저
  const fieldOf = (cid) => graph.concepts.find((c) => c.id === cid)?.discipline;
  const count = (d) => noPending.filter((a) => a.meta.track === 'domain' && a.meta.status === 'published' && fieldOf(a.meta.concept) === d).length;
  assert.ok(afterInd.learning.every((c) => count(c.discipline) >= count(afterInd.pick.discipline)), '글이 더 적은 분야가 뒤로 밀림');
  const onlyAcc = planDomainNext({ graph, articles: noPending, history: [indId('erp-business-flow')], exclude: graph.concepts.filter((c) => c.discipline !== 'ACC').map((c) => c.id) });
  assert.equal(onlyAcc.pick.closeness, 2); // 분야가 같으면 방금 쓴 ERP 현장에 쓰이는 지식이 먼저
  // 산업 다음 학습 2편이 지나면 다시 산업
  const learnIds = noPending.filter((a) => a.meta.track === 'domain' && graph.concepts.find((c) => c.id === a.meta.concept)?.discipline !== 'IND').map((a) => a.meta.id);
  assert.ok(learnIds.length >= 1, '학습 노트가 1편 이상 있어야 함');
  const afterTwo = planDomainNext({ graph, articles: noPending, history: [indId('erp-business-flow'), learnIds[0], learnIds[learnIds.length - 1]] });
  assert.equal(afterTwo.mode, 'industry');
  assert.equal(afterTwo.pick.discipline, 'IND');
  // 열린 PR에서 작업 중인 노트는 다시 고르지 않는다(2026-12-16)
  const pend = articles.map((a) => ({ ...a, meta: { ...a.meta, quality_pending: a.meta.track === 'domain' ? true : a.meta.quality_pending } }));
  const p0 = planDomainNext({ graph, articles: pend, history: [] });
  assert.equal(p0.mode, 'upgrade');
  const p1 = planDomainNext({ graph, articles: pend, history: [], exclude: [p0.pick.id] });
  assert.equal(p1.mode, 'upgrade');
  assert.notEqual(p1.pick.id, p0.pick.id);
  assert.ok(p1.reason.includes('병합 대기'));
  // 보강 대기가 모두 PR에 있으면 산업·학습 순서로 넘어가고, PR에 있는 개념은 새 후보에서도 빠진다
  const allIds = pend.filter((a) => a.meta.track === 'domain').map((a) => a.meta.id);
  const p2 = planDomainNext({ graph, articles: pend, history: [], exclude: allIds });
  assert.ok(['industry', 'learning', 'none'].includes(p2.mode), p2.mode);
  if (p2.pick) {
    const p3 = planDomainNext({ graph, articles: pend, history: [], exclude: [...allIds, p2.pick.concept] });
    assert.notEqual(p3.pick?.concept, p2.pick.concept);
  }
});

test('교차 검수 요청: 형식·대상·처리 결과 검사', () => {
  const content = loadContent();
  const ok = { file: 'RV-20261212-01.json', id: 'RV-20261212-01', from: 'gpt', target: 'ME-SOLID-001', location: '§6', current: 'a', proposed: 'b', reason: 'r', evidence: 'e', status: 'open', created_at: '2026-12-12' };
  const run = (reviews) => validateAll({ ...content, reviews }).errors;
  assert.deepEqual(run([ok]), []);
  assert.ok(run([{ ...ok, target: 'NO-SUCH-001' }]).some((e) => e.includes('대상 문서')));
  assert.ok(run([{ ...ok, evidence: '' }]).some((e) => e.includes('evidence')));
  assert.ok(run([{ ...ok, status: 'done' }]).some((e) => e.includes('status')));
  assert.ok(run([{ ...ok, status: 'accepted' }]).some((e) => e.includes('resolution')));
  assert.deepEqual(run([{ ...ok, status: 'accepted', resolution: { by: 'claude', date: '2026-12-13', note: '재계산 확인' } }]), []);
  assert.ok(run([{ ...ok, file: 'x.json' }]).some((e) => e.includes('파일명')));
});

test('학습 순서: 선행이 얕은 개념이 먼저, 모든 선행 개념은 자기 뒤 개념보다 앞', () => {
  const { graph } = loadContent();
  const order = core.conceptOrder({ concepts: graph.concepts, relations: graph.relations });
  assert.equal(order.length, graph.concepts.length);
  const pos = Object.fromEntries(order.map((r, i) => [r.concept_id, i]));
  for (let i = 1; i < order.length; i++) assert.ok(order[i - 1].depth <= order[i].depth, '깊이 오름차순');
  for (const r of graph.relations.filter((x) => x.type === 'prerequisite')) assert.ok(pos[r.from] < pos[r.to], `${r.from} → ${r.to}`);
});

test('오늘의 읽기: 이해 완료는 건너뛰고 읽는 중은 이어 읽기', () => {
  const arts = [{ id: 'A', track: 'foundations', concept: 'x' }, { id: 'B', track: 'foundations', concept: 'y' }, { id: 'E', track: 'engineering', concept: 'z' }];
  const t = core.pickToday({ articles: arts, order: arts.slice(0, 2), progress: { A: { status: 'understood' }, B: { status: 'reading' } }, conceptRank: [{ concept_id: 'z' }] });
  assert.equal(t.foundations[0].article.id, 'B');
  assert.equal(t.foundations[0].reason, '이어 읽기');
  assert.equal(t.engineering[0].article.id, 'E');
  assert.equal(t.engineering[0].reason, '학습 순서상 다음');
});

test('검색: 한글·영문·별칭·공백 무시', () => {
  const idx = core.buildSearchIndex([{ id: 'X', concept: 'c', title: '벡터, 내적', title_en: 'Cosine Similarity', tags: ['임베딩'], plain: '코사인 유사도는 방향을 비교한다' }], { c: { aliases: ['dot product'] } });
  assert.equal(core.search(idx, '코사인유사도')[0]?.id, 'X');
  assert.equal(core.search(idx, 'cosine')[0]?.id, 'X');
  assert.equal(core.search(idx, 'DOT PRODUCT')[0]?.id, 'X');
  assert.equal(core.search(idx, '양자역학').length, 0);
});

test('KST 날짜·요일 계산', () => {
  const d = core.dateInTZ(new Date('2026-11-22T16:30:00Z'), 'Asia/Seoul'); // KST 11/23 01:30 (월)
  assert.equal(d.ymd, '2026-11-23');
  assert.equal(d.weekday, 1);
});

test('간격 복습: 맞힘은 상자 상승, 틀림은 0으로, 기한 지난 카드만 복습 대상', () => {
  const t0 = new Date('2026-11-24T00:00:00Z');
  let c = core.gradeCard(null, 'good', t0);
  assert.equal(c.box, 1); assert.equal(c.due, '2026-11-27T00:00:00.000Z');
  c = core.gradeCard(c, 'good', t0); assert.equal(c.box, 2); assert.equal(c.due, '2026-12-01T00:00:00.000Z');
  c = core.gradeCard(c, 'hard', t0); assert.equal(c.box, 2); assert.equal(c.due, '2026-11-25T00:00:00.000Z');
  c = core.gradeCard(c, 'again', t0); assert.equal(c.box, 0); assert.equal(c.lapses, 1);
  for (let i = 0; i < 10; i++) c = core.gradeCard(c, 'good', t0);
  assert.equal(c.box, 4);
  const cards = { 'A-B-001#0': { due: '2026-11-23T00:00:00Z', last: 'good' }, 'A-B-001#1': { due: '2026-12-30T00:00:00Z', last: 'good' } };
  assert.deepEqual(core.dueCards(cards, t0), ['A-B-001#0']);
  assert.deepEqual(core.quizStats(['A-B-001#0', 'A-B-001#1', 'A-B-001#2'], cards), { total: 3, graded: 2, mastered: 2 });
  assert.throws(() => core.gradeCard(null, 'maybe'));
});

test('후보 선정: 공개 설명집의 빠진 선행 개념을 먼저 고름', async () => {
  const { execFileSync } = await import('node:child_process');
  const out = JSON.parse(execFileSync('node', ['scripts/next-candidates.mjs'], { cwd: fileURLToPath(new URL('..', import.meta.url)) }).toString());
  const content = loadContent();
  const pubConcepts = new Set(content.articles.filter((a) => a.meta.status === 'published').map((a) => a.meta.concept));
  if (!out.pick) { assert.match(out.reason, /남은 후보 없음/); return; }
  assert.ok(!pubConcepts.has(out.pick.concept), '이미 공개된 개념을 고름');
  if (out.gaps.length) assert.equal(out.pick.concept, out.gaps[0].concept);
});

test('학습 경로: 선행 관계를 끝까지 거슬러 올라가 선행 깊이 순으로, 자신·관련 관계는 제외', () => {
  const rel = [
    { from: 'A', to: 'B', type: 'prerequisite' }, { from: 'B', to: 'D', type: 'prerequisite' },
    { from: 'C', to: 'D', type: 'prerequisite' }, { from: 'A', to: 'C', type: 'prerequisite' },
    { from: 'X', to: 'D', type: 'related' }, { from: 'D', to: 'E', type: 'prerequisite' },
  ];
  const depth = core.prerequisiteDepth(['A', 'B', 'C', 'D', 'E', 'X'], rel);
  assert.deepEqual(core.learningPath('D', rel, depth), ['A', 'B', 'C']);
  assert.deepEqual(core.learningPath('E', rel, depth), ['A', 'B', 'C', 'D']);
  assert.deepEqual(core.learningPath('A', rel, depth), []);
  // 실제 콘텐츠: 모든 경로가 선행 깊이 순이고 자기 자신을 포함하지 않음
  const content = loadContent();
  const d = core.prerequisiteDepth(content.graph.concepts.map((c) => c.id), content.graph.relations);
  for (const c of content.graph.concepts) {
    const p = core.learningPath(c.id, content.graph.relations, d);
    assert.ok(!p.includes(c.id), c.id);
    for (const x of p) assert.ok(d[x] < d[c.id], `${x} → ${c.id}`);
  }
});

test('카드뉴스 검증: 출처 규칙(공식 1 + 서로 다른 매체 2)·이어 읽기·글자 수', () => {
  const pub = new Set(['AI-LLM-001']);
  const ok = { file: '2026-12-11-x.json', id: '2026-12-11-x', date: '2026-12-11', published_at: '2026-12-12', checked_at: '2026-12-12', field: 'ai', title: '제목', lede: '한 줄',
    cards: [{ label: '무엇이 바뀌었나', points: ['a'] }], related_articles: ['AI-LLM-001'],
    sources: [{ publisher: 'O', title: 't', url: 'https://o.example/a', official: true }, { publisher: 'A', title: 't', url: 'https://a.example/a' }, { publisher: 'B', title: 't', url: 'https://b.example/a' }] };
  assert.deepEqual(validateNews([ok], pub), []);
  const bad = (mut) => { const n = structuredClone(ok); mut(n); return validateNews([n], pub); };
  assert.ok(bad((n) => { n.sources[0].official = false; }).some((e) => e.includes('공식 발표')));
  assert.ok(bad((n) => { n.sources[2].publisher = 'A'; }).some((e) => e.includes('서로 다른 매체')));
  assert.ok(bad((n) => { n.sources[1].url = 'http://a.example'; }).some((e) => e.includes('https')));
  assert.ok(bad((n) => { n.related_articles = ['NOPE-001']; }).some((e) => e.includes('공개된 문서가 아님')));
  assert.ok(bad((n) => { n.cards = []; }).some((e) => e.includes('1~4장')));
  assert.ok(bad((n) => { n.cards[0] = { label: 'x' }; }).some((e) => e.includes('points·stats·range')));
  assert.ok(bad((n) => { n.field = 'sports'; }).some((e) => e.includes('field')));
  assert.ok(bad((n) => { n.id = 'other'; }).some((e) => e.includes('파일 이름')));
  assert.ok(bad((n) => { n.date = '2026-12-13'; }).some((e) => e.includes('늦음')));
  assert.ok(bad((n) => { n.cards[0].range = { from: 1, to: 2, label: 'x' }; }).some((e) => e.includes('누가 낸 수치')));
});

test('질문 답변 검증(ADR-011): 답한 질문의 형식, 거절은 원문 없이, 독자 질문은 서버 ID 필요', () => {
  const pub = new Set(['STAT-BAYES-001']);
  const ok = { file: '2026-12-12-x.json', id: '2026-12-12-x', status: 'answered', origin: 'reader', question_ref: 'q_abcdef123456', question: '검사에서 양성이면 정말 병일까?', asked_at: '2026-12-11', answered_at: '2026-12-12',
    short: '꼭 그렇지는 않습니다. 병이 드물수록 틀린 양성이 진짜 양성보다 많아질 수 있어 흔한 정도를 함께 봐야 합니다.',
    sections: [{ label: '원리', title: '사전 확률', points: ['a'] }, { label: '흔한 오해', title: '정확도', points: ['b'], caution: true }], article: 'STAT-BAYES-001', also: [] };
  assert.deepEqual(validateAnswers([ok], pub), []);
  const bad = (mut) => { const n = structuredClone(ok); mut(n); return validateAnswers([n], pub); };
  assert.ok(bad((n) => { delete n.question_ref; }).some((e) => e.includes('question_ref')));
  assert.ok(bad((n) => { n.origin = 'curio'; }).some((e) => e.includes('question_ref를 넣지 않음')));
  assert.ok(bad((n) => { n.short = '짧다'; }).some((e) => e.includes('40~300자')));
  assert.ok(bad((n) => { n.sections = [n.sections[0]]; }).some((e) => e.includes('2~4절')));
  assert.ok(bad((n) => { n.sections[0].label = '잡담'; }).some((e) => e.includes('label')));
  assert.ok(bad((n) => { n.article = 'NOPE-001'; }).some((e) => e.includes('공개된 설명집이 아님')));
  assert.ok(bad((n) => { n.article = null; }).some((e) => e.includes('next_topic')));
  assert.deepEqual(bad((n) => { n.article = null; n.next_topic = '기압과 귀'; }), []);
  assert.ok(bad((n) => { n.answered_at = '2026-12-13'; }).some((e) => e.includes('파일 이름 날짜')));
  assert.ok(bad((n) => { n.asked_at = '2026-12-13'; }).some((e) => e.includes('늦음')));
  const dec = { file: '2026-12-12-y.json', id: '2026-12-12-y', status: 'declined', origin: 'reader', question_ref: 'q_zzzzzz123456', decline_reason: 'off_topic', answered_at: '2026-12-12' };
  assert.deepEqual(validateAnswers([dec], pub), []);
  assert.ok(validateAnswers([{ ...dec, question: '원문' }], pub).some((e) => e.includes('비공개')));
  assert.ok(validateAnswers([{ ...dec, decline_reason: 'meh' }], pub).some((e) => e.includes('decline_reason')));
  assert.ok(validateAnswers([ok, { ...dec, question_ref: ok.question_ref }], pub).some((e) => e.includes('중복')));
  // 저장소의 실제 답변은 모두 통과
  const content = loadContent();
  assert.deepEqual(validateAnswers(content.answers, new Set(content.articles.filter((a) => a.meta.status === 'published').map((a) => a.meta.id))), []);
});

test('읽기 화면 규칙: 절 번호 연속, 첫 학습 목표(서재 한 줄), 목차 묶음', async () => {
  const { tocGroups } = await import('../src/reader.js');
  const content = loadContent();
  const run = (mut) => { const c = structuredClone(content); mut(c); return validateAll(c).errors; };
  const pick = (c) => c.articles.find((a) => a.meta.id === 'STAT-INF-001');
  assert.ok(run((c) => { const a = pick(c); a.body = a.body.replace(/^## 3\. /m, '## 4. '); }).some((e) => e.startsWith('STAT-INF-001') && e.includes('절 번호')));
  assert.ok(run((c) => { pick(c).meta.objectives = []; }).some((e) => e.startsWith('STAT-INF-001') && e.includes('objectives')));
  assert.ok(run((c) => { pick(c).meta.objectives[0] = '신뢰구간'; }).some((e) => e.includes('15~90자')));
  assert.ok(run((c) => { pick(c).meta.objectives[0] = '표본으로 모집단을 추정하는 원리를 이해하고 설명하기 위해'; }).some((e) => e.includes('완결된 한 문장')));
  // 공개된 모든 글: 첫 묶음은 "시작하며"(00·01), 묶음 3개 이상, 묶음 순서는 앞으로만
  const order = ['시작하며', '원리', '실험과 풀이', '실무와 복습'];
  for (const a of content.articles.filter((x) => x.meta.status === 'published')) {
    const toc = [...a.body.matchAll(/^## \d+\.\s*(.+)$/gm)].map((m) => ({ text: m[1] }));
    const g = tocGroups(toc);
    assert.equal(g[0].label, '시작하며', a.meta.id);
    assert.equal(g[0].items.length, 2, a.meta.id);
    assert.ok(g.length >= 3, `${a.meta.id} 묶음 ${g.length}개`);
    const idx = g.map((x) => order.indexOf(x.label));
    assert.deepEqual(idx, [...idx].sort((x, y) => x - y), a.meta.id);
  }
});

test('문서 ID 숨기기: 이름이 있으면 괄호만 지우고, 없으면 제목으로 바꾸고 조사를 맞춘다', () => {
  const docs = new Map([
    ['DE-DB-002', { title: '트랜잭션과 ACID', names: ['트랜잭션과 ACID'] }],
    ['SE-TEST-001', { title: '소프트웨어 테스트와 유지보수', names: ['소프트웨어 테스트와 유지보수'] }],
    ['IND-TRACE-001', { title: '로트 추적성', names: ['로트 추적성'] }],
  ]);
  const h = makeIdHider(docs);
  assert.equal(h('- 선행: 트랜잭션과 ACID(DE-DB-002), 소프트웨어 테스트와 유지보수(SE-TEST-001)'), '- 선행: 트랜잭션과 ACID, 소프트웨어 테스트와 유지보수');
  assert.equal(h('한 묶음으로 처리한다(DE-DB-002).'), '한 묶음으로 처리한다(「트랜잭션과 ACID」).');
  assert.equal(h('- 로트 추적성(IND-TRACE-001, 계보)'), '- 로트 추적성(계보)');
  assert.equal(h('**IND-TRACE-001**는 계보를, SE-TEST-001과 함께'), '**「로트 추적성」**은 계보를, 「소프트웨어 테스트와 유지보수」와 함께');
  assert.equal(h('ISO-9001과 KATEX는 그대로'), 'ISO-9001과 KATEX는 그대로');
});

test('문서 ID 숨기기: 실제 글 전체의 화면용 HTML·검색 문장·선행 지식에 ID가 없다', () => {
  const content = loadContent();
  const { rendered } = validateAll(content);
  const hide = makeIdHider(docTitles(content));
  for (const { meta } of content.articles) {
    const r = rendered.get(meta.id);
    const text = r.html.replace(/<[^>]+>/g, ' ');
    assert.ok(!DOC_ID.test(text), `${meta.id} 본문: ${text.match(DOC_ID)?.[0]}`);
    assert.ok(!DOC_ID.test(r.plain), `${meta.id} 검색 문장`);
    for (const p of meta.prerequisites || []) assert.ok(!DOC_ID.test(hide(p)), `${meta.id} 선행 지식: ${p}`);
  }
});

test('학습 기록: 공개·계획된 모든 문서 ID가 저장소를 다시 읽어도 유지됨', () => {
  const { articles, graph } = loadContent();
  const ids = [...new Set([...articles.map((a) => a.meta.id), ...graph.concepts.map((c) => c.planned_article).filter(Boolean)])];
  assert.ok(ids.includes('AI-LLMEVAL-001')); // 가운데 7글자: 기록이 버려지던 문서(2026-12-31 수정)
  const raw = { v: 1, progress: {}, cards: {} };
  for (const id of ids) { raw.progress[id] = { status: 'understood', notes: '메모' }; raw.cards[`${id}#1`] = { box: 1, last: 'good', due: '2027-01-01' }; raw.cards[`${id}#e1`] = { box: 1, last: 'good', due: '2027-01-01' }; }
  const s = sanitizeState(raw);
  assert.deepEqual(ids.filter((id) => s.progress[id]?.status !== 'understood' || s.progress[id]?.notes !== '메모'), []);
  assert.deepEqual(Object.keys(raw.cards).filter((q) => !s.cards[q]), []);
  assert.deepEqual(Object.keys(sanitizeState({ progress: { '__proto__x': {}, 'ai-llm-001': {}, 'AI-LLM-1': {} } }).progress), []);
});

test('검증: 학습 기록을 저장할 수 없는 문서 ID는 오류', () => {
  const c = loadContent();
  const a = c.articles.find((x) => x.meta.track === 'engineering');
  const bad = { ...a, file: 'OPS-K8S-001.md', meta: { ...a.meta, id: 'OPS-K8S-001' } };
  assert.ok(validateAll({ ...c, articles: [bad] }).errors.some((e) => e.includes('문서 id 형식 오류')));
});

test('도메인 순서: 후보가 있는 동안 같은 학습 분야를 3편 이어 쓰지 않음', () => {
  const { graph, articles } = loadContent();
  const arts = articles.map((a) => ({ ...a, meta: { ...a.meta, quality_pending: false } }));
  const history = [], seq = [];
  for (let i = 0; i < 30; i++) {
    const p = planDomainNext({ graph, articles: arts, history });
    if (!p.pick) break;
    if (p.pick.discipline !== 'IND') seq.push({ d: p.pick.discipline, other: p.learning.some((c) => c.discipline !== p.pick.discipline) });
    history.push(p.pick.suggested_id);
    arts.push({ meta: { id: p.pick.suggested_id, concept: p.pick.concept, track: 'domain', status: 'published' }, body: '' });
  }
  for (let i = 2; i < seq.length; i++) if (seq[i].other) assert.ok(!(seq[i].d === seq[i - 1].d && seq[i].d === seq[i - 2].d), `${i}번째까지 ${seq[i].d} 3편 연속`);
});

test('공학 순서: 가장 오래 새 글이 없던 분야부터, 선행이 갖춰진 것만', () => {
  const c = [{ concept: 'a', discipline: 'SE', prerequisites_covered: true }, { concept: 'b', discipline: 'ME', prerequisites_covered: false }, { concept: 'c', discipline: 'KE', prerequisites_covered: true }, { concept: 'd', discipline: 'KE', prerequisites_covered: true }];
  assert.equal(pickByRotation(c, { SE: '2026-12-19', ME: '2026-01-01', KE: '2026-11-26' }).concept, 'c');
  assert.equal(pickByRotation([], {}), null);
});

test('먼저 쓸 주제: 목록 순서대로, 공개됐거나 선행이 없는 것은 건너뛰고, 비면 null', () => {
  const c = [{ concept: 'a', prerequisites_covered: true }, { concept: 'b', prerequisites_covered: false }, { concept: 'c', prerequisites_covered: true }];
  assert.equal(pickByPriority(c, ['done', 'b', 'c', 'a']).concept, 'c');
  assert.equal(pickByPriority(c, ['done', 'b']), null);
  assert.equal(pickByPriority(c, []), null);
  const graph = { domainDisciplines: ['ECON'], concepts: [{ id: 'a', discipline: 'SE' }, { id: 'b', discipline: 'SE' }, { id: 'e', discipline: 'ECON' }], relations: [{ type: 'prerequisite', from: 'a', to: 'b' }] };
  assert.deepEqual(validatePriority(['a', 'b'], graph), []);
  assert.equal(validatePriority(['b', 'a'], graph).length, 1); // 선행이 뒤에
  assert.equal(validatePriority(['a', 'a', 'x', 'e'], graph).length, 3); // 중복, 없는 개념, 도메인
  const real = loadContent();
  assert.deepEqual(validatePriority(real.priority, real.graph), []);
});

test('주제 자동 보충: 기준보다 적게 남으면 분야별 개수를 알려 줌', () => {
  const disciplines = { SE: { ko: '소프트웨어공학' }, ME: { ko: '기계공학' }, ECON: { ko: '경제' } };
  const mk = (d, n) => Array.from({ length: n }, (_, i) => ({ id: `${d}-${i}`, discipline: d }));
  const run = (se, me, ec, articles = []) => planRefill({ graph: { disciplines, domainDisciplines: ['ECON'], relations: [], concepts: [...mk('SE', se), ...mk('ME', me), ...mk('ECON', ec)] }, articles });
  const enough = run(15, 5, 3);
  assert.equal(enough.needed, false); assert.equal(enough.action, '');
  const low = run(15, 4, 2);
  assert.equal(low.needed, true);
  assert.equal(Object.values(low.engineering.add).reduce((a, b) => a + b, 0), REFILL.engineering.add);
  assert.ok((low.engineering.add.ME || 0) > (low.engineering.add.SE || 0)); // 적게 남은 분야에 더
  assert.deepEqual(low.domain.add, { ECON: REFILL.domain.add });
  assert.ok(low.action.includes('기계공학(ME)') && low.action.includes('경제(ECON) 5개'));
  // 글이 공개되면 남은 주제에서 빠지고, 초안은 빠지지 않음
  const art = (status) => [{ meta: { concept: 'ECON-0', status, track: 'domain' } }];
  assert.equal(run(15, 5, 3, art('published')).domain.remaining.ECON, 2);
  assert.equal(run(15, 5, 3, art('draft')).domain.remaining.ECON, 3);
});

test('개념 목록: 제목·계획 ID가 겹치거나 ID 형식이 틀리면 오류', () => {
  const c = loadContent();
  const x = c.graph.concepts.find((k) => k.planned_article);
  const run = (extra) => validateAll({ ...c, graph: { ...c.graph, concepts: [...c.graph.concepts, { id: 'zz-new', title_ko: '전혀 새로운 주제', title_en: 'Zz New', aliases: [], discipline: 'SE', ...extra }] } }).errors;
  assert.deepEqual(run({ planned_article: 'SE-ZZNEW-001' }), []);
  assert.ok(run({ title_ko: x.title_ko }).some((e) => e.includes('제목이')));
  assert.ok(run({ planned_article: x.planned_article }).some((e) => e.includes('중복')));
  assert.ok(run({ planned_article: 'SE-K8S-001' }).some((e) => e.includes('형식 오류')));
});

test('새 글 분량 상한: 2027-01-01부터 만든 공학 글은 오류, 도메인 노트는 경고, 기존 글은 그대로', () => {
  const content = loadContent();
  const long = '가'.repeat(LENGTH_CAP.max);
  const run = (id, created) => { const c = structuredClone(content); const a = c.articles.find((x) => x.meta.id === id); a.meta.created_at = created; a.body = a.body.replace(/^## 1\. /m, `${long}\n\n## 1. `); return validateAll(c); };
  const hit = (list, id) => list.some((e) => e.startsWith(id) && e.includes('상한 9,000자'));
  assert.ok(hit(run('CS-ALG-001', '2027-01-01').errors, 'CS-ALG-001'));
  assert.ok(!hit(run('CS-ALG-001', '2026-12-31').errors, 'CS-ALG-001'));
  const dom = run('IND-ERP-001', '2027-01-01');
  assert.ok(hit(dom.warnings, 'IND-ERP-001') && !hit(dom.errors, 'IND-ERP-001'));
});

test('고립된 글: 다른 글에서 언급되지 않으면 경고로 알려 준다', () => {
  const content = loadContent();
  const only = content.articles.find((a) => a.meta.id === 'CS-ALG-001');
  assert.deepEqual(isolatedArticles([only]), ['CS-ALG-001']);
  const linker = { meta: { id: 'X-1', status: 'published', related_articles: ['CS-ALG-001'] }, body: '' };
  assert.deepEqual(isolatedArticles([only, linker]), ['X-1']);
  // 초안에서만 언급되면 여전히 고립
  assert.deepEqual(isolatedArticles([only, { ...linker, meta: { ...linker.meta, status: 'draft' } }]), ['CS-ALG-001']);
});

test('기록 합치기: 글·문항마다 최근 것, 빈 메모는 남은 쪽, 설정은 지금 것, 읽기 기록 중복 없음', () => {
  const T = (d) => `2026-12-${d}T00:00:00.000Z`;
  const cur = { progress: { 'CS-ALG-001': { status: 'understood', notes: '', updated_at: T(20) }, 'CS-ALG-002': { status: 'reading', notes: '예전', updated_at: T(10) } }, settings: { reading_level: 3 }, readLog: [{ id: 'CS-ALG-001', at: T(20) }] };
  const inc = { progress: { 'CS-ALG-001': { status: 'unread', notes: '살릴 메모', updated_at: T(11) }, 'CS-ALG-002': { status: 'understood', notes: '최근', updated_at: T(15) }, 'DE-DB-001': { status: 'review', updated_at: T(12) } }, settings: { reading_level: 1 }, readLog: [{ id: 'DE-DB-001', at: T(12) }, { id: 'CS-ALG-001', at: T(20) }] };
  const m = mergeStates(cur, inc);
  assert.equal(m.progress['CS-ALG-001'].status, 'understood'); assert.equal(m.progress['CS-ALG-001'].notes, '살릴 메모');
  assert.equal(m.progress['CS-ALG-002'].notes, '최근'); assert.equal(m.progress['DE-DB-001'].status, 'review');
  assert.equal(m.settings.reading_level, 3);
  assert.deepEqual(m.readLog.map((r) => r.at), [T(12), T(20)]);
  assert.equal(cur.progress['CS-ALG-001'].notes, '', '원본은 바꾸지 않음');
});

test('배너 제목 줄바꿈: 의미대로 한두 줄, 쌍점 뒤는 부제, 가운뎃점·괄호·조사는 떨어지지 않음', async () => {
  const { headline, softWrap } = await import('../src/ui/headline.js');
  const of = (t) => { const h = headline(t); return [h.lines.join('/'), h.sub]; };
  assert.deepEqual(of('기술 의사결정 기록'), ['기술 의사결정 기록', '']);
  assert.deepEqual(of('이벤트 기반 설계와 이벤트 소싱'), ['이벤트 기반 설계와/이벤트 소싱', '']);
  assert.deepEqual(of('자재소요계획(MRP): 부품 수량과 발주일 계산'), ['자재소요계획(MRP)', '부품 수량과 발주일 계산']);
  assert.deepEqual(of('좌표와 거리(피타고라스)'), ['좌표와 거리(피타고라스)', '']);
  assert.equal(softWrap('검색·생성'), '검색\u2060·\u200b생성');
  assert.equal(softWrap('절차(순서)와'), '절차\u2060(순서)\u2060와');
  for (const { meta } of loadContent().articles) {
    const h = headline(meta.title);
    assert.ok(h.lines.length <= 2 && h.lines.every((x) => x.trim()), `${meta.title}: ${h.lines}`);
  }
});
