// 브라우저 E2E 검증 (Playwright + Chromium). Vite 빌드 결과(dist/)를 로컬 HTTP 서버로 띄운다(ADR-009).
// three.js·글꼴은 빌드에 포함되어 외부 요청이 없다.
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { loadContent } from '../scripts/lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 묶음 나누기: 그냥 실행하면 아래 묶음을 동시에 돌리고 결과를 합친다. 한 묶음만 볼 때는 E2E_PART=engine 처럼 실행한다.
//  새 검사는 part('이름') 아래에 놓이기만 하면 자동으로 그 묶음에 들어간다. 어느 묶음도 돌리지 않은 검사가 있으면 실패로 끝난다.
const PARTS = ['core', 'a11y', 'engine', 'server'];
const PART = process.env.E2E_PART || '';
if (PART && !PARTS.includes(PART)) { console.error(`E2E_PART는 ${PARTS.join('·')} 중 하나`); process.exit(1); }
if (!PART) {
  const t0 = Date.now();
  const runs = await Promise.all(PARTS.map((name) => new Promise((done) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, E2E_PART: name }, stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('close', (code) => { const m = out.match(/^@@(\{.*\})$/m); console.log(`[${name}]\n${out.replace(/^@@.*\n?/m, '').trimEnd()}`); done({ name, code, ...(m ? JSON.parse(m[1]) : { ran: 0, total: -1, failed: 1 }) }); });
  })));
  const ran = runs.reduce((n, x) => n + x.ran, 0), bad = runs.reduce((n, x) => n + x.failed, 0);
  const missed = runs.filter((x) => x.total !== ran); // 묶음마다 본 전체 검사 수 = 네 묶음이 실제로 돌린 수의 합이어야 한다
  if (missed.length) console.log(`E2E 실패: 실행한 검사 ${ran}건이 전체와 다름(${missed.map((x) => `${x.name} ${x.total}`).join(', ')})`);
  const ok = !bad && !missed.length && runs.every((x) => x.code === 0);
  console.log(ok ? `E2E 전체 통과 (${ran}건, ${((Date.now() - t0) / 1000).toFixed(0)}초)` : `E2E 실패 ${bad}건 / ${ran}건`);
  process.exit(ok ? 0 : 1);
}
const SHOTS = process.env.SHOTS_DIR || '';
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, 'dist', req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!f.startsWith(path.join(ROOT, 'dist')) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const results = [];
let failed = 0, total = 0, current = 'core';
const part = (name) => { current = name; return name === PART; };
async function check(name, fn) {
  total++;
  if (current !== PART) return;
  if (process.env.TRACE) console.error(`[run] ${name} rss=${(process.memoryUsage().rss/1e6).toFixed(0)}MB`);
  const t0 = Date.now();
  try { await fn(); results.push(`  ✓ ${name}`); }
  catch (e) { failed++; const at = String(e.stack || '').split('\n').find((l) => l.includes('e2e.mjs')) || ''; results.push(`  ✗ ${name}\n      ${String(e.message || e).split('\n')[0]}${at ? `\n      ${at.trim()}` : ''}`); }
  console.log(results[results.length - 1], `(${Date.now() - t0}ms)`);
}
const assert = (c, m) => { if (!c) throw new Error(m); };
/** 서재 한눈에(서재 탭 전체)에서 분야 목차를 연다(분류가 접혀 있으면 먼저 펼침) */
async function openDisc(page, d) {
  await page.waitForSelector(`.ov-disc[data-disc="${d}"]`, { state: 'attached' });
  if (!(await page.isVisible(`.ov-disc[data-disc="${d}"]`))) {
    const cat = await page.evaluate((x) => document.querySelector(`.ov-disc[data-disc="${x}"]`).closest('.ov-cat').dataset.cat, d);
    await page.click(`.ov-head[aria-controls="ov-sub-${cat}"]`);
  }
  await page.click(`.ov-disc[data-disc="${d}"]`);
  await page.waitForSelector(`.shelf-index[data-shelf="${d}"]`);
}

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1, ...opts });
  // 외부 요청이 하나도 없어야 한다(글꼴·three.js 모두 자체 호스팅)
  const external = [];
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => { external.push(r.request().url()); r.abort(); });
  ctx.external = external;
  const page = await ctx.newPage();
  // 열기·새로고침은 앱이 데이터를 다 읽어 window.__ekb가 생길 때(또는 오류 화면)까지 기다린다.
  // 기다리지 않으면 컴퓨터가 바쁠 때 준비 전의 값을 읽어 가끔 실패했다(2026-12-31).
  for (const k of ['goto', 'reload']) {
    const open = page[k].bind(page);
    page[k] = async (...a) => { const r = await open(...a); await page.waitForFunction(() => Boolean(window.__ekb || document.querySelector('.boot-error')), null, { timeout: 10000 }); return r; };
  }
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  // /api/* 4xx(정적 호스팅에는 서버 없음·로그인 안 됨)는 서버 감지의 정상 결과라 콘솔 오류로 세지 않는다.
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text()) && !/\/api\//.test(m.location()?.url || '')) errors.push(`console: ${m.text()}`); });
  return { ctx, page, errors };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: false }); };

const browser = await chromium.launch();
if (process.env.TRACE) {
  const { execSync } = await import('node:child_process');
  setInterval(() => {
    const kb = Number(execSync("ps -eo rss,comm --sort=-rss | grep -m1 chrome | awk '{print $1}'").toString().trim() || 0);
    console.error(`[mem] renderer ${(kb / 1024).toFixed(0)}MB`);
    if (kb > 4e6) { console.error('[mem] 4GB 초과, 중단'); process.exit(3); }
  }, 2000).unref();
}
const { ctx, page, errors } = await newPage(browser);

part('core');
await check('첫 화면(오늘): 오늘의 읽기 두 권, 질문하기·최근 답변, 서재 한눈에(분류→분야)·학습 순서 목차는 서재 탭, 브랜드·아이콘', async () => {
  await page.goto(BASE);
  assert((await page.title()).includes('Curio'), `제목 ${await page.title()}`);
  for (const sel of ['link[rel="icon"]', 'link[rel="apple-touch-icon"]']) {
    const st = await page.evaluate(async (q) => (await fetch(document.querySelector(q).href)).status, sel);
    assert(st === 200, `${sel} ${st}`);
  }
  await page.evaluate(() => window.__ekb.store.update((st) => { st.settings.reading_level = 3; })); // 아래 상세 검사는 심화 단계(전체 절) 기준
  await page.waitForSelector('h1:has-text("오늘의 읽기")');
  assert((await page.$$('.today-book')).length >= 2, '오늘의 읽기 부족');
  // 오늘: 무엇을 할 수 있는지(질문하기) — 서재 점 격자·학습 요약 상자는 홈에 없다
  assert(await page.locator('.ask-home .ask-form input').count() === 1, '홈 질문 입력칸 없음');
  assert(await page.locator('.ask-home .ask-row').count() === 3, '최근 답변 3줄');
  assert(await page.locator('.home .ov-waffle, .home-stats, .home-grid').count() === 0, '홈에 예전 서재·요약 구획이 남음');
  await shot(page, '01-home');
  await page.goto(`${BASE}#/library`);
  await page.waitForSelector('.library-wall .ov-waffle');
  // 서재 개요(기본: 점 격자): 큰 분류 3개 줄에 개념마다 칸 하나, 채운 칸 = 공개된 글이 있는 개념
  const [nCon, nPubCon, nDisc] = await page.evaluate(() => { const K = window.__ekb.KB; return [K.concepts.length, Object.keys(K.ART_BY_CONCEPT).length, Object.keys(K.disciplines).length]; });
  assert(await page.locator('.ov-waffle').count() === 1, '기본 보기가 점 격자가 아님');
  assert(await page.locator('.ov-head').count() === 3, '큰 분류 수');
  assert(await page.locator('.ov-head .cell').count() === nCon, `개념 칸 ${await page.locator('.ov-head .cell').count()} ≠ ${nCon}`);
  assert(await page.locator('.ov-head .cell:not(.plan)').count() === nPubCon, '공개 칸 수');
  assert(await page.locator('.ov-disc').count() === nDisc, '분야 수');
  assert(await page.locator('.ov-head .cell.today').count() >= 2, '오늘의 읽기 표시 없음');
  // 학습 순서 목차: 고른 분야의 개념 전부, 공개된 글만 링크
  const sel = await page.getAttribute('.ov-disc[aria-pressed="true"]', 'data-disc');
  const [nSelCon, nSelArt] = await page.evaluate((d) => { const K = window.__ekb.KB; const cs = K.concepts.filter((c) => c.discipline === d); return [cs.length, cs.filter((c) => K.ART_BY_CONCEPT[c.id]).length]; }, sel);
  assert(await page.locator('.shelf-index .ix-item').count() === nSelCon, `${sel} 목차 항목 수`);
  assert(await page.locator('.shelf-index .ix-item a.spine').count() === nSelArt, `${sel} 목차 링크 수`);
  assert((await page.textContent('.shelf-index .ix-n')).trim() === '01', '학습 순서 번호');
  // 분류 펼치기 → 분야 고르기
  if (!(await page.isVisible('.ov-disc[data-disc="ACC"]'))) await page.click('.ov-head[aria-controls="ov-sub-domain"]');
  assert((await page.getAttribute('.ov-head[aria-controls="ov-sub-domain"]', 'aria-expanded')) === 'true', '분류 펼침 상태');
  await page.click('.ov-disc[data-disc="ACC"]');
  await page.waitForSelector('.shelf-index[data-shelf="ACC"]');
  assert(await page.locator('.shelf-index .ix-item.plan').count() > 0 && await page.locator('.shelf-index .ix-item.plan a').count() === 0, '준비 중 개념이 링크로 표시됨');
  await shot(page, '01b-library-wall');
});

for (const [hash, h1, nav] of [['/library', '서재', 'library'], ['/library/foundations', '서재', 'library'], ['/map', '서재', 'library'], ['/map/concepts', '서재', 'library'], ['/field/ACC', '회계·재무 노선', 'library'], ['/review', '복습', 'review'], ['/ask', '질문 게시판', 'ask'], ['/me', '설정', 'me'], ['/me/settings', '설정', 'me']]) {
  await check(`화면 이동 #${hash}`, async () => {
    await page.goto(`${BASE}#${hash}`);
    await page.waitForSelector(`main h1:has-text("${h1}")`);
    const navHref = { library: '#/library', review: '#/review', ask: '#/ask', me: '#/me' }[nav];
    assert((await page.getAttribute(`.nav a[href="${navHref}"]`, 'aria-current')) === 'page', '현재 메뉴 표시 누락');
  });
}

await check('예전 주소를 새 주소로 바꿔 준다(#a-ID, #today, #foundations, #interview, #gap, #prefs, #explore)', async () => {
  for (const [old, now] of [['a-CS-ALG-002', '#/a/CS-ALG-002'], ['today', '#/'], ['foundations', '#/library/foundations'], ['domain', '#/library/domain'], ['interview', '#/review/questions'], ['gap', '#/me'], ['prefs', '#/me'], ['explore', '#/map/concepts'], ['map', '#/map']]) {
    await page.goto(`${BASE}#${old}`);
    await page.waitForSelector('main h1');
    const h = await page.evaluate(() => location.hash);
    assert(h === now, `#${old} → ${h} (기대 ${now})`);
  }
});

await check('서재에서 책 꺼내기: 목차 제목을 누르면 글이 열림(책 표지 그림 없음), 책갈피 끈 표시', async () => {
  await page.goto(`${BASE}#/library`);
  await openDisc(page, 'MATH');
  await page.click('.spine[data-id="MATH-CALC-001"]');
  await page.waitForFunction(() => location.hash === '#/a/MATH-CALC-001');
  await page.waitForSelector('.art-head h1');
  assert((await page.textContent('main h1')) === '미분과 경사하강법', await page.textContent('main h1'));
  assert(await page.locator('.book-cover, .cover').count() === 0, '책 표지 그림이 남아 있음');
  await page.evaluate(() => window.__ekb.store.update((s) => { s.progress['MATH-CALC-001'] = { ...(s.progress['MATH-CALC-001'] || {}), bookmarked: true, status: 'unread' }; }));
  await page.goto(`${BASE}#/library`);
  await page.waitForSelector('.ov-disc[data-disc="MATH"]', { state: 'attached' });
  assert(await page.locator('.ov-disc[data-disc="MATH"] .cell[data-ribbon="bookmark"]').count() === 1, '서재 개요에 책갈피 표시 없음');
  await openDisc(page, 'MATH');
  assert((await page.getAttribute('.spine[data-id="MATH-CALC-001"]', 'data-ribbon')) === 'bookmark', '책갈피 끈 없음');
  await page.goto(`${BASE}#/library?bm=1`);
  await page.waitForSelector('#lib-results');
  assert((await page.textContent('#lib-results')).includes('미분과 경사하강법'), '책갈피 목록에 없음');
  await page.evaluate(() => window.__ekb.store.update((s) => { delete s.progress['MATH-CALC-001']; }));
});

