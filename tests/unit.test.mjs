import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/core.js';
import { detectCycles, protectMath, renderArticleBody, validateAll, loadContent, planDomainNext, validateNews } from '../scripts/lib.mjs';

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
  // related_articles는 공개 문서만
  assert.ok(run((c) => { c.articles.find((a) => a.meta.id === 'IND-ERP-001').meta.related_articles = ['INT-FILE-001']; }).some((e) => e.includes('공개된 문서가 아님')));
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
  // 기존 노트는 경고만
  const pending = content.articles.find((x) => x.meta.quality_pending === true);
  assert.ok(pending, 'quality_pending 노트가 있어야 함');
  const base = validateAll(content);
  assert.ok(base.warnings.some((w) => w.startsWith(pending.meta.id) && w.includes('보강 예정')));
  assert.ok(!base.errors.some((e) => e.startsWith(pending.meta.id)));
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
  assert.equal(afterInd.pick.closeness, 2); // 방금 쓴 ERP 현장에 쓰이는 지식이 먼저
  // 산업 다음 학습 2편이 지나면 다시 산업
  const learnIds = noPending.filter((a) => a.meta.track === 'domain' && graph.concepts.find((c) => c.id === a.meta.concept)?.discipline !== 'IND').map((a) => a.meta.id);
  assert.ok(learnIds.length >= 1, '학습 노트가 1편 이상 있어야 함');
  const afterTwo = planDomainNext({ graph, articles: noPending, history: [indId('erp-business-flow'), learnIds[0], learnIds[learnIds.length - 1]] });
  assert.equal(afterTwo.mode, 'industry');
  assert.equal(afterTwo.pick.discipline, 'IND');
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

test('공고 매칭: 섹션별 필수/우대/미확인, 단어 경계', () => {
  const concepts = loadContent().graph.concepts;
  const jd = '주요 업무\nLLM 기반 서비스 개발\n자격요건\n- PostgreSQL 인덱스 설계 경험\n- RAG 파이프라인 구축 경험\n우대사항\n- 온톨로지 또는 Knowledge Graph 경험\n- MAX 성능 튜닝';
  const m = core.matchJobText(jd, concepts);
  const by = Object.fromEntries(m.map((x) => [x.concept_id, x.requirement_type]));
  assert.equal(by['btree-index'], 'required');
  assert.equal(by['rag-retrieval-eval'], 'required');
  assert.equal(by['ontology-kg'], 'preferred');
  assert.equal(by['fde-solution-design'], undefined, '"MAX"가 "AX"로 오인되면 안 됨');
});

test('우선순위: 공고 없으면 빈도 미확인, 동일 공고는 1회 집계, 마감 제외, 수동값 우선', () => {
  const { graph, roles } = loadContent();
  const base = { concepts: graph.concepts, relations: graph.relations, roles: roles.roles, selectedRoles: ['ai-app'], statusByConcept: {}, manual: {} };
  const r0 = core.computePriorities({ ...base, evidence: [] });
  assert.equal(r0[0].frequency, null);
  const ev = [
    { concept_id: 'rag-retrieval-eval', dedup_key: 'p:a', posting_status: 'active' },
    { concept_id: 'rag-retrieval-eval', dedup_key: 'p:a', posting_status: 'active' },
    { concept_id: 'btree-index', dedup_key: 'p:b', posting_status: 'active' },
    { concept_id: 'ontology-kg', dedup_key: 'p:c', posting_status: 'closed' },
  ];
  const r1 = core.computePriorities({ ...base, evidence: ev, manual: { 'sets-logic': 99 } });
  const get = (id) => r1.find((x) => x.concept_id === id);
  assert.equal(get('rag-retrieval-eval').frequency, 50); // 활성 공고 2개 중 1개
  assert.equal(get('rag-retrieval-eval').evidenceCount, 1);
  assert.equal(get('ontology-kg').frequency, 0);
  assert.equal(r1[0].concept_id, 'sets-logic');
});

test('오늘의 읽기: 이해 완료는 건너뛰고 읽는 중은 이어 읽기', () => {
  const arts = [{ id: 'A', track: 'foundations', concept: 'x' }, { id: 'B', track: 'foundations', concept: 'y' }, { id: 'E', track: 'engineering', concept: 'z' }];
  const t = core.pickToday({ articles: arts, order: arts.slice(0, 2), progress: { A: { status: 'understood' }, B: { status: 'reading' } }, priorities: [{ concept_id: 'z', final: 70 }] });
  assert.equal(t.foundations[0].article.id, 'B');
  assert.equal(t.foundations[0].reason, '이어 읽기');
  assert.equal(t.engineering[0].article.id, 'E');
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

test('공고 매칭: 더 긴 별칭 안의 짧은 일치는 버림(최장 일치)', () => {
  const concepts = loadContent().graph.concepts;
  const m = core.matchJobText('자격요건\n- PostgreSQL 쿼리 최적화 경험\n우대사항\n- Knowledge Graph 경험\n- 그래프 이론 기반 경로 탐색', concepts).map((x) => x.concept_id).sort();
  assert.deepEqual(m, ['btree-index', 'graph-theory', 'ontology-kg']);
});

test('공고 매칭: "필수"가 들어간 글머리표 줄은 섹션 제목으로 오인하지 않음', () => {
  const concepts = loadContent().graph.concepts;
  const m = core.matchJobText('우대사항\n- RAG 경험 필수는 아님\n- PostgreSQL 경험', concepts);
  const by = Object.fromEntries(m.map((x) => [x.concept_id, x.requirement_type]));
  assert.equal(by['rag-retrieval-eval'], 'preferred');
  assert.equal(by['btree-index'], 'preferred');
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