await check('홈 배너 그림: 글마다 그림이 뜨고, 못 불러오면 목차로 바뀌며, 휴대폰에서도 넘치지 않음', async () => {
  const b = await newPage(browser);
  const loaded = () => [...document.querySelectorAll('.hero-art')].every((i) => i.complete && i.naturalWidth > 0);
  await b.page.goto(BASE);
  await b.page.waitForSelector('.hero-book');
  await b.page.waitForFunction(loaded, null, { timeout: 5000 });
  // 새 글은 그림이 아직 없을 수 있다: 그림이 있는 글은 그 글의 그림을, 없는 글은 목차를 보여 준다
  const withArt = await b.page.evaluate(async () => (await (await fetch('data/index.json')).json()).articles.filter((a) => a.art).map((a) => a.id));
  const pairs = await b.page.$$eval('.hero-book', (e) => e.map((x) => { const i = x.querySelector('.hero-art'); return [x.dataset.id, i?.getAttribute('src') ?? null, i?.alt ?? '', !!x.querySelector('.hero-toc')]; }));
  assert(pairs.length && pairs.every(([id, src, alt, toc]) => (withArt.includes(id) ? src === `art/${id}.webp` && alt === '' && !toc : src === null && toc)), `배너와 그림이 어긋남: ${JSON.stringify(pairs)}`);
  // 제목은 의미대로 나눈 한두 줄이고, 어느 줄도 글자 칸을 넘지 않는다. 그림은 글자 쪽이 옅어지게 가려진다
  const layout = () => [...document.querySelectorAll('.hero-book')].map((h) => {
    const w = h.querySelector('.hero-copy').getBoundingClientRect().width;
    const lines = [...h.querySelectorAll('.hero-line')].map((x) => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect(); });
    return { n: lines.length, over: lines.some((r) => r.width > w + 1), mask: h.querySelector('.hero-art') ? getComputedStyle(h.querySelector('.hero-art')).maskImage : 'gradient(그림 없음)' };
  });
  const okLayout = (v) => v.every((x) => x.n >= 1 && x.n <= 2 && !x.over && x.mask.includes('gradient'));
  const wide = await b.page.evaluate(layout);
  assert(okLayout(wide), `넓은 화면 배너 배치: ${JSON.stringify(wide)}`);
  await b.page.setViewportSize({ width: 390, height: 844 });
  await b.page.waitForFunction(() => !document.querySelector('.hero-art') || document.querySelector('.hero-art').getBoundingClientRect().height < 200);
  const narrow = await b.page.evaluate(layout);
  assert(okLayout(narrow), `휴대폰 배너 배치: ${JSON.stringify(narrow)}`);
  assert(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '휴대폰에서 가로로 넘침');
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
  const c = await newPage(browser);
  await c.page.route('**/art/*.webp', (r) => r.fulfill({ status: 404, body: '' }));
  await c.page.goto(BASE);
  await c.page.waitForSelector('.hero-toc', { state: 'attached', timeout: 5000 });
  await c.page.waitForFunction(() => !document.querySelector('.hero-art'));
  await c.ctx.close();
});

await check('검색 팔레트(/ 키): 글 검색 → Enter로 열기, Esc로 닫기', async () => {
  await page.goto(BASE);
  await page.waitForSelector('.hero-book');
  await page.keyboard.press('/');
  await page.waitForSelector('#palette-q');
  await page.fill('#palette-q', '신뢰구간');
  await page.waitForSelector('#palette-list li[aria-selected="true"]');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.hash === '#/a/STAT-INF-001');
  await page.keyboard.press('Control+k');
  await page.waitForSelector('#palette-q');
  await page.keyboard.press('Escape');
  assert(await page.isHidden('.palette'), '팔레트가 닫히지 않음');
});

await check('설명집 상세: 수식·목차·문항·출처 렌더링', async () => {
  await page.goto(`${BASE}#/a/STAT-INF-001`);
  await page.waitForSelector('.prose h2');
  const n = await page.$$eval('.prose .katex', (e) => e.length);
  assert(n > 50, `KaTeX 요소 ${n}개`);
  assert((await page.$$('.toc li')).length === 15, '목차 15개 아님');
  // 목차 번호 = 본문 절 번호(두 자리), 성격별 묶음
  const tocN = await page.$$eval('.toc .toc-n', (e) => e.map((x) => x.textContent));
  const secN = await page.$$eval('.prose h2 .sec-n', (e) => e.map((x) => x.textContent));
  assert(tocN.length === 15 && tocN.join() === secN.join(), `목차·본문 번호 불일치 ${tocN} / ${secN}`);
  assert(tocN[0] === '00', `첫 절 번호 ${tocN[0]}`);
  assert((await page.$$('.toc .toc-g')).length >= 3, '목차 묶음 부족');
  assert((await page.$$('.prose details.qa')).length >= 3, '문항 부족');
  assert((await page.$$('.sources li')).length >= 2, '출처 부족');
  const closed = await page.$eval('.prose details.qa:not([data-type="easy"])', (d) => !d.open);
  assert(closed, '정답이 기본으로 펼쳐져 있음');
  await shot(page, '02-article');
});

await check('신뢰구간 시뮬레이션(2D) 동작: n 변경 시 통계 갱신', async () => {
  await page.locator('.viz[data-viz="ci"]').scrollIntoViewIfNeeded();
  await page.waitForSelector('.viz[data-viz="ci"] .viz-stat:has-text("참 평균")');
  const before = await page.textContent('.viz[data-viz="ci"] .viz-stat');
  assert(/t 임계값 2\.13\d \(자유도 15\)/.test(before), `t 임계값 표시 오류: ${before}`);
  await page.selectOption('#ci-n', '64');
  const after = await page.textContent('.viz[data-viz="ci"] .viz-stat');
  assert(after !== before && /자유도 63/.test(after), 'n 변경이 반영되지 않음');
  await shot(page, '03-ci');
});

await check('3D 벡터 시각화: WebGL 캔버스 생성, 예제 값 cos≈0.596', async () => {
  await page.goto(`${BASE}#a-MATH-LA-001`);
  await page.locator('.viz[data-viz="vector3d"]').scrollIntoViewIfNeeded();
  await page.waitForSelector('.viz[data-viz="vector3d"] canvas', { timeout: 15000 });
  const txt = await page.textContent('.viz[data-viz="vector3d"] .readout');
  assert(txt.includes('0.596') && txt.includes('53.4°'), `readout: ${txt}`);
  await page.fill('#vec-bx', '2'); // range는 fill 대신 값 설정
  await page.$eval('#vec-by', (el) => { el.value = '4'; el.dispatchEvent(new Event('input')); });
  await page.$eval('#vec-bz', (el) => { el.value = '4'; el.dispatchEvent(new Event('input')); });
  const t2 = await page.textContent('.viz[data-viz="vector3d"] .readout');
  assert(t2.includes('cos θ1.000'), `b=(2,4,4)에서 cos=1이어야 함: ${t2}`);
  await page.waitForTimeout(300);
  await shot(page, '04-vector3d');
});

await check('B-Tree 3D: 삽입·검색 후 불변식 유지와 경로 표시', async () => {
  await page.goto(`${BASE}#a-DE-DB-001`);
  await page.locator('.viz[data-viz="btree3d"]').scrollIntoViewIfNeeded();
  await page.waitForSelector('.viz[data-viz="btree3d"] canvas', { timeout: 15000 });
  await page.click('button:has-text("예제 1 (10→50)")');
  let st = await page.textContent('.viz[data-viz="btree3d"] .viz-stat');
  assert(/키 5개 · 높이 2층/.test(st) && st.includes('만족'), st);
  await page.fill('#bt-key', '40'); await page.click('.viz[data-viz="btree3d"] button:has-text("검색")');
  const log = await page.textContent('.viz[data-viz="btree3d"] .viz-log');
  assert(/40 검색: 찾음 — 읽은 페이지\(노드\) 2개/.test(log), log);
  for (let i = 0; i < 4; i++) await page.click('button:has-text("무작위 5개 삽입")');
  st = await page.textContent('.viz[data-viz="btree3d"] .viz-stat');
  assert(st.includes('불변식 만족'), st);
  await page.waitForTimeout(300);
  await shot(page, '05-btree');
});

await check('임베딩 3D: k 변경 시 Recall/nDCG 재계산, 정답 토글', async () => {
  await page.goto(`${BASE}#a-AI-RAG-001`);
  await page.locator('.viz[data-viz="embed3d"]').scrollIntoViewIfNeeded();
  await page.waitForSelector('.viz[data-viz="embed3d"] canvas', { timeout: 15000 });
  const r5 = await page.textContent('.viz[data-viz="embed3d"] .readout');
  await page.$eval('#emb-k', (el) => { el.value = '12'; el.dispatchEvent(new Event('input')); });
  const r12 = await page.textContent('.viz[data-viz="embed3d"] .readout');
  assert(r5 !== r12, '지표가 변하지 않음');
  const rows = await page.$$eval('.viz[data-viz="embed3d"] tr.in-k', (e) => e.length);
  assert(rows === 12, `상위 k 표시 ${rows}`);
  await shot(page, '06-embed');
});

await check('Big-O 차트: SVG 곡선 6개, 로그 축 전환', async () => {
  await page.goto(`${BASE}#a-CS-ALG-002`);
  await page.locator('.viz[data-viz="bigo"]').scrollIntoViewIfNeeded();
  await page.waitForSelector('.viz[data-viz="bigo"] svg path', { state: 'attached' });
  assert((await page.$$('.viz[data-viz="bigo"] svg path')).length === 6, '곡선 수');
  await page.check('#bigo-log');
  assert((await page.textContent('.viz[data-viz="bigo"] svg')).includes('로그 축'), '로그 축 미반영');
});

await check('학습 상태·북마크·메모가 새로고침 후 유지', async () => {
  await page.goto(`${BASE}#a-CS-ALG-002`);
  assert(await page.isHidden('#tools-pop'), '학습 도구가 처음부터 펼쳐져 있음');
  await page.click('#tools-btn');
  assert((await page.getAttribute('#tools-btn', 'aria-expanded')) === 'true', '학습 도구 aria-expanded');
  await page.click('.status-seg label:has-text("이해 완료")');
  await page.keyboard.press('Escape');
  assert(await page.isHidden('#tools-pop'), 'Esc로 학습 도구가 닫히지 않음');
  await page.click('#bm-btn');
  await page.fill('#notes', '점근 표기는 증가율 비교');
  await page.waitForTimeout(900);
  await page.reload();
  await page.waitForSelector('.prose h2');
  assert(await page.isChecked('input[name="st"][value="understood"]'), '상태 유지 실패');
  assert((await page.getAttribute('#bm-btn', 'aria-pressed')) === 'true', '북마크 유지 실패');
  assert((await page.inputValue('#notes')) === '점근 표기는 증가율 비교', '메모 유지 실패');
});

await check('자가 채점: 채점 저장·새로고침 유지, 기한 도래 시 오늘의 복습에 표시', async () => {
  await page.goto(`${BASE}#a-STAT-INF-001`);
  await page.waitForSelector('.prose details.qa .grade', { state: 'attached' });
  const d = page.locator('.prose details.qa:not([data-type="easy"])').first();
  await d.locator('summary').click();
  await d.locator('.grade button[data-g="again"]').click();
  let c = await page.evaluate(() => window.__ekb.store.state.cards['STAT-INF-001#0']);
  assert(c && c.box === 0 && c.last === 'again', `카드 ${JSON.stringify(c)}`);
  assert((await page.textContent('#quiz-info')).includes('채점 1'), '문항 통계');
  await page.reload();
  await page.waitForSelector('.prose details.qa .grade', { state: 'attached' });
  assert((await page.getAttribute('.prose details.qa[data-qid="STAT-INF-001#0"] .grade button[data-g="again"]', 'aria-pressed')) === 'true', '채점 유지 실패');
  await page.goto(`${BASE}#/review`);
  await page.waitForSelector('#iv-list');
  assert((await page.$$('#iv-list details.qa')).length === 0, '기한 전인데 복습에 나옴');
  await page.evaluate(() => window.__ekb.store.update((s) => { s.cards['STAT-INF-001#0'].due = '2020-01-01T00:00:00Z'; }));
  await page.goto(`${BASE}#/`);
  await page.waitForSelector('.home-progress .due');
  assert((await page.textContent('.home-progress .due')).includes('오늘 복습 1문항'), '오늘 화면 내 진도 줄의 복습 수');
  await page.click('.home-progress .due');
  await page.waitForSelector('#iv-list details.qa');
  assert((await page.$$('#iv-list details.qa')).length === 1, '복습 목록');
  await page.locator('#iv-list details.qa summary').click();
  await page.locator('#iv-list .grade button[data-g="good"]').click();
  c = await page.evaluate(() => window.__ekb.store.state.cards['STAT-INF-001#0']);
  assert(c.box === 1 && Date.parse(c.due) > Date.now() + 2 * 86400000, '복습 채점 반영');
});

await check('30초 설명: 저장 유지, 서버가 없으면 피드백 버튼 숨김', async () => {
  await page.goto(`${BASE}#a-CS-ALG-002`);
  assert(await page.isHidden('#explain-tips'), '쓰는 요령이 처음부터 펼쳐짐');
  await page.click('#explain-tip');
  assert(await page.isVisible('#explain-tips') && (await page.getAttribute('#explain-tip', 'aria-expanded')) === 'true', '쓰는 요령이 열리지 않음');
  await page.click('#explain-tip');
  await page.fill('#explain', 'Big-O는 입력이 커질 때 비용 증가율을 상수배를 빼고 비교하는 상한 표기다.');
  await page.waitForTimeout(900);
  await page.reload();
  await page.waitForSelector('#explain');
  assert((await page.inputValue('#explain')).startsWith('Big-O는'), '설명 유지 실패');
  assert(await page.isHidden('#explain-fb'), '피드백 버튼이 보임');
  await page.waitForSelector('#explain-setup', { state: 'visible' });
});

await check('학습 단계: 1단계는 한눈에 보기만, 단계 선택은 기억됨', async () => {
  await page.evaluate(() => window.__ekb.store.update((st) => { st.settings.reading_level = 1; delete st.progress['AI-EMB-001']; }));
  await page.goto(`${BASE}#a-AI-EMB-001`);
  await page.waitForSelector('#lvl-seg');
  const vis = async () => page.$$eval('#prose section.lv', (ss) => ss.filter((x) => getComputedStyle(x).display !== 'none').length);
  const v1 = await vis();
  assert(await page.isVisible('#prose section.lv[data-level="1"] h2'), '한눈에 보기 안 보임');
  assert(!(await page.isVisible('#prose section.lv[data-level="3"] h2')), '1단계에서 심화 절이 보임');
  assert((await page.$$('#prose section.lv[data-level="1"] details.qa[data-type="easy"]')).length >= 2, '쉬운 질문 부족');
  await page.click('#lvl-seg label:has-text("기본")');
  const v2 = await vis();
  assert(v2 > v1, `2단계에서 더 보여야 함 ${v1}→${v2}`);
  await page.reload(); await page.waitForSelector('#lvl-seg');
  assert(await page.isChecked('input[name="lvl"][value="2"]'), '단계 기억 실패');
  await page.click('#lvl-seg label:has-text("심화")');
  assert(await page.isVisible('#prose section.lv[data-level="3"] h2'), '3단계에서 심화 절 안 보임');
  // 접힌 절을 목차에서 누르면 그 단계로 펼치고 그 절로 간다
  await page.click('#lvl-seg label:has-text("입문")');
  const off = page.locator('.toc li.off[data-level="3"] a').first();
  const target = await off.getAttribute('data-target');
  await off.click();
  await page.waitForFunction(() => document.querySelector('input[name="lvl"][value="3"]')?.checked);
  assert(await page.isVisible(`#${target}`), '목차로 연 심화 절이 안 보임');
});

await check('설명집을 열어도 학습 상태를 자동 변경하지 않음', async () => {
  await page.goto(`${BASE}#a-MATH-LA-001`);
  await page.waitForSelector('.prose h2');
  const st = await page.evaluate(() => window.__ekb.store.state.progress['MATH-LA-001']?.status);
  assert(st === 'unread', `자동 변경됨: ${st}`);
});

await check('이해 완료 문서는 오늘의 추천에서 제외되고 다음 순서로 진행', async () => {
  await page.goto(`${BASE}#/`);
  await page.waitForSelector('.today-book');
  const ids = await page.$$eval('.today-book', (e) => e.map((x) => x.dataset.id));
  assert(ids.length >= 2 && ids.every(Boolean), `오늘의 읽기 ID 없음: ${ids}`);
  assert(await page.locator('.today-book .cover').count() === 0, '오늘의 읽기에 표지 그림이 남아 있음');
  assert(!ids.includes('CS-ALG-002'), `이해 완료 문서가 추천됨: ${ids}`);
});

await check('검색: 한글·영문·별칭·띄어쓰기 무시', async () => {
  const q = async (s) => { await page.goto(`${BASE}#/library`); await page.fill('#lib-q', s); await page.waitForTimeout(80); return page.$$eval('#lib-results .card', (e) => e.map((x) => x.dataset.id)); };
  assert((await q('신뢰구간'))[0] === 'STAT-INF-001', '신뢰구간');
  assert((await q('cosine'))[0] === 'MATH-LA-001', 'cosine');
  assert((await q('PostgreSQL 인덱스'))[0] === 'DE-DB-001', 'PostgreSQL 인덱스');
  assert((await q('코사인유사도'))[0] === 'MATH-LA-001', '코사인유사도');
  assert((await q('Big-O'))[0] === 'CS-ALG-002', 'Big-O');
  assert((await q('없는주제xyz')).length === 0, '무관 검색 결과');
  await page.fill('#lib-q', ''); await page.click('.tab[href="#/library/engineering"]');
  await page.waitForFunction(() => location.hash === '#/library/engineering');
  await page.waitForFunction((n) => document.querySelector('#lib-count')?.textContent.startsWith(`${n}편`), await page.evaluate(() => window.__ekb.KB.ARTICLES.filter((a) => a.track === 'engineering').length));
  const engN = await page.evaluate(() => window.__ekb.KB.articles.filter((a) => a.track === 'engineering' && a.status === 'published').length);
  assert((await page.$$('#lib-results .card')).length === engN, '트랙 필터');
  await page.click('.tab[href="#/library"]'); await page.check('#lib-bm');
  const bm = await page.$$eval('#lib-results .card', (e) => e.map((x) => x.dataset.id));
  assert(bm.length === 1 && bm[0] === 'CS-ALG-002', `북마크 필터 ${bm}`);
  await page.uncheck('#lib-bm');
});

await check('개념 탐색: 분야별 목록, 개념 선택 → 학습 경로(선행 순서)·다음 개념, 검색·준비 중 숨기기, 예전 #map 주소', async () => {
  await page.goto(`${BASE}#explore`);
  await page.waitForSelector('.ex-list');
  assert((await page.getAttribute('.tab[href="#/map/concepts"]', 'aria-current')) === 'page', '예전 주소가 개념 탐색으로 가지 않음');
  assert((await page.$$('canvas')).length === 0, '3D 캔버스가 남아 있음');
  const nC = await page.evaluate(() => window.__ekb.KB.concepts.length);
  assert((await page.$$('.ex-item')).length === nC, '개념 수');
  assert((await page.textContent('#ex-count')) === `${nC}개 표시`, await page.textContent('#ex-count'));
  // 선행이 있는 개념을 골라 경로를 확인(앱의 계산 결과와 화면이 같아야 함)
  const target = await page.evaluate(() => window.__ekb.KB.concepts.find((c) => window.__ekb.DEPTH[c.id] >= 2).id);
  await page.click(`.ex-item[data-cid="${target}"]`);
  await page.waitForSelector('#ex-detail .ex-path');
  assert((await page.getAttribute(`.ex-item[data-cid="${target}"]`, 'aria-pressed')) === 'true', '선택 표시');
  const pathIds = await page.$$eval('#ex-detail .ex-path li:not(.here) button', (bs) => bs.map((b) => b.dataset.cid));
  assert(pathIds.length >= 2, `경로가 2단계 미만: ${pathIds}`);
  const depths = await page.evaluate((ids) => ids.map((id) => window.__ekb.DEPTH[id]), pathIds);
  assert(depths.every((d, i) => i === 0 || depths[i - 1] <= d), `경로 순서가 선행 깊이 순이 아님: ${depths}`);
  // 경로 속 개념을 누르면 그 개념으로 이동
  await page.click(`#ex-detail .ex-path li button[data-cid="${pathIds[0]}"]`);
  assert((await page.getAttribute(`.ex-item[data-cid="${pathIds[0]}"]`, 'aria-pressed')) === 'true', '경로에서 이동');
  // 검색·숨기기
  const t = await page.evaluate((id) => window.__ekb.KB.concepts.find((c) => c.id === id).title_ko, target);
  await page.fill('#ex-q', t);
  assert(await page.isVisible(`li[data-cid="${target}"]`), '검색 결과에 없음');
  const shown = Number((await page.textContent('#ex-count')).replace(/\D/g, ''));
  assert(shown >= 1 && shown < nC, `검색 후 ${shown}개`);
  await page.fill('#ex-q', '');
  await page.check('#ex-hide');
  const planned = await page.$$eval('li[data-planned]', (ls) => ls.filter((l) => !l.hidden).length);
  assert(planned === 0, `준비 중 ${planned}개가 보임`);
  await page.uncheck('#ex-hide');
  await shot(page, '07-explore');
});

await check('실무 기술 탭: 기초 학문처럼 학습 단계 배치, 직무·공고·우선순위 표시 없음', async () => {
  await page.goto(`${BASE}#/library/engineering`);
  await page.waitForSelector('#lib-results .row-step-h');
  assert((await page.textContent('#lib-results .row-step-h')).includes('1단계'), '첫 단계 표시 없음');
  const txt = await page.textContent('.library');
  for (const w of ['우선순위', '공고', '직무']) assert(!txt.includes(w), `남은 문구: ${w}`);
  assert(await page.locator('#lib-role, .prio, .planned-table').count() === 0, '직무 필터·우선순위 막대가 남음');
  await page.goto(`${BASE}#/me/gap`);
  await page.waitForSelector('main h1');
  assert((await page.textContent('main h1')).trim() === '설정' && await page.locator('#gap-table, #jd-form').count() === 0, '예전 Skill Gap 주소는 설정 화면으로');
  await shot(page, '08-engineering');
});

await check('직접 해보기: 기본 결과, 슬라이더 실행, 무한 반복 시간 초과, 원래 코드 복구', async () => {
  await page.goto(`${BASE}#a-MATH-CALC-001`);
  const play = page.locator('.play').first();
  await play.locator('input[type=range]').first().waitFor();
  assert((await play.locator('.play-result').textContent()).includes('2.01696'), '기본값 결과(2.01696) 없음');
  await play.locator('input[data-name="lr"]').evaluate((el) => { el.value = '1.1'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForFunction(() => document.querySelector('.play .play-result')?.textContent.includes('10.46496'), null, { timeout: 5000 });
  await play.locator('summary').click();
  await play.locator('textarea').fill('while (true) {}');
  await play.locator('.play-run').click();
  await page.waitForFunction(() => document.querySelector('.play .play-out')?.textContent.includes('시간 초과'), null, { timeout: 6000 });
  await play.locator('.play-code textarea').fill('result(lr * 2)');
  await play.locator('.play-run').click();
  await page.waitForFunction(() => document.querySelector('.play .play-result')?.textContent.includes('2.2'), null, { timeout: 5000 });
  await play.locator('.play-reset').click();
  await page.waitForFunction(() => document.querySelector('.play .play-result')?.textContent.includes('10.46496'), null, { timeout: 5000 });
  assert(!errors.length, errors.join(' | '));
});

await check('기술 동향 삭제: 탭·글·검색 결과 없음, 옛 주소는 서재로, 다른 탭에서 고른 분야는 풀림', async () => {
  await page.goto(`${BASE}#/library`);
  await page.waitForSelector('#lib-results .card');
  assert(!(await page.locator('.tabs, [aria-label="서재 구역"]').first().textContent()).includes('기술 동향'), '기술 동향 탭이 남음');
  const left = await page.evaluate(() => { const { KB } = window.__ekb; return { arts: KB.ARTICLES.filter((x) => x.track === 'trends' || x.id.startsWith('TREND-')).length, idx: JSON.stringify(KB.INDEX).includes('TREND-') }; });
  assert(!left.arts && !left.idx, `남은 데이터 ${JSON.stringify(left)}`);
  // 탭의 편수 합 = 전체
  const n = await page.$$eval('[aria-label="서재 구역"] a', (els) => els.map((e) => Number(e.textContent.match(/(\d+)\s*$/)?.[1])));
  assert(n.length === 5 && n[0] === n[1] + n[2] + n[3], `탭 편수 ${n.join(',')}`);
  // 예전 탭 주소는 서재로, 삭제한 글 주소는 안내로(지난 학습 기록이 있어도 화면이 깨지지 않음)
  await page.goto(`${BASE}#trends`); await page.waitForFunction(() => location.hash === '#/library');
  await page.goto(`${BASE}#/library/trends`); await page.waitForSelector('#lib-results .card');
  await page.goto(`${BASE}#a-TREND-DB-001`); await page.waitForFunction(() => document.querySelector('main h1')?.textContent.includes('책을 찾을 수 없습니다'));
  // 다른 탭에서 고른 분야(이 탭에 없는 것)는 풀림
  await page.goto(`${BASE}#/library/domain?disc=ACC`);
  await page.waitForSelector('.domain-field[data-disc="ACC"]');
  assert(await page.locator('.domain-field[data-disc="IND"]').count() === 0, '분야 고정이 안 됨');
  await page.click('.tab[href="#/library/foundations"]');
  const nF = await page.evaluate(() => window.__ekb.KB.ARTICLES.filter((x) => x.track === 'foundations').length);
  await page.waitForFunction((k) => document.querySelector('#lib-count')?.textContent.startsWith(`${k}편`), nF);
  assert(!errors.length, errors.join(' | '));
});

await check('문서 ID는 화면에 보이지 않음(주소·데이터에만), 산업 도메인 → 크로스도메인', async () => {
  const seen = () => page.evaluate(() => {
    const re = /\b[A-Z]{2,6}-[A-Z]{2,10}-\d{3}\b/; const out = [];
    const t = document.body.textContent.match(re); if (t) out.push(t[0]);
    for (const el of document.querySelectorAll('[title],[aria-label],[alt],[placeholder]')) for (const k of ['title', 'aria-label', 'alt', 'placeholder']) { const m = (el.getAttribute(k) || '').match(re); if (m) out.push(`${k}=${m[0]}`); }
    return out;
  });
  for (const r of ['/', '/ask', '/news', '/library', '/library/foundations', '/library/engineering', '/library/domain', '/map', '/map/concepts', '/field/IND', '/review', '/review/questions', '/me', '/me/gap', '/me/settings', '/a/IND-ERP-001', '/a/DE-DB-001']) {
    await page.goto(`${BASE}#${r}`); await page.waitForSelector('main h1'); if (r.startsWith('/a/')) await page.waitForSelector('#prose');
    const left = await seen(); assert(!left.length, `${r}: ${left.join(', ')}`);
  }
  await page.goto(`${BASE}#/library/domain`); await page.waitForSelector('.domain-field[data-disc="IND"]');
  const t = await page.locator('main').textContent();
  assert(t.includes('크로스도메인') && !t.includes('산업 도메인'), '크로스도메인 명칭 미적용');
  await page.goto(`${BASE}#/library?q=ERP`); await page.waitForSelector('#lib-results .card');
  const found = await seen(); assert(!found.length, `서재 검색 결과: ${found.join(', ')}`);
  await page.fill('#lib-q', ''); await page.goto(`${BASE}#/`); await page.reload(); await page.waitForSelector('main h1'); // 검색어(메모리 상태)를 다음 테스트에 남기지 않음
});

await check('도메인 노트: 분야별 목록·준비 중 주제, 공학 설명집과 양방향 연결, Library 필터', async () => {
  await page.goto(`${BASE}#/library/domain`);
  const industry = page.locator('.domain-field[data-disc="IND"]');
  assert(await industry.locator('h2 .chip').count() === 0, '크로스도메인 제목에 업종 배지가 표시됨');
  const common = industry.locator('.domain-shelf[data-shelf="공통"]');
  const manufacturing = industry.locator('.domain-shelf[data-shelf="제조"]');
  // 목차(챕터)는 접지 않고 펼쳐 둔다: 제목 아래 노트 행이 바로 보임
  assert(await common.locator('.domain-chapter .chapter-h').filter({ hasText: '시스템과 데이터' }).isVisible(), '공통 서가 목차 없음');
  assert(await industry.locator('.domain-shelf[data-shelf="금융"] .chapter-h').filter({ hasText: '지급결제' }).isVisible(), '금융 서가 목차 없음');
  const erp = common.locator('.note-card[data-id="IND-ERP-001"]');
  await erp.waitFor();
  assert((await erp.locator('.note-shelf-badge').textContent()) === '공통', 'ERP 카드 공통 배지 누락');
  const bom = manufacturing.locator('.note-card[data-id="IND-BOM-001"]');
  await bom.waitFor();
  assert((await bom.locator('.note-shelf-badge').textContent()) === '제조', 'BOM 카드 제조 배지 누락');
  for (const [name, id] of [['반도체', 'IND-SEMI-001'], ['자동차', 'IND-AUTO-001']]) {
    const sector = manufacturing.locator(`.domain-sector[data-sector="${name}"]`);
    const card = sector.locator(`.note-card[data-id="${id}"]`);
    await card.waitFor();
    assert((await card.locator('.note-shelf-badge').textContent()) === '제조', `${name} 카드 제조 배지 누락`);
  }
  const finance = industry.locator('.domain-shelf[data-shelf="금융"]');
  const cardPayment = finance.locator('.note-card[data-id="IND-PAY-001"]');
  await cardPayment.waitFor();
  assert((await cardPayment.locator('.note-shelf-badge').textContent()) === '금융', '카드 지급결제 금융 배지 누락');
  assert(Number(await page.locator('.tab[href="#/library/domain"] .count').textContent()) >= 1, '구역 개수 없음');
  // 보강 대기 노트는 보강이 끝나면 플래그가 없어지므로 ID를 고정하지 않고 원본(content/domain)에서 고른다
  const pendingIds = loadContent().articles.filter((a) => a.meta.status === 'published' && a.meta.quality_pending === true).map((a) => a.meta.id);
  for (const id of pendingIds) {
    await page.goto(`${BASE}#a-${id}`);
    await page.waitForFunction((x) => document.querySelector('.art-head')?.textContent.includes(x), await page.evaluate((x) => window.__ekb.KB.ARTICLES.find((a) => a.id === x).title, id));
    assert((await page.locator('.art-head').textContent()).includes('보강 예정'), `${id}: 보강 예정 표시 없음`);
  }
  await page.goto(`${BASE}#a-IND-ERP-001`);
  await page.waitForFunction((x) => document.querySelector('.art-head')?.textContent.includes(x), await page.evaluate(() => window.__ekb.KB.ARTICLES.find((a) => a.id === 'IND-ERP-001').title));
  assert(!(await page.locator('.art-head').textContent()).includes('보강 예정'), '기준 노트에 보강 예정 표시');
  await page.goto(`${BASE}#a-IND-ERP-001`);
  await page.waitForSelector('.art-head');
  assert((await page.locator('.art-head .eyebrow').textContent()).includes('도메인 노트'), '트랙 표시 없음');
  assert((await page.locator('.art-head .note-shelf-badge').textContent()) === '공통', '상세 공통 배지 누락');
  const fwd = await page.$$eval('.knowledge-links li a', (els) => els.map((e) => e.getAttribute('href')));
  assert(fwd.includes('#/a/DE-PIPE-001'), `이어지는 설명집 ${fwd.join(',')}`);
  const kText = await page.locator('.knowledge-links').textContent();
  assert(kText.includes('이 현장에서 쓰이는 지식') && kText.includes('회계 기초'), `그래프 연결(응용) 누락: ${kText.slice(0, 200)}`);
  assert(await page.locator('.article .relations').count() === 0, '도메인 노트에 중복 개념 연결');
  await page.goto(`${BASE}#a-DE-PIPE-001`);
  await page.waitForSelector('.art-head');
  const back = await page.$$eval('.knowledge-links li a', (els) => els.map((e) => e.getAttribute('href')));
  assert(back.includes('#/a/IND-ERP-001'), `역방향 연결 ${back.join(',')}`);
  await page.goto(`${BASE}#/library/domain`);
  await page.waitForSelector('.domain-field[data-disc="ACC"]');
  const acc = await page.locator('.domain-field[data-disc="ACC"]').textContent();
  assert(acc.includes('재무회계') && acc.includes('원가·관리회계') && acc.includes('자격 수준') && acc.includes('준비 중'), `회계 사다리 ${acc.slice(0, 200)}`);
  await page.goto(`${BASE}#/library`);
  await page.reload(); // 앞 테스트의 검색어·북마크 필터(메모리 상태) 초기화
  await page.waitForSelector('#lib-q');
  await page.fill('#lib-q', 'ERP');
  await page.waitForFunction(() => /^\d+편/.test(document.querySelector('#lib-count')?.textContent || ''));
  const ids = await page.$$eval('#lib-results .card', (els) => els.map((e) => e.dataset.id));
  assert(ids.length >= 1 && ids.some((t) => t.includes('IND-ERP-001')), `서재 검색 결과 ${ids.join(',')}`);
  await page.fill('#lib-q', '');
  await page.goto(`${BASE}#/field/ACC`);
  await page.waitForSelector('.line .station');
  assert((await page.textContent('.field-page')).includes('재무회계') && (await page.$$('.station.st-open, .station.st-done')).length >= 1, '회계 노선');
  await page.goto(`${BASE}#/library/engineering`);
  await page.waitForSelector('#lib-results .row-step-h');
  assert(!(await page.textContent('#lib-results')).includes('회계 기초'), '실무 기술 목록에 도메인 개념이 섞임');
  assert(!errors.length, errors.join(' | '));
});

await check('글 끝: 이해했어요 → 기록·다음 글, 취소, 신뢰 표시. 복습할 것이 없는 날의 다섯 문항', async () => {
  const before = await page.evaluate(() => JSON.stringify(window.__ekb.store.state));
  await page.evaluate(() => window.__ekb.store.update((s) => { s.progress = {}; s.cards = {}; s.readLog = []; }));
  await page.goto(`${BASE}#/`); await page.waitForSelector('.home-progress.first');
  await page.goto(`${BASE}#/a/DE-SQL-001`); await page.waitForSelector('#prose');
  assert(/출처 \d+곳/.test(await page.textContent('.art-trust')), '신뢰 표시 없음');
  await page.click('#finish-done');
  assert(await page.evaluate(() => window.__ekb.store.state.progress['DE-SQL-001'].status) === 'understood', '이해 기록');
  const nx = await page.evaluate(() => { const xs = window.__ekb.KB.ARTICLES.filter((x) => x.track === 'engineering'); return xs[xs.findIndex((x) => x.id === 'DE-SQL-001') + 1].id; });
  assert((await page.getAttribute('.finish-next', 'href')) === `#/a/${nx}`, '다음 글 연결');
  await page.click('.finish .linkish');
  assert(await page.evaluate(() => window.__ekb.store.state.progress['DE-SQL-001'].status) === 'reading', '기록 취소');
  await page.goto(`${BASE}#/`); await page.waitForSelector('.hp-week');
  assert((await page.$$('.hp-week li.on')).length === 1 && (await page.$$('.hp-week li')).length === 7, '최근 7일');
  await page.goto(`${BASE}#/review`); await page.waitForSelector('#iv-five details');
  assert((await page.$$('#iv-five details')).length === 5, '다섯 문항');
  assert(new Set(await page.$$eval('#iv-five .qa-from', (e) => e.map((x) => x.textContent))).size === 5, '문항이 한 글에 몰림');
  await page.locator('#iv-five summary').first().click();
  await page.locator('#iv-five .grade button[data-g="good"]').first().click();
  await page.waitForFunction(() => document.querySelector('.five .row-group-h')?.textContent.includes('1 / 5'));
  assert((await page.$$('#iv-five details')).length === 5, '채점한 문항이 사라짐');
  await page.evaluate((b) => window.__ekb.store.update((s) => { Object.assign(s, JSON.parse(b)); }), before);
  assert(!errors.length, errors.join(' | '));
});

await check('휴대폰: 지금 보는 서재 탭이 화면 안에 보이고, 서재에서 모든 분야 노선으로 갈 수 있음', async () => {
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}#/map/concepts`); await page.waitForSelector('.ex-list');
  const r = await page.evaluate(() => { const b = document.querySelector('.tabs [aria-current="page"]').getBoundingClientRect(); return [b.left, b.right, innerWidth]; });
  assert(r[0] >= 0 && r[1] <= r[2], `탭이 화면 밖: ${r}`);
  await page.setViewportSize(size);
  await page.goto(`${BASE}#/library`); await page.waitForSelector('.library');
  const ds = await page.evaluate(() => { const K = window.__ekb.KB; return K.DISC_ORDER.filter((d) => K.concepts.some((c) => c.discipline === d)); });
  assert(ds.length >= 15, `분야 ${ds.length}개`);
  for (const d of ds) { await openDisc(page, d); await page.waitForSelector(`.shelf-index[data-shelf="${d}"] a[href="#/field/${d}"]`, { timeout: 3000 }); }
});

await check('학습 기록 보관: 파일로 저장 → 기록을 지운 뒤 불러와 되살림, 다른 파일은 거절', async () => {
  const before = await page.evaluate(() => JSON.stringify(window.__ekb.store.state));
  await page.evaluate(() => window.__ekb.store.update((s) => { s.progress['CS-ALG-002'] = { status: 'understood', bookmarked: true, notes: '되살릴 메모', explanation: '되살릴 설명', last_read_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z' }; }));
  await page.goto(`${BASE}#/me`); await page.waitForSelector('#rec-save');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#rec-save')]);
  const file = await dl.path();
  assert(/^curio-record-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  await page.evaluate(() => window.__ekb.store.update((s) => { s.progress = {}; s.cards = {}; }));
  await page.setInputFiles('#rec-load', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await page.waitForFunction(() => document.getElementById('rec-msg').textContent.includes('불러오지 않았습니다'));
  assert(await page.evaluate(() => Object.keys(window.__ekb.store.state.progress).length) === 0, '잘못된 파일이 기록을 바꿈');
  await page.setInputFiles('#rec-load', { name: 'r.json', mimeType: 'application/json', buffer: fs.readFileSync(file) });
  await page.waitForFunction(() => document.getElementById('rec-msg').textContent.includes('합쳤습니다'));
  const p = await page.evaluate(() => window.__ekb.store.state.progress['CS-ALG-002']);
  assert(p.notes === '되살릴 메모' && p.explanation === '되살릴 설명' && p.status === 'understood', JSON.stringify(p));
  await page.evaluate((b) => window.__ekb.store.update((s) => { Object.assign(s, JSON.parse(b)); }), before);
  assert(!errors.length, errors.join(' | '));
});

await check('Interview: 전체 문항 표시, 유형 필터, 답 접힘', async () => {
  await page.goto(`${BASE}#/review/questions`);
  await page.waitForSelector('#iv-list details');
  const nQ = await page.evaluate(() => window.__ekb.KB.questions.length);
  // 접힌 문항 한 줄은 낮아야 한다(펼침 표시·유형·질문이 한 줄 흐름. 예전에 질문이 18px 열로 밀려 958px가 된 적 있음)
  const sumH = await page.$eval('#iv-list details summary', (e) => e.getBoundingClientRect().height);
  assert(sumH < 120, `접힌 문항 높이 ${sumH}px`);
  // 20문항씩 보여 주되 끝까지 이으면 전체가 빠짐없이 나온다
  assert((await page.$$('#iv-list details')).length === 20, '처음 묶음은 20문항');
  while (await page.locator('#iv-more').count()) await page.$eval('#iv-more', (b) => b.click());
  const qids = await page.$$eval('#iv-list details', (els) => els.map((e) => e.dataset.qid));
  assert(qids.length === nQ && new Set(qids).size === nQ, `문항 수 ${qids.length}/${nQ}`);
  await page.selectOption('#iv-type', 'applied');
  while (await page.locator('#iv-more').count()) await page.$eval('#iv-more', (b) => b.click());
  const n = (await page.$$('#iv-list details')).length;
  assert(n > 0 && n < nQ, `필터 ${n}`);
  await page.click('#iv-rand');
  assert((await page.$$('#iv-list details.picked')).length === 1, '무작위 선택');
});

await check('설정: 계정·매일 읽기·화면 한 화면, 변경 저장, 백업·진행·Skill Gap 화면 없음', async () => {
  await page.goto(`${BASE}#/me`);
  await page.waitForSelector('#prefs-form');
  assert(await page.locator('#account-info').count() === 1, '계정 영역 없음');
  assert(await page.locator('#ex-btn, #im-text, #reset-btn, .heatmap, #gap-table, #pf-tz, #pf-shelf, .me-page [role="tablist"]').count() === 0, '정리한 항목이 남음');
  assert(await page.locator('#pf-rd').count() === 0, '주간 복습 요일 설정이 남음');
  await page.fill('#pf-f', '2'); await page.locator('#pf-f').blur();
  await page.reload(); await page.waitForSelector('#pf-f');
  assert(await page.inputValue('#pf-f') === '2', '설정 저장 실패');
  await page.fill('#pf-f', '1'); await page.locator('#pf-f').blur();
  // 저장 구조는 그대로: 화면에서 뺀 필드도 남아 있다
  assert(await page.evaluate(() => Array.isArray(window.__ekb.store.state.evidence) && 'manualPriority' in window.__ekb.store.state && Array.isArray(window.__ekb.store.state.settings.selected_roles) && window.__ekb.store.state.settings.weekly_review_day === 1), '저장 구조가 바뀜');
});

await check('화면 설정: 본문·코드 글꼴·테마·글자 크기 적용, 새로고침 후 유지, 학습 기록과 분리, 서재 한눈에는 점 격자 하나', async () => {
  await page.goto(`${BASE}#/me`);
  await page.selectOption('#font-body', 'pretendard');
  await page.selectOption('#font-mono', 'jetbrains');
  await page.click('fieldset.seg label:has-text("어둡게")');
  await page.click('fieldset.seg label:has-text("크게")');
  await page.waitForFunction(() => document.fonts.check('16px "Pretendard Variable"', '가'), null, { timeout: 8000 });
  await page.reload(); await page.waitForSelector('#font-body');
  const v = await page.evaluate(() => ({ h: getComputedStyle(document.querySelector('main h1')).fontFamily, b: getComputedStyle(document.querySelector('.fp-b')).fontFamily, m: getComputedStyle(document.querySelector('.fp-m')).fontFamily, theme: document.documentElement.dataset.theme, size: document.documentElement.dataset.size }));
  assert(v.h.includes('Pretendard') && v.b.includes('Pretendard') && v.m.includes('JetBrains') && v.theme === 'dark' && v.size === 'l', JSON.stringify(v));
  assert(await page.locator('#font-heading, #font-ui').count() === 0, '제목·메뉴 글꼴 선택이 남음');
  const inState = await page.evaluate(() => JSON.stringify(window.__ekb.store.state).includes('Pretendard'));
  assert(!inState, '화면 설정이 학습 기록에 섞임');
  await page.goto(`${BASE}#/library`);
  await page.waitForSelector('.ov-waffle');
  assert(await page.locator('#shelf-gear, #shelf-view').count() === 0, '서재 보기 전환이 남음');
  await page.goto(`${BASE}#/me`);
  await page.click('button:has-text("화면 설정 기본값으로")');
  assert(await page.evaluate(() => !document.documentElement.dataset.theme && !document.documentElement.dataset.size), '기본값 복원');
});

/* ===== Interactive Knowledge Engine(선언형 viz 블록) ===== */
const ivz = (id) => `figure[data-ivz-id="${id}"]`;
async function ivzReady(pg, id) {
  await pg.locator(ivz(id)).scrollIntoViewIfNeeded();
  await pg.waitForSelector(`${ivz(id)}.ivz-ready`, { timeout: 5000 });
}
const setRange = (pg, id, key, v) => pg.$eval(`${ivz(id)} input[data-key="${key}"]`, (el, x) => { el.value = String(x); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
const outVal = (pg, id, key) => pg.$eval(`${ivz(id)} [data-out="${key}"]`, (td) => Number(td.dataset.value));
/** 새 브라우저에서 시작하는 묶음: 상세 검사 기준인 심화 단계로 맞춘다 */
const openAtFullLevel = async () => {
  await page.goto(BASE);
  await page.evaluate(() => window.__ekb.store.update((st) => { st.settings.reading_level = 3; }));
};
const nearly = (a, e, tol = 1e-9) => Math.abs(a - e) <= tol * Math.max(1, Math.abs(e));

if (part('engine')) await openAtFullLevel();
await check('엔진: 정적 대체 결과가 빌드 HTML에 있고(기본값 계산), 마운트 후 인터랙티브로 전환', async () => {
  const html = await page.evaluate(async () => (await (await fetch('data/a/ME-SOLID-001.json')).json()).html);
  assert(/class="mini ivz-static"/.test(html) && />0\.125</.test(html), '정적 기본값 표 없음');
  await page.goto(`${BASE}#a-ME-SOLID-001`);
  await ivzReady(page, 'tension-steel');
  assert(await page.$eval(`${ivz('tension-steel')} .ivz-static-title`, (e) => e.hidden), '정적 제목이 숨겨지지 않음');
  assert(nearly(await outVal(page, 'tension-steel', 'deltaMm'), 0.125), '기본 ΔL');
});

await check('엔진: 슬라이더 → 결과값·도형·그래프 점 변화 → 원래 값 복원(인장)', async () => {
  const barW0 = Number(await page.$eval(`${ivz('tension-steel')} [data-role="bar"]`, (e) => e.getAttribute('width')));
  const pt0 = await page.$eval(`${ivz('tension-steel')} [data-role="plot-point"]`, (e) => e.getAttribute('cy'));
  await setRange(page, 'tension-steel', 'young', 2000);
  assert(nearly(await outVal(page, 'tension-steel', 'deltaMm'), 12.5), 'E=2000 → ΔL 12.5');
  const barW1 = Number(await page.$eval(`${ivz('tension-steel')} [data-role="bar"]`, (e) => e.getAttribute('width')));
  assert(barW1 > barW0 + 10, `막대가 늘어나지 않음 ${barW0} → ${barW1}`);
  await setRange(page, 'tension-steel', 'force', 2000);
  assert((await page.$eval(`${ivz('tension-steel')} [data-role="plot-point"]`, (e) => e.getAttribute('cy'))) !== pt0, '그래프 점 고정');
  assert((await page.textContent(`${ivz('tension-steel')} .ivz-diag`)).includes('작은 변형'), '큰 변형률 경고 없음');
  await page.click(`${ivz('tension-steel')} .ivz-reset`);
  assert(nearly(await outVal(page, 'tension-steel', 'deltaMm'), 0.125), '복원 실패');
  assert((await page.inputValue(`${ivz('tension-steel')} input[data-key="young"]`)) === '200000', '슬라이더 복원 실패');
});

await check('엔진: 키보드 조작(→ 키) 반영, 여러 블록 상태 독립', async () => {
  await page.focus(`${ivz('tension-steel')} input[data-key="force"]`);
  await page.keyboard.press('ArrowRight');
  assert(nearly(await outVal(page, 'tension-steel', 'deltaMm'), 0.13125), '키보드 → F=1050');
  await ivzReady(page, 'spring-static');
  assert(nearly(await outVal(page, 'spring-static', 'xMm'), 2), '다른 블록이 영향받음');
  await setRange(page, 'spring-static', 'force', 50); await setRange(page, 'spring-static', 'k', 25);
  assert(nearly(await outVal(page, 'spring-static', 'energyMJ'), 50), '스프링 U');
  assert(nearly(await outVal(page, 'tension-steel', 'deltaMm'), 0.13125), '인장 블록이 바뀜');
});

await check('엔진: 틈새 유동 h 2배 → 유량 8배, 끼워맞춤 판정 전환, 무효 조합은 블록만 안내', async () => {
  await page.goto(`${BASE}#a-ME-FLUID-001`);
  await ivzReady(page, 'slit-flow');
  const q0 = await outVal(page, 'slit-flow', 'flowMlMin');
  assert(nearly(q0, 0.006), `기본 유량 ${q0}`);
  await setRange(page, 'slit-flow', 'gapUm', 40);
  assert(nearly((await outVal(page, 'slit-flow', 'flowMlMin')) / q0, 8), '8배 아님');
  await page.goto(`${BASE}#a-ME-PART-001`);
  await ivzReady(page, 'fit-h7');
  assert((await page.textContent(`${ivz('fit-h7')} [data-role="verdict"]`)).includes('헐거움'), 'g6 헐거움');
  await setRange(page, 'fit-h7', 'shaftMm', 15.012);
  assert((await outVal(page, 'fit-h7', 'fitCode')) === 0 && (await page.textContent(`${ivz('fit-h7')} [data-role="verdict"]`)).includes('중간'), 'k6 중간');
  assert(nearly(await outVal(page, 'fit-h7', 'minClearanceUm'), -12, 1e-6), 'k6 최소 틈새');
  await ivzReady(page, 'revolve-tube');
  await setRange(page, 'revolve-tube', 'innerMm', 12);
  assert((await page.textContent(`${ivz('revolve-tube')} .ivz-status`)).includes('계산할 수 없는 조합'), '무효 조합 안내 없음');
  assert((await page.textContent(`${ivz('revolve-tube')} [data-out="volumePappusMm3"]`)) === '—', '무효 조합에 값 표시');
  assert((await page.$$(`${ivz('revolve-tube')} [data-role="profile"]`)).length === 0, '무효 조합인데 이전 그림이 남음');
  await page.click(`${ivz('revolve-tube')} .ivz-reset`);
  assert(nearly(await outVal(page, 'revolve-tube', 'volumePappusMm3'), 2000 * Math.PI), '원기둥 부피');
  await ivzReady(page, 'screw-lead');
  await setRange(page, 'screw-lead', 'starts', 1);
  assert(nearly(await outVal(page, 'screw-lead', 'travelMm'), 3), '1줄 이동');
});

await check('엔진: 기존 글 적용(MATH-LA-002 회전 행렬) — θ=30°에서 p′ 값과 길이 보존', async () => {
  await page.goto(`${BASE}#a-MATH-LA-002`);
  await ivzReady(page, 'rotation-01');
  await setRange(page, 'rotation-01', 'angleDeg', 30);
  assert(nearly(await outVal(page, 'rotation-01', 'xr'), Math.sqrt(3) / 2 - 1), 'x′');
  assert(nearly(await outVal(page, 'rotation-01', 'norm'), Math.sqrt(5)), '길이 보존');
});

await check('엔진: 2D 조작 응답 시간 p95 < 100ms(입력 → 계산 → SVG·그래프 다시 그리기)', async () => {
  await page.goto(`${BASE}#a-ME-FLUID-001`);
  await ivzReady(page, 'slit-flow');
  const p95 = await page.$eval(`${ivz('slit-flow')} input[data-key="gapUm"]`, (el) => {
    const ts = [];
    for (let i = 0; i < 60; i++) { const t0 = performance.now(); el.value = String(5 + (i % 95)); el.dispatchEvent(new Event('input', { bubbles: true })); ts.push(performance.now() - t0); }
    ts.sort((a, b) => a - b); return ts[Math.floor(ts.length * 0.95)];
  });
  console.log(`      (측정: 슬릿 유동 블록 입력 처리 p95 = ${p95.toFixed(2)} ms, 헤드리스 Chromium)`);
  assert(p95 < 100, `p95 ${p95}`);
});

await check('엔진: 라우트 20회 왕복 후 블록 중복 없음·오류 없음(정리 확인)', async () => {
  for (let i = 0; i < 20; i++) { await page.goto(`${BASE}#a-ME-PART-001`); await page.waitForSelector('main h1'); await page.goto(`${BASE}#/`); await page.waitForSelector('main h1'); }
  await page.goto(`${BASE}#a-ME-PART-001`);
  for (const id of ['fit-h7', 'screw-lead', 'revolve-tube']) await ivzReady(page, id);
  assert((await page.$$('.ivz-live')).length === 3, `ivz-live ${(await page.$$('.ivz-live')).length}`);
  assert((await page.$$(`${ivz('fit-h7')} .ivz-live`)).length === 1, '한 블록에 중복 마운트');
});

await check('엔진: 접근성(axe-core) — viz 블록에 critical/serious 위반 0', async () => {
  const axeSrc = fs.readFileSync(path.join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8');
  const all = [];
  for (const [art, ids] of [['ME-PART-001', ['fit-h7', 'screw-lead', 'revolve-tube']], ['ME-SOLID-001', ['tension-steel', 'spring-static']], ['ME-FLUID-001', ['slit-flow']], ['MATH-LA-002', ['rotation-01']]]) {
    await page.goto(`${BASE}#a-${art}`);
    for (const id of ids) await ivzReady(page, id);
    await page.addScriptTag({ content: axeSrc });
    const v = await page.evaluate(async () => (await window.axe.run({ include: [['.ivz']] }, { resultTypes: ['violations'] })).violations.filter((x) => ['critical', 'serious'].includes(x.impact)).map((x) => `${x.id}(${x.nodes.length})`));
    all.push(...v.map((x) => `${art}:${x}`));
  }
  assert(all.length === 0, all.join(', '));
});

await check('엔진: 다크 테마 전환 시 SVG 색이 테마 토큰을 따름(다시 그리기 불필요)', async () => {
  await page.goto(`${BASE}#a-ME-SOLID-001`);
  await ivzReady(page, 'tension-steel');
  const before = await page.$eval(`${ivz('tension-steel')} .ivz-t`, (e) => getComputedStyle(e).fill);
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const after = await page.$eval(`${ivz('tension-steel')} .ivz-t`, (e) => getComputedStyle(e).fill);
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  assert(before !== after, `색 변화 없음 ${before}`);
});

if (part('a11y')) await openAtFullLevel();
await check('접근성(axe-core): 주요 화면 밝게·어둡게 critical/serious 위반 0', async () => {
  const axeSrc = fs.readFileSync(path.join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8');
  const all = [];
  for (const theme of ['light', 'dark']) {
    for (const h of ['/', '/library', '/a/CS-ALG-001', '/map', '/field/ACC', '/review/questions', '/me', '/me/settings']) {
      await page.goto(`${BASE}#${h}`);
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await page.waitForSelector('main h1');
      if (h.startsWith('/a/')) await page.waitForSelector('.prose');
      await page.addScriptTag({ content: axeSrc });
      const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => ['critical', 'serious'].includes(x.impact)).map((x) => `${x.id}(${x.nodes.length}) ${x.nodes.map((n) => n.target.join(' ') + ' ' + n.any.map((a) => a.message).join('/')).join(' ; ')}`));
      all.push(...v.map((x) => `${theme}${h}:${x}`));
    }
  }
  // 처음 쓰는 사람의 기본값(입문 단계)에서는 목차에 흐린 항목이 생긴다: 그 상태도 검사
  await page.goto(`${BASE}#/a/CS-ALG-001`);
  await page.waitForSelector('.prose');
  await page.click('#lvl-seg label:has-text("입문")');
  await page.waitForSelector('.toc li.off');
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    await page.addScriptTag({ content: axeSrc });
    const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => ['critical', 'serious'].includes(x.impact)).map((x) => `${x.id}(${x.nodes.length}) ${x.nodes[0].any.map((n) => n.message).join('/')}`));
    all.push(...v.map((x) => `${theme} 입문 단계:${x}`));
  }
  await page.click('#lvl-seg label:has-text("심화")');
  await page.evaluate(() => { delete document.documentElement.dataset.theme; });
  assert(all.length === 0, all.join(', '));
});

part('core');
// 같은 page를 쓰는 다른 묶음(engine·a11y)에서도 콘솔 오류·외부 요청이 있으면 실패로 센다
if (PART !== 'core' && (errors.length || ctx.external.length)) { failed++; console.log(`  ✗ 콘솔 오류·외부 요청(${PART}): ${[...errors, ...ctx.external].join(' | ')}`); }
await check('콘솔 오류 없음·외부 요청 없음', async () => { assert(errors.length === 0, errors.join(' | ')); assert(ctx.external.length === 0, ctx.external.join(', ')); });
await ctx.close();

// 모바일·다크모드·저장소 차단
part('engine');
const mobile = await newPage(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: 'dark', isMobile: true, hasTouch: true });
for (const hash of ['/', '/library', '/a/AI-RAG-001', '/a/STAT-INF-001', '/map', '/map/concepts', '/field/ACC', '/me', '/me/gap', '/me/settings', '/me/account', '/review/questions', '/library/foundations', '/library/domain', '/a/DE-DB-001', '/a/ME-PART-001', '/a/ME-SOLID-001', '/a/ME-FLUID-001']) {
  await check(`모바일 390px 가로 넘침 없음 #${hash}`, async () => {
    await mobile.page.goto(`${BASE}#${hash}`);
    await mobile.page.waitForSelector('main h1');
    await mobile.page.waitForTimeout(200);
    const { sw, iw } = await mobile.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    assert(sw <= iw + 1, `scrollWidth ${sw} > ${iw}`);
    if (hash === '/' || hash === '/a/AI-RAG-001') await shot(mobile.page, `09-mobile-${hash.replace(/\W/g, '_')}`);
  });
}
await check('모바일 320px: 엔진 블록 가로 넘침 없음·컨트롤 표시', async () => {
  await mobile.page.setViewportSize({ width: 320, height: 700 });
  await mobile.page.goto(`${BASE}#a-ME-PART-001`);
  await mobile.page.evaluate(() => window.__ekb.store.update((st) => { st.settings.reading_level = 3; }));
  await mobile.page.goto(`${BASE}#/`); await mobile.page.goto(`${BASE}#a-ME-PART-001`);
  await ivzReady(mobile.page, 'fit-h7');
  const { sw, iw } = await mobile.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  assert(sw <= iw + 1, `scrollWidth ${sw} > ${iw}`);
  const box = await mobile.page.locator(`${ivz('fit-h7')} input[data-key="shaftMm"]`).boundingBox();
  assert(box && box.width > 150 && box.x >= 0 && box.x + box.width <= 320, `슬라이더 ${JSON.stringify(box)}`);
  await shot(mobile.page, '10-mobile-ivz-320');
  await mobile.page.setViewportSize({ width: 390, height: 844 });
});
await check('다크 모드 토큰 적용', async () => {
  const bg = await mobile.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert(bg === 'rgb(11, 15, 23)', bg);
});
await check('모바일 콘솔 오류 없음', async () => { assert(mobile.errors.length === 0, mobile.errors.join(' | ')); });
await mobile.ctx.close();

part('server');
await check('브라우저 저장소 차단 시에도 동작(기록은 이번 방문 동안 메모리에 유지)', async () => {
  const b = await newPage(browser);
  await b.page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  await b.page.goto(`${BASE}#/`);
  await b.page.waitForSelector('main h1');
  assert(await b.page.evaluate(() => window.__ekb.store.mode) === 'memory', '메모리 저장으로 전환되지 않음');
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
});

await check('three.js 파일을 못 받으면 대체 문구(본문은 정상)', async () => {
  const b = await newPage(browser);
  await b.ctx.route(/\/assets\/three\.module-[\w-]+\.js$/, (r) => r.abort());
  await b.page.goto(`${BASE}#a-MATH-LA-001`);
  await b.page.check('input[name="lvl"][value="3"]'); // 3D 시각화가 있는 절이 접혀 있지 않게
  await b.page.locator('.viz[data-viz="vector3d"]').scrollIntoViewIfNeeded();
  await b.page.waitForSelector('.viz[data-viz="vector3d"] .viz-fallback', { timeout: 15000 });
  assert(await b.page.isVisible('#prose h2'), '본문이 안 보임');
  await b.ctx.close();
});

await check('서버 없는 주소(GitHub Pages 등): AI 피드백 불가 안내, 로그인 링크 없음, 설정 화면 모바일 320px 넘침 없음', async () => {
  const b = await newPage(browser, { viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true });
  await b.page.goto(`${BASE}#a-CS-ALG-002`);
  await b.page.waitForSelector('#explain-setup', { state: 'visible' });
  assert((await b.page.textContent('#explain-setup')).includes('쓸 수 없습니다'), await b.page.textContent('#explain-setup'));
  assert(await b.page.isHidden('#account-link'), '로그인 링크가 보임');
  await b.page.goto(`${BASE}#/me/account`);
  await b.page.waitForFunction(() => document.getElementById('account-info')?.textContent.includes('로그인 없이 쓰는 상태'));
  const { sw, iw } = await b.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  assert(sw <= iw + 1, `scrollWidth ${sw} > ${iw}`);
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
});

// ---- 학습 노트 서버(Cloudflare Worker, ADR-007·008): 같은 주소의 /api/* ----
// 로컬 정적 서버에는 /api가 없으므로(404 → 서버 없음) Playwright route로 Worker 응답을 흉내 낸다.
const API = `${BASE}api/`;
const workerSSE = (...t) => t.map((x) => `data: ${JSON.stringify({ t: x })}\n\n`).join('') + 'data: {"done":true}\n\n';
const json = (r, status, obj) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
/** 서버 흉내: me·state(메모리 저장)·feedback. 호출 기록을 돌려준다. */
async function mockServer(ctx, { me = { email: 'me@example.com', storage: true, feedback: true, model: 'Gemma 4', dailyLimit: 30, usedToday: 4 }, meStatus = 200, stored = null, putStatus = 200, feedback = null } = {}) {
  const log = { puts: [], feedback: [], db: stored, questions: [] };
  await ctx.route(`${API}**`, async (r) => {
    const u = new URL(r.request().url()); const m = r.request().method();
    // Access가 /api/*를 지키면 로그인 전 요청은 팀 로그인 페이지로 302
    if (meStatus === 302) return r.fulfill({ status: 302, headers: { location: 'https://team.cloudflareaccess.com/cdn-cgi/access/login/curio.example.workers.dev?redirect_url=%2Fapi%2Fme' } });
    if (u.pathname === '/api/me') return meStatus === 200 ? json(r, 200, me) : json(r, meStatus, { error: '로그인이 필요합니다.', reason: 'login' });
    if (u.pathname === '/api/state' && m === 'GET') return json(r, 200, log.db ? { data: log.db, savedAt: log.db.savedAt } : { data: null, savedAt: null });
    if (u.pathname === '/api/state' && m === 'PUT') { const d = JSON.parse(r.request().postData()); log.puts.push(d); if (putStatus !== 200) return json(r, putStatus, { error: '실패' }); log.db = d; return json(r, 200, { ok: true, savedAt: d.savedAt }); }
    if (u.pathname === '/api/questions' && m === 'POST') { const t = JSON.parse(r.request().postData()).text; if (log.questions.length >= 5) return json(r, 429, { error: '질문은 하루 5개까지 남길 수 있습니다. 내일 다시 남겨 주세요.', reason: 'daily_limit' }); const q = { id: `q_e2e${String(log.questions.length).padStart(16, '0')}`, text: t, created_at: new Date().toISOString() }; log.questions.unshift(q); return json(r, 201, q); }
    if (u.pathname === '/api/questions' && m === 'GET') return json(r, 200, { questions: log.questions });
    if (u.pathname === '/api/feedback') { log.feedback.push(JSON.parse(r.request().postData())); return feedback ? feedback(r) : r.fulfill({ status: 200, contentType: 'text/event-stream', body: workerSSE('1) 잘 설명한 점: ', '정의가 정확하다.') }); }
    return json(r, 404, { error: 'not found' });
  });
  return log;
}

await check('서버: 키 없이 피드백(같은 주소 /api/feedback, 버튼·스트리밍·전송 필드), 설정 화면 표시', async () => {
  const b = await newPage(browser);
  const log = await mockServer(b.ctx);
  await b.page.goto(`${BASE}#a-ME-SOLID-001`);
  await b.page.waitForSelector('#explain-fb', { state: 'visible' });
  assert((await b.page.textContent('#explain-fb')) === 'AI 피드백 받기 (Gemma 4)', await b.page.textContent('#explain-fb'));
  assert(await b.page.isHidden('#explain-setup'), '설정 안내가 보임');
  await b.page.fill('#explain', '짧다');
  await b.page.click('#explain-fb');
  assert((await b.page.textContent('#explain-state')).includes('20자'), '짧은 설명 안내');
  await b.page.fill('#explain', '응력은 힘을 단면적으로 나눈 값이고 변형률은 늘어난 길이의 비율이며 탄성 구간에서 비례한다.');
  await b.page.click('#explain-fb');
  await b.page.waitForFunction(() => document.getElementById('explain-state').textContent.startsWith('마지막 피드백'));
  assert((await b.page.textContent('#explain-out')) === '1) 잘 설명한 점: 정의가 정확하다.', '스트리밍');
  const fb = await b.page.evaluate(() => window.__ekb.store.state.progress['ME-SOLID-001'].feedback);
  assert(fb?.text.includes('정의가 정확하다'), '피드백 저장');
  assert((await b.page.textContent('#account-link')) === 'me@example.com', '계정 링크');
  const body = log.feedback[0];
  assert(JSON.stringify(Object.keys(body)) === '["title","objectives","summaryText","text"]', `필드 ${Object.keys(body)}`);
  assert(body.summaryText.includes('$\\sigma = F/A$') && body.objectives.length >= 2, '전송 내용');
  await b.page.goto(`${BASE}#/me/account`);
  await b.page.waitForFunction(() => document.getElementById('account-info')?.textContent.includes('오늘 4/30회'));
  assert((await b.page.textContent('#account-info')).includes('me@example.com') && await b.page.isVisible('#account-info a[href$="/cdn-cgi/access/logout"]'), '계정·로그아웃 표시');
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
});

await check('서버: 호출 제한(429)·스트림 중 오류는 서버 문구 그대로', async () => {
  const b = await newPage(browser);
  let mode = 'limit';
  await mockServer(b.ctx, { feedback: (r) => (mode === 'limit'
    ? json(r, 429, { error: '요청이 너무 잦습니다. 1분 뒤 다시 시도하세요.' })
    : r.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: {"error":"빈 응답을 받았습니다. 다시 시도하세요."}\n\n' })) });
  await b.page.goto(`${BASE}#a-CS-ALG-002`);
  await b.page.waitForSelector('#explain-fb', { state: 'visible' });
  await b.page.fill('#explain', 'Big-O는 입력이 커질 때 비용 증가율을 상수배를 빼고 비교하는 상한 표기다.');
  await b.page.click('#explain-fb');
  await b.page.waitForFunction(() => document.getElementById('explain-state').textContent.includes('너무 잦습니다'));
  mode = 'stream';
  await b.page.click('#explain-fb');
  await b.page.waitForFunction(() => document.getElementById('explain-state').textContent.includes('빈 응답'));
  assert(await b.page.isHidden('#explain-out'), '빈 피드백 칸이 보임');
  await b.ctx.close();
});

await check('로그인 전(Access가 /api를 로그인 페이지로 302): 학습 내용은 보이고 로그인 / 가입 링크(돌아올 화면 포함)', async () => {
  const b = await newPage(browser);
  const log = await mockServer(b.ctx, { meStatus: 302 });
  await b.page.goto(`${BASE}#a-CS-ALG-002`);
  await b.page.waitForSelector('#explain-setup', { state: 'visible' });
  assert(await b.page.isVisible('#prose'), '본문이 안 보임');
  const href = await b.page.getAttribute('#explain-setup a.login-link', 'href');
  assert(href === `${BASE}api/login?next=${encodeURIComponent('/#/a/CS-ALG-002')}`, href);
  assert((await b.page.textContent('#account-link')) === '로그인 / 가입', '사이드바 로그인 링크');
  assert(await b.page.locator('#store-badge').count() === 0, '저장 위치 배지가 남아 있음');
  await b.page.goto(`${BASE}#/me/account`);
  await b.page.waitForFunction(() => document.getElementById('account-info')?.textContent.includes('로그인한 회원만'));
  assert((await b.page.getAttribute('#account-link', 'href')).endsWith(encodeURIComponent('/#/me/account')), '상단 로그인 링크가 현재 화면으로 갱신되지 않음');
  assert(log.puts.length === 0 && log.feedback.length === 0, '서버 호출됨');
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
});

await check('서버 동기화: 서버 기록이 더 새로우면 가져오고, 편집은 /api/state로 저장', async () => {
  const b = await newPage(browser);
  const remote = { v: 1, savedAt: '2099-01-01T00:00:00.000Z', progress: { 'CS-ALG-002': { status: 'understood', notes: '다른 기기 메모', explanation: '' } }, evidence: [], readLog: [], cards: {}, settings: {} };
  const log = await mockServer(b.ctx, { stored: remote });
  await b.page.goto(`${BASE}#a-CS-ALG-002`);
  await b.page.waitForFunction(() => window.__ekb.store.mode === 'server');
  assert(await b.page.locator('#store-badge').count() === 0, '저장 위치 배지가 남아 있음');
  await b.page.waitForFunction(() => document.getElementById('notes')?.value === '다른 기기 메모', null, { timeout: 5000 });
  await b.page.fill('#notes', '이 기기에서 고친 메모');
  await b.page.waitForFunction(() => document.getElementById('notes-state').textContent === '저장됨');
  await b.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  const t0 = Date.now();
  while (!log.puts.some((p) => p.progress?.['CS-ALG-002']?.notes === '이 기기에서 고친 메모') && Date.now() - t0 < 6000) await new Promise((r) => setTimeout(r, 100));
  assert(log.puts.some((p) => p.progress?.['CS-ALG-002']?.notes === '이 기기에서 고친 메모'), `PUT ${log.puts.length}회, 편집 미반영`);
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
});

await check('서버 동기화 실패(PUT 401)해도 이 브라우저에는 저장', async () => {
  const b = await newPage(browser);
  await mockServer(b.ctx, { putStatus: 401 });
  await b.page.goto(`${BASE}#a-CS-ALG-002`);
  await b.page.waitForFunction(() => window.__ekb.store.mode === 'server');
  await b.page.fill('#notes', '실패해도 남아야 하는 메모');
  await b.page.waitForFunction(() => document.getElementById('notes-state').textContent === '저장됨');
  await b.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await b.page.waitForFunction(() => Boolean(window.__ekb.store.syncError), null, { timeout: 6000 });
  const local = await b.page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k)).join('\n'));
  assert(local.includes('실패해도 남아야 하는 메모'), 'localStorage에 없음');
  await b.ctx.close();
});

await check('로그인 안 됨(/api/me 401)이면 서버 기능 없이 이 브라우저 저장·설정 안내', async () => {
  const b = await newPage(browser);
  const log = await mockServer(b.ctx, { meStatus: 401 });
  await b.page.goto(`${BASE}#a-CS-ALG-002`);
  await b.page.waitForSelector('#explain-setup', { state: 'visible' });
  assert(await b.page.locator('#store-badge').count() === 0, '저장 위치 배지가 남아 있음');
  assert(log.puts.length === 0 && log.feedback.length === 0, '서버 호출됨');
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
});

await check('카드뉴스: 홈은 표지 한 장(둘 이상이면 자동 넘김), 누르면 매거진형 상세, 지난 소식 목록, 7일 지나면 빈 상태', async () => {
  const b = await newPage(browser);
  // 소식 노출은 날짜에 달려 있으므로 시계를 고정한다(콘텐츠 2026-12-11-gpt-6-3-astra, 작성일 2026-12-12)
  await b.page.clock.setFixedTime(new Date('2026-12-13T03:00:00Z'));
  await b.page.goto(BASE);
  await b.page.waitForSelector('.nw .nw-card');
  // 첫 구획(.home-top)에 오늘의 읽기 배너와 카드뉴스가 나란히 놓인다
  const firstSection = await b.page.evaluate(() => { const f = document.querySelector('main .home > *'); return [f?.className, !!f?.querySelector('.hero-book'), !!f?.querySelector(':scope > .nw')]; });
  assert(firstSection[0] === 'home-top' && firstSection[1] && firstSection[2], `카드뉴스가 첫 구획에 없음: ${firstSection}`);
  // 홈에는 표지 한 장만(본문 카드는 상세에서), 표지를 누르면 매거진형 상세
  assert(await b.page.locator('.home-top .nw-card').count() === 1, `홈 카드뉴스 장수 ${await b.page.locator('.home-top .nw-card').count()}`);
  assert(await b.page.locator('.home-top .nw-carousel').count() === 0, '소식이 하나인데 넘김 버튼이 있음');
  // 오늘의 읽기 배너는 3초마다 넘어간다(오늘 고른 책이 둘 이상일 때)
  await b.page.waitForFunction(() => document.querySelector('.hero-count')?.textContent.trim() === '02 / 02', null, { timeout: 5000 });
  assert(await b.page.locator('.hero-book[aria-hidden="true"][inert]').count() === 1, '보이지 않는 배너가 초점·읽기에서 빠지지 않음');
  assert(await b.page.locator('.hero-link').count() === 0, '서재에서 위치 보기 링크가 남아 있음');
  await b.page.click('.home-top .nw-cover');
  await b.page.waitForFunction(() => location.hash === '#/news/2026-12-11-gpt-6-3-astra');
  await b.page.waitForSelector('.mag h1');
  assert((await b.page.textContent('.mag h1')).includes('GPT'), '상세 제목');
  assert(await b.page.locator('.mag-sec').count() === 3, `본문 절 ${await b.page.locator('.mag-sec').count()}`);
  assert(await b.page.locator('.mag-stats b').count() === 2, '숫자 강조 없음');
  assert(await b.page.locator('.mag-caution').count() === 1, '주의할 점 강조 없음');
  const rel = await b.page.$$eval('.mag-links a', (e) => e.map((x) => x.getAttribute('href')));
  assert(rel.length === 3 && rel.every((h) => h.startsWith('#/a/')), `이어 읽기 ${rel}`);
  assert(await b.page.locator('.mag-src a[href^="https://"]').count() >= 3, '출처 링크 부족');
  assert(await b.page.locator('.mag-src .mag-off').count() >= 1, '공식 출처 표시 없음');
  assert(!/[A-Z]{2,}-[A-Z]+-\d{3}/.test(await b.page.textContent('.mag')), '상세에 책 ID가 보임');
  await b.page.click('.mag-crumb a');
  await b.page.waitForFunction(() => location.hash === '#/news');
  await b.page.waitForSelector('#news-list .row-card a[href="#/news/2026-12-11-gpt-6-3-astra"]');
  assert(await b.page.locator('.news-page .nw-card').count() === 0, '지난 소식이 카드로 보임(목록형이어야 함)');
  await b.page.click('#news-list .row-card h3 a');
  await b.page.waitForSelector('.mag h1'); await b.page.goBack(); await b.page.waitForSelector('#news-list');
  await b.page.goto(`${BASE}#/news/없는-소식`);
  await b.page.waitForSelector('text=소식을 찾을 수 없습니다');
  // 이번 주 소식이 둘 이상이면 표지가 3초마다 넘어가고, 정지 버튼으로 멈추며, 화살표는 카드 안에 있다
  await b.page.goto(BASE); await b.page.waitForSelector('.home-top .nw-cover');
  await b.page.evaluate(() => { const K = window.__ekb.KB; K.NEWS.push({ ...K.NEWS.find((x) => x.id === '2026-12-11-gpt-6-3-astra'), id: 'e2e-second', title: '두 번째 소식' }); location.hash = '/library'; });
  await b.page.waitForSelector('#lib-results'); await b.page.evaluate(() => { location.hash = '/'; });
  await b.page.waitForSelector('.nw-carousel'); await b.page.mouse.move(0, 0);
  const cnt = () => b.page.evaluate(() => document.querySelector('.nw-count').textContent.trim());
  assert((await cnt()) === '1 / 2', await cnt());
  await b.page.waitForFunction(() => document.querySelector('.nw-count').textContent.trim() === '2 / 2', null, { timeout: 5000 });
  assert((await b.page.getAttribute('.home-top .nw-cover', 'href')) === '#/news/e2e-second', '넘어간 표지 링크');
  await b.page.click('.nw-play');
  assert((await b.page.getAttribute('.nw-play', 'aria-pressed')) === 'false', '정지 상태 표시');
  await b.page.mouse.move(0, 0); await b.page.locator('.nw-play').blur();
  const held = await cnt(); await b.page.waitForTimeout(3400);
  assert((await cnt()) === held, `정지했는데 넘어감: ${held} → ${await cnt()}`);
  await b.page.click('.nw-next'); assert((await cnt()) !== held, '다음 버튼');
  await b.page.click('.nw-prev'); assert((await cnt()) === held, '이전 버튼');
  const inside = await b.page.evaluate(() => { const c = document.querySelector('.home-top .nw-cover').getBoundingClientRect(); return [...document.querySelectorAll('.nw-arrows button, .nw-play')].every((x) => { const r = x.getBoundingClientRect(); return r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom; }); });
  assert(inside, '카드뉴스 화살표가 카드 밖에 있음');
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
  const c = await newPage(browser);
  await c.page.clock.setFixedTime(new Date('2027-01-20T03:00:00Z'));
  await c.page.goto(BASE);
  await c.page.waitForSelector('.nw-empty');
  assert(await c.page.locator('.nw-empty a[href="#/news"]').count() === 1, '지난 소식 링크 없음');
  await c.ctx.close();
});

await check('질문 게시판: 홈 질문 영역, #/ask 답변 목록, #/ask/ID 짧은 답·상세·설명집 바로가기, 상단 메뉴', async () => {
  const b = await newPage(browser);
  await b.page.goto(BASE);
  await b.page.waitForSelector('.ask-home .ask-form input');
  assert(await b.page.locator('.ask-home .ask-row').count() === 3, '최근 답변 3줄');
  assert(await b.page.locator('.ov-waffle').count() === 0, '홈에 서재 점 격자가 남음');
  assert(await b.page.locator('.nav a[href="#/ask"]').count() === 1, '상단 메뉴에 질문 없음');
  assert(await b.page.locator('text=시안').count() === 0, '시안 표시가 남음');
  await b.page.click('.ask-home a[href="#/ask"]');
  await b.page.waitForSelector('.ask-page .ask-row');
  const n = await b.page.evaluate(() => window.__ekb.KB.ANSWERS.length);
  assert(await b.page.locator('.ask-page .ask-row').count() === n, '답변 완료 목록');
  await b.page.click('.ask-row[data-ask="2026-12-10-positive-test"] h3 a');
  await b.page.waitForSelector('.ask-detail .ask-short');
  assert(await b.page.locator('.ask-detail .mag-sec').count() === 3, '상세 절 3개');
  assert((await b.page.getAttribute('.ask-go-card', 'href')) === '#/a/STAT-BAYES-001', '설명집 바로가기');
  assert((await b.page.textContent('.ask-detail .mag-kicker')).includes('Curio가 고른 질문'), '질문 출처 표시');
  await b.page.goto(`${BASE}#/ask/nope`);
  await b.page.waitForFunction(() => document.querySelector('main h1')?.textContent === '질문을 찾을 수 없습니다');
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
});

await check('질문 남기기(ADR-011): 서버 없음·로그인 필요 안내, 로그인하면 접수 → 내 질문(대기·완료·답하지 않음)', async () => {
  // 서버가 없는 주소(정적 파일): 접수하지 않고 안내
  let b = await newPage(browser);
  await b.page.goto(BASE);
  await b.page.fill('#ask-q-home', '짧아');
  await b.page.click('.ask-home .ask-form button');
  await b.page.waitForFunction(() => document.querySelector('.ask-home .ask-note')?.textContent.includes('8자 이상'));
  await b.page.fill('#ask-q-home', '비 오는 날엔 왜 라면이 더 당길까?');
  await b.page.click('.ask-home .ask-form button');
  await b.page.waitForFunction(() => document.querySelector('.ask-home .ask-note')?.textContent.includes('이 주소에서는 질문을 받을 수 없습니다'));
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
  // 로그인 전(401): 로그인 링크
  b = await newPage(browser);
  let log = await mockServer(b.ctx, { meStatus: 401 });
  await b.page.goto(`${BASE}#/ask`);
  await b.page.fill('#ask-q', '비행기가 내려갈 때 귀가 먹먹한 이유는?');
  await b.page.click('.ask-page .ask-form button');
  await b.page.waitForSelector('.ask-page .ask-note a[href*="api/login"]');
  assert(log.questions.length === 0, '로그인 전에 접수됨');
  await b.ctx.close();
  // 로그인: 접수 → 입력창 비움 → 내 질문에 '답변 대기'
  b = await newPage(browser);
  log = await mockServer(b.ctx);
  await b.page.goto(`${BASE}#/ask`);
  await b.page.waitForSelector('.ask-page .ask-row');
  assert(await b.page.locator('.ask-mine').count() === 0, '질문이 없는데 내 질문 칸이 보임');
  await b.page.fill('#ask-q', '  비행기가 내려갈 때\n 귀가 먹먹한 이유는?  ');
  await b.page.click('.ask-page .ask-form button');
  await b.page.waitForFunction(() => document.querySelector('.ask-page .ask-note')?.textContent.startsWith('질문을 받았습니다'));
  assert(log.questions[0].text === '비행기가 내려갈 때 귀가 먹먹한 이유는?', `보낸 질문 ${log.questions[0]?.text}`);
  assert((await b.page.inputValue('#ask-q')) === '', '입력창이 비워지지 않음');
  await b.page.waitForSelector('.ask-mine [data-mine]');
  assert((await b.page.textContent('.ask-mine [data-mine] .row-meta')) === '답변 대기', '대기 상태');
  // 예약 작업이 하나는 답하고 하나는 거절했다고 치면(빌드된 answeredRefs)
  log.questions.push({ id: 'q_e2e_answered_0000000', text: '양성이면 정말 병일까?', created_at: '2026-12-09T00:00:00Z' }, { id: 'q_e2e_declined_0000000', text: '주식 뭐 살까?', created_at: '2026-12-09T00:00:00Z' });
  await b.page.evaluate(() => { const K = window.__ekb.KB; K.ANSWERED_REFS = { q_e2e_answered_0000000: '2026-12-10-positive-test', q_e2e_declined_0000000: 'declined' }; location.hash = '/library'; });
  await b.page.waitForSelector('#lib-results'); await b.page.evaluate(() => { location.hash = '/ask'; });
  await b.page.waitForSelector('.ask-mine [data-mine="q_e2e_declined_0000000"]');
  assert((await b.page.textContent('.ask-mine [data-mine="q_e2e_answered_0000000"] .row-meta')) === '답변 완료', '완료 상태');
  assert((await b.page.getAttribute('.ask-mine [data-mine="q_e2e_answered_0000000"] h3 a', 'href')) === '#/ask/2026-12-10-positive-test', '내 질문 → 답');
  assert((await b.page.textContent('.ask-mine [data-mine="q_e2e_declined_0000000"] .row-meta')) === '답하지 않음', '거절 상태');
  // 하루 한도: 서버 문구 그대로
  for (let i = 0; i < 4; i += 1) log.questions.push({ id: `q_fill${i}`, text: 'x', created_at: '' });
  await b.page.fill('#ask-q', '여섯 번째 질문은 막혀야 한다');
  await b.page.click('.ask-page .ask-form button');
  await b.page.waitForFunction(() => document.querySelector('.ask-page .ask-note')?.textContent.includes('하루 5개까지'));
  assert(b.errors.length === 0, b.errors.join(' | '));
  await b.ctx.close();
});

await browser.close();
server.close();
console.log(`@@${JSON.stringify({ ran: results.length, total, failed })}`);
console.log(failed ? `${PART} 실패 ${failed}건` : `${PART} 통과 (${results.length}건)`);
process.exit(failed ? 1 : 0);
