// 콘텐츠 파이프라인 공용 모듈: 파싱, 수식 렌더링, 검증
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import { marked } from 'marked';
import { docTitles, makeIdHider } from './hide-ids.mjs';
import vm from 'node:vm';
import { parsePlay, buildPlaySource, renderPlayOut, playResultMatches } from '../src/play.js';
import { validateVizBlock } from '../src/visualization/schema.js';
import { MODELS, formatValue } from '../src/visualization/models.js';
import { TYPE_BY_ID } from '../src/visualization/catalog.js';
import { DOC_ID_PATTERN, isDocId } from '../src/core.js';
import { tocUnclassified } from '../src/reader.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONTENT = path.join(ROOT, 'content');

export const TRACKS = ['foundations', 'engineering', 'trends', 'domain'];
export const DIFFICULTIES = ['입문', '중급', '심화'];
export const DEPTHS = ['L1', 'L2', 'L3', 'L4'];
export const STATUSES = ['draft', 'review', 'published'];
export const RELATION_TYPES = ['prerequisite', 'related', 'application'];
export const VIZ_NAMES = ['bigo', 'vector3d', 'ci', 'btree3d', 'embed3d'];
/** 새 글의 분량 상한(공백을 뺀 본문 글자 수) */
export const LENGTH_CAP = { since: '2027-01-01', max: 9000 };
export const READING_RANGE = { foundations: [15, 30], engineering: [5, 15], trends: [5, 15], domain: [8, 20] };
// 도메인 노트(track: domain, content/domain/): 역사·심리·경제·산업 등 공학 밖 지식. GPT 예약 작업 담당(guides/DOMAIN_AUTOMATION.md)
export const DOMAIN_DIR = 'domain';
export const REVIEW_STATUSES = ['open', 'accepted', 'rejected', 'needs-human'];
// 도메인 노트 품질 하한(2026-12-11 사용자 결정: 공학 설명집과 비슷한 품질). 공학·기초 설명집 92편 실측(본문 최소 7.7천·중앙값 9.7천자, 쉬운 설명 중앙값 374자, 등장 배경 중앙값 441자, 공백 압축 기준)에 맞췄다.
// quality_pending: true 인 기존 노트(이 날짜 이전 작성)는 경고만 내고, 보강 후 플래그를 지운다.
export const DOMAIN_QUALITY = { bodyChars: 7000, easyChars: 350, backgroundChars: 400, sources: 3, scholarly: 1, questions: 3, readingMin: 12, pendingBefore: '2026-12-12' };
export const SCHOLARLY_SOURCE_TYPES = ['textbook', 'paper'];
// 분야 그래프(2026-12-12 사용자 결정): 크로스도메인(IND, 옛 이름 '산업 도메인')이 중심축이고, 학습 분야 노트는 자기 분야에 있으면서 간선으로 이어진다.
//  stage: 학습 분야의 0→100 사다리. 1 입문(누구나) · 2 자격 수준(재경관리사·전산세무 2급 등) · 3 전문가 수준(공인회계사·세무사 등)
export const INDUSTRY_DISC = 'IND';
export const STAGE_KO = { 1: '입문', 2: '자격 수준', 3: '전문가 수준' };
export const STAGE_DIFFICULTY = { 1: '입문', 2: '중급', 3: '심화' };
// '실무에서는' 절과 산업 적용 간선이 필수인 학습 분야(인문·교양은 적용 현장이 없을 수 있어 제외)
export const PRACTICE_DISCS = ['ACC', 'ECON', 'MGT', 'MED'];
// 진단·치료·법률·투자 판단을 하지 않는다는 안내가 필요한 분야
export const SENSITIVE_DISCS = ['MED'];
/** 본문에서 제목(정규식)으로 시작하는 절·소절의 글자 수(다음 같은 수준 제목 전까지) */
export function sectionChars(body, headingRe, level = 2) {
  const lines = body.split('\n');
  const start = lines.findIndex((l) => new RegExp(`^${'#'.repeat(level)} `).test(l) && headingRe.test(l));
  if (start < 0) return 0;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) if (new RegExp(`^#{1,${level}} `).test(lines[i])) { end = i; break; }
  return lines.slice(start + 1, end).join('\n').replace(/\s+/g, ' ').trim().length;
}
/** 도메인 노트 품질 하한 검사. 반환: 미달 항목 문자열 배열 */
export function domainQualityIssues(meta, body, renderedQuestions = []) {
  const q = DOMAIN_QUALITY;
  const out = [];
  const len = body.replace(/\s+/g, ' ').length;
  if (len < q.bodyChars) out.push(`본문 ${len}자 < ${q.bodyChars}자`);
  const easy = sectionChars(body, /쉬운 설명/, 3);
  if (easy < q.easyChars) out.push(`쉬운 설명 ${easy}자 < ${q.easyChars}자`);
  const bg = sectionChars(body, /배경과 맥락/, 2);
  if (bg < q.backgroundChars) out.push(`배경과 맥락 ${bg}자 < ${q.backgroundChars}자`);
  if (!/^### 내 프로젝트에서는/m.test(body)) out.push('한눈에 보기에 "### 내 프로젝트에서는" 소절 없음');
  const srcs = meta.sources || [];
  if (srcs.length < q.sources) out.push(`출처 ${srcs.length}개 < ${q.sources}개`);
  if (srcs.filter((x) => SCHOLARLY_SOURCE_TYPES.includes(x.source_type)).length < q.scholarly) out.push('교재·논문(source_type textbook|paper) 출처 없음');
  const nq = renderedQuestions.filter((x) => x.type !== 'easy').length;
  if (nq < q.questions) out.push(`이해 확인 문항 ${nq}개 < ${q.questions}개`);
  if ((meta.reading_minutes || 0) < q.readingMin) out.push(`읽기 시간 ${meta.reading_minutes}분 < ${q.readingMin}분`);
  return out;
}
export const REVIEW_AUTHORS = ['gpt', 'claude', 'user'];
// 명세 4장의 구조 중 반드시 있어야 하는 핵심 절(나머지는 해당 시 작성)
export const REQUIRED_SECTIONS = ['한눈에 보기', '핵심 요약', '개념과 등장 배경', '가정·한계', '이해 확인', '선행·후속'];
// 기술 동향 브리프(track: trends)의 필수 절: 기준일이 있는 최신 정보 + 기초 설명집 연결
export const REQUIRED_SECTIONS_TRENDS = ['한눈에 보기', '핵심 요약', '무엇이 바뀌었나', '기초 설명집과의 연결', '한계·확인 필요', '이해 확인', '선행·후속'];
// 도메인 노트의 필수 절: 사실과 해석을 구분하고, 다른 지식(공학 설명집 포함)으로 이어 준다
export const REQUIRED_SECTIONS_DOMAIN = ['한눈에 보기', '핵심 요약', '배경과 맥락', '확실한 것과 논쟁 중인 것', '다른 지식과의 연결', '이해 확인'];
// 절 제목 → 학습 단계. 1 입문(한눈에 보기·선행/후속), 2 기본, 3 심화(그 외)
export function sectionLevel(title) {
  if (/한눈에 보기|선행·후속/.test(title)) return 1;
  if (/무엇이 바뀌었나|기초 설명집과의 연결|직접 해보기|한계·확인 필요|배경과 맥락|확실한 것과 논쟁|다른 지식과의 연결|실무에서는/.test(title)) return 2;
  if (/핵심 요약|등장 배경|직관|단계별|계산|동작 예제|시각화|실무 사례|프로젝트와의 연결|가정·한계|흔한 오해|관계/.test(title)) return 2;
  return 3;
}

/** ---json ... --- 프론트매터를 분리한다. */
export function parseArticleSource(src, file = '') {
  src = src.replace(/\r\n/g, '\n'); // Windows(CRLF) 체크아웃 대응
  const m = src.match(/^---json\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: ---json 프론트매터가 없습니다`);
  let meta;
  try { meta = JSON.parse(m[1]); } catch (e) { throw new Error(`${file}: 프론트매터 JSON 오류 — ${e.message}`); }
  return { meta, body: m[2] };
}

/**
 * 수식($…$, $$…$$)을 자리표시자로 바꾼다. 코드 블록(```) 과 인라인 코드(`…`) 안은 건드리지 않는다.
 * 반환: { text, maths: [{tex, display}] }
 */
export function protectMath(md) {
  const maths = [];
  const parts = md.split(/(```[\s\S]*?```)/g);
  const out = parts.map((part) => {
    if (part.startsWith('```')) return part;
    // 인라인 코드를 잠시 치환
    const codes = [];
    let p = part.replace(/`[^`\n]+`/g, (c) => { codes.push(c); return `KXCODE${codes.length - 1}X`; });
    p = p.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => { maths.push({ tex: tex.trim(), display: true }); return `\n\nKXMATH${maths.length - 1}X\n\n`; });
    p = p.replace(/(^|[^\\$])\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/g, (_, pre, tex) => { maths.push({ tex, display: false }); return `${pre}KXMATH${maths.length - 1}X`; });
    // 한국어 조사가 바로 붙는 **강조**는 CommonMark 규칙상 인식되지 않으므로 미리 <strong>으로 변환
    p = p.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    p = p.replace(/KXCODE(\d+)X/g, (_, i) => codes[+i]);
    return p;
  });
  return { text: out.join(''), maths };
}

export function renderMath({ tex, display }) {
  return katex.renderToString(tex, { displayMode: display, throwOnError: true, strict: 'warn', output: 'htmlAndMathml' });
}

/** 실행 체험 블록을 Node에서 실행(빌드 시 기본 결과 계산, 검증 시 @expect 확인) */
export function runPlayNode(play, values = {}) {
  try {
    const r = vm.runInNewContext(buildPlaySource(play.code, play.params, values), {}, { timeout: 1000 });
    return { out: r.out, result: r.result };
  } catch (e) {
    return { error: `오류: ${e.message}` };
  }
}
const attrEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const slugCounter = { n: 0 };
const escT = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** ```viz 블록 → 정적 대체 HTML(+ 화면에서 인터랙티브로 바뀌는 data-ivz). 검증 결과는 blocks에 쌓는다. */
function renderVizBlock(code, blocks) {
  const v = validateVizBlock(code);
  blocks.push({ id: v.cfg?.id, type: v.cfg?.type, errors: v.errors, warnings: v.warnings });
  if (v.errors.length) return `<pre class="code"><code>${escT(code)}</code></pre>\n`;
  const cfg = v.cfg;
  const type = TYPE_BY_ID[cfg.type];
  if (type.status === 'legacy') {
    // 레거시 유형: 기존 data-viz 시각화를 그대로 사용(기존 UI·결과 보존)
    return `<div class="viz" data-viz="${type.legacyAlias}" data-caption="${attrEsc(cfg.caption || cfg.objective)}"><p class="viz-static">${escT(cfg.title)} — ${escT(cfg.fallback)}</p></div>\n`;
  }
  const model = MODELS[cfg.model];
  const rows = [
    ...cfg.parameters.map((p) => [p.label || model.vars[p.key].label, formatValue(p.default, 6), model.vars[p.key].unit]),
    ...Object.entries(cfg.constants || {}).map(([k, x]) => [`${model.vars[k].label}(고정)`, formatValue(x, 6), model.vars[k].unit]),
    ...cfg.outputs.map((k) => [model.outputs[k].label, formatValue(v.defaults.outputs[k], model.outputs[k].digits ?? 4), model.outputs[k].unit]),
  ];
  const nIn = cfg.parameters.length + Object.keys(cfg.constants || {}).length;
  return `<figure class="ivz" data-ivz="${attrEsc(JSON.stringify(cfg))}" data-ivz-id="${attrEsc(cfg.id)}">`
    + `<figcaption class="ivz-static-title">${escT(cfg.title)}</figcaption>`
    + `<p class="ivz-objective">관찰할 것: ${escT(cfg.objective)}</p>`
    + `<div class="table-wrap"><table class="mini ivz-static"><caption>기본값 계산 결과(빌드 시 계산·검산)</caption><tbody>${rows.map((r, i) => `<tr${i === nIn ? ' class="ivz-sep"' : ''}><th scope="row">${escT(r[0])}</th><td class="num">${escT(r[1])}</td><td>${escT(r[2])}</td></tr>`).join('')}</tbody></table></div>`
    + `<p class="ivz-fallback">${escT(cfg.fallback)}</p>`
    + `<ul class="ivz-static-assume">${cfg.assumptions.map((a) => `<li>${escT(a)}</li>`).join('')}</ul></figure>\n`;
}

function makeRenderer(toc, plays, vizBlocks = []) {
  const renderer = new marked.Renderer();
  renderer.heading = (text, level, raw) => {
    if (level === 2) {
      const id = `s-${toc.length + 1}`;
      const t = raw.replace(/KXMATH\d+X/g, '').replace(/^\d+\.\s*/, '');
      // 절 번호: 본문 제목의 "3." 같은 번호(없으면 순서). 목차·본문이 같은 번호를 두 자리로 보여 준다
      const nm = raw.match(/^(\d+)\.\s*/);
      const num = nm ? Number(nm[1]) : toc.length;
      toc.push({ id, text: t, level: sectionLevel(t), num });
      const body = text.replace(/^\d+\.\s*/, '');
      return `<h2 id="${id}" tabindex="-1"><span class="sec-n">${String(num).padStart(2, '0')}</span>${body}</h2>\n`;
    }
    return `<h${level}>${text}</h${level}>\n`;
  };
  renderer.table = (header, body) => `<div class="table-wrap" tabindex="0"><table><thead>${header}</thead><tbody>${body}</tbody></table></div>\n`;
  renderer.code = (code, lang) => {
    const esc = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (lang === 'viz') return renderVizBlock(code, vizBlocks);
    if (lang === 'runjs') {
      let play;
      try { play = parsePlay(code); } catch (e) { plays.push({ parseError: e.message }); return `<pre class="code"><code>${esc}</code></pre>\n`; }
      const r = runPlayNode(play);
      play.out = r.out || []; play.error = r.error || null; play.defaultResult = r.result;
      plays.push(play);
      const cfg = { title: play.title, label: play.label, params: play.params, code: play.code, out: play.out, error: play.error };
      const codeEsc = play.code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<div class="play" data-play="${attrEsc(JSON.stringify(cfg))}"><pre class="code" tabindex="0"><code data-lang="js">${codeEsc}</code></pre><div class="play-static">${renderPlayOut(play.out, play.error, play.label)}</div></div>\n`;
    }
    return `<pre class="code" tabindex="0"><code${lang ? ` data-lang="${lang}"` : ''}>${esc}</code></pre>\n`;
  };
  renderer.link = (href, title, text) => {
    const ext = /^https?:/.test(href);
    return `<a href="${href}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${text}</a>`;
  };
  return renderer;
}

export function stripTags(html) {
  return html
    .replace(/<annotation[\s\S]*?<\/annotation>/g, ' ')
    .replace(/<span class="katex-html"[\s\S]*?<\/span><\/span><\/span>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}

/** 핵심 요약 절을 평문으로(수식은 TeX 원문 $…$ 그대로). 피드백 프롬프트용. 수식이 렌더링되기 전 HTML을 받는다. */
export function summaryTextOf(rawHtml, maths) {
  const parts = rawHtml.split(/(?=<h2 id="s-\d+")/);
  const sec = parts.find((p) => /^<h2 id="s-\d+"[^>]*>(?:<span class="sec-n">\d+<\/span>)?[^<]*핵심 요약/.test(p)) || parts.find((p) => p.startsWith('<h2 id="s-1"'));
  if (!sec) return '';
  const ent = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
  return sec.replace(/^<h2[\s\S]*?<\/h2>/, '')
    .replace(/<\/?(?:p|li|ul|ol|div|h\d|tr|table|thead|tbody|blockquote|pre|br)\b[^>]*>/g, '\n')
    .replace(/<\/t[dh]>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ent[m])
    .replace(/KXMATH(\d+)X/g, (_, i) => (maths[+i].display ? ` $$${maths[+i].tex}$$ ` : `$${maths[+i].tex}$`))
    .replace(/[ \t]+\n/g, '\n').replace(/\s*\n\s*/g, '\n').replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** 마크다운 본문 → { html, toc, questions, summaryHtml, plain, vizUsed, mathCount } */
export function renderArticleBody(body, articleId) {
  const { text, maths } = protectMath(body);
  const toc = []; const plays = []; const vizBlocks = [];
  let html = marked.parse(text, { renderer: makeRenderer(toc, plays, vizBlocks), gfm: true, mangle: false, headerIds: false });
  const summaryText = summaryTextOf(html, maths);
  const rendered = maths.map((m) => renderMath(m));
  html = html.replace(/<p>\s*KXMATH(\d+)X\s*<\/p>/g, (_, i) => `<div class="math-display">${rendered[+i]}</div>`);
  html = html.replace(/KXMATH(\d+)X/g, (_, i) => rendered[+i]);
  if (/KXMATH|KXCODE/.test(html)) throw new Error(`${articleId}: 치환되지 않은 수식 자리표시자가 남았습니다`);

  // 문항에 고정 ID 부여: 일반 문항은 #0, #1…, 쉬운 문항(data-type="easy")은 #e0, #e1…
  let nq = 0, ne = 0;
  html = html.replace(/<details class="qa" data-type="(\w+)">/g, (_, t) => `<details class="qa" data-type="${t}" data-qid="${articleId}#${t === 'easy' ? `e${ne++}` : nq++}">`);
  const questions = [];
  const qaRe = /<details class="qa" data-type="(\w+)" data-qid="([^"]+)"><summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g;
  let m;
  while ((m = qaRe.exec(html))) {
    questions.push({ qid: m[2], article_id: articleId, type: m[1], question: m[3].trim(), answer: m[4].trim() });
  }
  // 절마다 단계 표시를 감싼다(화면에서 단계별로 보이기)
  const parts = html.split(/(?=<h2 id="s-\d+")/);
  html = parts.map((p, i) => {
    const mm = p.match(/^<h2 id="(s-\d+)"/);
    if (!mm) return p;
    const lv = toc.find((t) => t.id === mm[1])?.level || 3;
    return `<section class="lv" data-level="${lv}">${p}</section>`;
  }).join('');
  const sec1 = html.match(/<h2 id="s-\d+"[^>]*>(?:<span class="sec-n">\d+<\/span>)?[^<]*핵심 요약[\s\S]*?<\/h2>([\s\S]*?)(?=<\/section>)/) || html.match(/<h2 id="s-1"[^>]*>[\s\S]*?<\/h2>([\s\S]*?)(?=<\/section>)/);
  const vizUsed = [...body.matchAll(/data-viz="([\w-]+)"/g)].map((x) => x[1]);
  return { html, toc, questions, summaryHtml: sec1 ? sec1[1].trim() : '', summaryText, plain: stripTags(html.replace(/<div class="play-static">[\s\S]*?<\/div><\/div>/g, '</div>')), vizUsed, vizBlocks, mathCount: maths.length, plays };
}

const readMd = (dirName) => {
  const dir = path.join(CONTENT, dirName);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const { meta, body } = parseArticleSource(fs.readFileSync(path.join(dir, f), 'utf8'), f);
    return { file: f, dir: dirName, meta, body };
  });
};

/**
 * 도메인 개념 파일(content/domain-concepts.json)을 공학 개념 그래프에 합친다.
 * 두 예약 작업이 같은 파일을 고쳐 충돌하지 않도록 파일을 나눴다(Claude: concepts.json, GPT: domain-concepts.json).
 * 도메인 학문 분류에는 group: "domain"을 붙여 화면·후보 선정에서 구분한다.
 */
export function mergeDomainGraph(graph, domain) {
  if (!domain) return graph;
  const disciplines = { ...graph.disciplines };
  for (const [k, v] of Object.entries(domain.disciplines || {})) disciplines[k] = { ...v, group: 'domain' };
  // 도메인 분야는 화면 순서상 공학 분야 뒤에 오지만, 파일의 disciplines 순서(산업 → 회계·재무 → …)를 유지한다
  return { disciplines, concepts: [...graph.concepts, ...(domain.concepts || [])], relations: [...graph.relations, ...(domain.relations || [])], domainDisciplines: Object.keys(domain.disciplines || {}) };
}

export function loadContent() {
  const base = JSON.parse(fs.readFileSync(path.join(CONTENT, 'concepts.json'), 'utf8'));
  const dfile = path.join(CONTENT, 'domain-concepts.json');
  const graph = mergeDomainGraph(base, fs.existsSync(dfile) ? JSON.parse(fs.readFileSync(dfile, 'utf8')) : null);
  const articles = [...readMd('articles'), ...readMd(DOMAIN_DIR)];
  const pfile = path.join(CONTENT, 'profile.json');
  const profile = fs.existsSync(pfile) ? JSON.parse(fs.readFileSync(pfile, 'utf8')) : { projects: [] };
  const rdir = path.join(CONTENT, 'reviews');
  const reviews = fs.existsSync(rdir) ? fs.readdirSync(rdir).filter((f) => f.endsWith('.json')).sort().map((f) => {
    try { return { file: f, ...JSON.parse(fs.readFileSync(path.join(rdir, f), 'utf8')) }; } catch (e) { return { file: f, parseError: e.message }; }
  }) : [];
  const ndir = path.join(CONTENT, 'news');
  const news = fs.existsSync(ndir) ? fs.readdirSync(ndir).filter((f) => f.endsWith('.json')).sort().map((f) => {
    try { return { file: f, ...JSON.parse(fs.readFileSync(path.join(ndir, f), 'utf8')) }; } catch (e) { return { file: f, parseError: e.message }; }
  }) : [];
  const adir = path.join(CONTENT, 'answers');
  const answers = fs.existsSync(adir) ? fs.readdirSync(adir).filter((f) => f.endsWith('.json')).sort().map((f) => {
    try { return { file: f, ...JSON.parse(fs.readFileSync(path.join(adir, f), 'utf8')) }; } catch (e) { return { file: f, parseError: e.message }; }
  }) : [];
  return { graph, articles, profile, reviews, news, answers };
}

/**
 * 질문 답변(content/answers/*.json, ADR-011) 검증.
 *  - 파일 이름 = id = <답한 날짜 YYYY-MM-DD>-<영문소문자-슬러그>
 *  - status answered: 질문·짧은 답·상세(원리·예시·흔한 오해 등 2~4절)·설명집 바로가기(공개된 ID 또는 null + next_topic)
 *  - status declined: 일상의 호기심이 아니거나 답할 수 없는 질문. 질문 원문은 저장소에 남기지 않는다(question_ref와 사유만).
 *  - origin reader(독자가 보낸 질문)는 question_ref(서버 질문 ID) 필수, curio(Curio가 고른 질문)는 없음
 */
export const ANSWER_LABELS = ['원리', '예시', '흔한 오해', '더 알아보기'];
export const DECLINE_REASONS = ['off_topic', 'duplicate', 'unclear', 'inappropriate'];
export function validateAnswers(answers, publishedIds) {
  const errors = [];
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  const ref = /^q_[a-z0-9]{12,32}$/;
  const len = (v) => [...String(v || '')].length;
  const seen = new Set(); const refs = new Set();
  for (const x of answers) {
    const tag = `질문 답변 ${x.file}`;
    if (x.parseError) { errors.push(`${tag}: JSON 오류 — ${x.parseError}`); continue; }
    const stem = x.file.replace(/\.json$/, '');
    if (x.id !== stem) errors.push(`${tag}: id는 파일 이름과 같아야 함(${stem})`);
    if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(stem)) errors.push(`${tag}: 파일 이름은 YYYY-MM-DD-영문소문자-슬러그.json`);
    if (seen.has(x.id)) errors.push(`${tag}: id 중복`); seen.add(x.id);
    if (!ymd.test(x.answered_at || '')) errors.push(`${tag}: answered_at 형식 YYYY-MM-DD`);
    else if (!stem.startsWith(x.answered_at)) errors.push(`${tag}: 파일 이름 날짜는 answered_at과 같아야 함`);
    if (!['reader', 'curio'].includes(x.origin)) errors.push(`${tag}: origin은 reader|curio`);
    if (x.origin === 'reader' && !ref.test(x.question_ref || '')) errors.push(`${tag}: 독자 질문은 question_ref(q_로 시작하는 서버 질문 ID) 필요`);
    if (x.origin === 'curio' && x.question_ref) errors.push(`${tag}: Curio가 고른 질문에는 question_ref를 넣지 않음`);
    if (x.question_ref) { if (refs.has(x.question_ref)) errors.push(`${tag}: question_ref 중복(한 질문에 답은 하나)`); refs.add(x.question_ref); }
    if (x.status === 'declined') {
      if (x.origin !== 'reader') errors.push(`${tag}: declined는 독자 질문에만`);
      if (!DECLINE_REASONS.includes(x.decline_reason)) errors.push(`${tag}: decline_reason은 ${DECLINE_REASONS.join('|')}`);
      for (const k of ['question', 'short', 'sections', 'article']) if (x[k] != null) errors.push(`${tag}: declined에는 ${k}를 남기지 않음(질문 원문 비공개)`);
      continue;
    }
    if (x.status !== 'answered') { errors.push(`${tag}: status는 answered|declined`); continue; }
    if (!x.question || len(x.question) < 8 || len(x.question) > 120) errors.push(`${tag}: question 필요(8~120자)`);
    if (!ymd.test(x.asked_at || '')) errors.push(`${tag}: asked_at 형식 YYYY-MM-DD`);
    else if (x.answered_at && x.asked_at > x.answered_at) errors.push(`${tag}: 질문일이 답변일보다 늦음`);
    if (!x.short || len(x.short) < 40 || len(x.short) > 300) errors.push(`${tag}: short(짧은 답) 40~300자`);
    const secs = Array.isArray(x.sections) ? x.sections : [];
    if (secs.length < 2 || secs.length > 4) errors.push(`${tag}: sections는 2~4절`);
    secs.forEach((c, i) => {
      const ct = `${tag} 절 ${i + 1}`;
      if (!ANSWER_LABELS.includes(c.label)) errors.push(`${ct}: label은 ${ANSWER_LABELS.join('|')}`);
      if (!c.title || len(c.title) > 40) errors.push(`${ct}: title 필요(40자 이하)`);
      const pts = Array.isArray(c.points) ? c.points : [];
      if (pts.length < 1 || pts.length > 4) errors.push(`${ct}: points는 1~4줄`);
      pts.forEach((p) => { if (!p || len(p) > 160) errors.push(`${ct}: points 한 줄은 1~160자`); });
    });
    if (x.article != null && !publishedIds.has(x.article)) errors.push(`${tag}: article ${x.article}가 공개된 설명집이 아님`);
    if (x.article == null && (!x.next_topic || len(x.next_topic) > 40)) errors.push(`${tag}: 이어 읽을 설명집이 없으면 next_topic(다음에 쓸 글 주제, 40자 이하) 필요`);
    const also = x.also || [];
    if (also.length > 3) errors.push(`${tag}: also는 3개 이하`);
    for (const id of also) if (!publishedIds.has(id)) errors.push(`${tag}: also ${id}가 공개된 설명집이 아님`);
    if (/TODO|TBD|lorem/i.test(JSON.stringify(x))) errors.push(`${tag}: 미완성 표시(TODO/TBD) 포함`);
  }
  return errors;
}

/**
 * 카드뉴스(content/news/*.json, AUTOMATION.md §3-3) 검증.
 *  - 분야: ai(AI 모델·서비스) | security(보안·규제) | domain(도메인)
 *  - 카드 1~4장(표지·이어 읽기·출처 카드는 화면이 자동으로 붙임)
 *  - 출처: 공식 발표 1개 이상 + 공식이 아닌 서로 다른 매체 2곳 이상, 모두 https
 *  - 이어 읽기·브리프는 공개된 문서 ID만
 */
export const NEWS_FIELDS = ['ai', 'security', 'domain'];
export function validateNews(news, publishedIds) {
  const errors = [];
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  const seen = new Set();
  const len = (v) => [...String(v || '')].length;
  for (const n of news) {
    const tag = `카드뉴스 ${n.file}`;
    if (n.parseError) { errors.push(`${tag}: JSON 오류 — ${n.parseError}`); continue; }
    const stem = n.file.replace(/\.json$/, '');
    if (n.id !== stem) errors.push(`${tag}: id는 파일 이름과 같아야 함(${stem})`);
    if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(stem)) errors.push(`${tag}: 파일 이름은 YYYY-MM-DD-영문소문자-슬러그.json`);
    if (seen.has(n.id)) errors.push(`${tag}: id 중복`); seen.add(n.id);
    if (!ymd.test(n.date || '')) errors.push(`${tag}: date(소식 날짜) 형식 YYYY-MM-DD`);
    if (!ymd.test(n.published_at || '')) errors.push(`${tag}: published_at(카드 작성일, KST) 형식 YYYY-MM-DD`);
    if (!ymd.test(n.checked_at || '')) errors.push(`${tag}: checked_at(출처 확인일) 형식 YYYY-MM-DD`);
    if (n.date && n.published_at && n.date > n.published_at) errors.push(`${tag}: 소식 날짜가 작성일보다 늦음`);
    if (!NEWS_FIELDS.includes(n.field)) errors.push(`${tag}: field는 ${NEWS_FIELDS.join('|')}`);
    if (!n.title || len(n.title) > 40) errors.push(`${tag}: title 필요(40자 이하)`);
    if (!n.lede || len(n.lede) > 140) errors.push(`${tag}: lede 필요(140자 이하)`);
    const cards = Array.isArray(n.cards) ? n.cards : [];
    if (cards.length < 1 || cards.length > 4) errors.push(`${tag}: cards는 1~4장`);
    cards.forEach((c, i) => {
      const ct = `${tag} 카드 ${i + 1}`;
      if (!c.label || len(c.label) > 20) errors.push(`${ct}: label 필요(20자 이하)`);
      if (c.title && len(c.title) > 30) errors.push(`${ct}: title은 30자 이하`);
      const pts = c.points || [];
      if (pts.length > 5) errors.push(`${ct}: points는 5개 이하`);
      pts.forEach((p) => { if (len(p) > 90) errors.push(`${ct}: points 한 줄은 90자 이하`); });
      for (const st of c.stats || []) if (!st.value || !st.label) errors.push(`${ct}: stats는 value·label 필요`);
      if (c.range) {
        const r = c.range;
        if (typeof r.from !== 'number' || typeof r.to !== 'number' || !r.label || !r.by) errors.push(`${ct}: range는 숫자 from·to와 label·by(누가 낸 수치인지) 필요`);
        else if (r.max != null && (r.from > r.max || r.to > r.max)) errors.push(`${ct}: range 값이 max보다 큼`);
      }
      if (!pts.length && !(c.stats || []).length && !c.range) errors.push(`${ct}: points·stats·range 중 하나는 있어야 함`);
    });
    const src = Array.isArray(n.sources) ? n.sources : [];
    for (const x of src) if (!x.publisher || !x.title || !/^https:\/\//.test(x.url || '')) errors.push(`${tag}: 출처마다 publisher·title·https url 필요`);
    if (!src.some((x) => x.official)) errors.push(`${tag}: 공식 발표 출처(official: true)가 1개 이상 필요`);
    const press = new Set(src.filter((x) => !x.official).map((x) => x.publisher));
    if (press.size < 2) errors.push(`${tag}: 공식 발표 외에 서로 다른 매체 2곳 이상 필요`);
    for (const id of n.related_articles || []) if (!publishedIds.has(id)) errors.push(`${tag}: 이어 읽기 ${id}가 공개된 문서가 아님`);
    if (n.brief && !publishedIds.has(n.brief)) errors.push(`${tag}: brief ${n.brief}가 공개된 문서가 아님`);
    if (/TODO|TBD|lorem/i.test(JSON.stringify(n))) errors.push(`${tag}: 미완성 표시(TODO/TBD) 포함`);
  }
  return errors;
}

/** 교차 검수 요청(content/reviews/*.json, guides/REVIEWS.md) 검증 */
export function validateReviews(reviews, articleIds) {
  const errors = [];
  const req = ['id', 'from', 'target', 'location', 'current', 'proposed', 'reason', 'evidence', 'status', 'created_at'];
  for (const r of reviews) {
    const tag = `검수 요청 ${r.file}`;
    if (r.parseError) { errors.push(`${tag}: JSON 오류 — ${r.parseError}`); continue; }
    for (const k of req) if (typeof r[k] !== 'string' || !r[k].trim()) errors.push(`${tag}: 필드 누락 ${k}`);
    if (r.id && r.file !== `${r.id}.json`) errors.push(`${tag}: 파일명과 id 불일치`);
    if (r.id && !/^RV-\d{8}-\d{2}$/.test(r.id)) errors.push(`${tag}: id 형식은 RV-YYYYMMDD-NN`);
    if (r.status && !REVIEW_STATUSES.includes(r.status)) errors.push(`${tag}: status는 ${REVIEW_STATUSES.join('|')}`);
    if (r.from && !REVIEW_AUTHORS.includes(r.from)) errors.push(`${tag}: from은 ${REVIEW_AUTHORS.join('|')}`);
    if (r.target && !articleIds.has(r.target)) errors.push(`${tag}: 대상 문서 ${r.target}가 없음`);
    if (r.status && r.status !== 'open') {
      if (!r.resolution || typeof r.resolution.note !== 'string' || !r.resolution.note.trim() || !r.resolution.date) errors.push(`${tag}: 처리된 요청은 resolution { by, date, note } 필요`);
    }
  }
  return errors;
}

/** 선행(prerequisite) 관계의 순환을 찾는다. 반환: 순환 경로 배열 */
export function detectCycles(nodes, edges, type = 'prerequisite') {
  const adj = new Map(nodes.map((n) => [n, []]));
  for (const e of edges) if (e.type === type && adj.has(e.from)) adj.get(e.from).push(e.to);
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map(nodes.map((n) => [n, WHITE]));
  const stack = [];
  const cycles = [];
  const visit = (u) => {
    color.set(u, GRAY); stack.push(u);
    for (const v of adj.get(u) || []) {
      if (color.get(v) === GRAY) cycles.push([...stack.slice(stack.indexOf(v)), v]);
      else if (color.get(v) === WHITE) visit(v);
    }
    stack.pop(); color.set(u, BLACK);
  };
  for (const n of nodes) if (color.get(n) === WHITE) visit(n);
  return cycles;
}

/** 위상 정렬 깊이(선행 단계 수). 순환이 없을 때만 의미가 있다. */
export function prerequisiteDepth(nodes, edges) {
  const preds = new Map(nodes.map((n) => [n, []]));
  for (const e of edges) if (e.type === 'prerequisite' && preds.has(e.to)) preds.get(e.to).push(e.from);
  const memo = new Map();
  const depth = (n, seen = new Set()) => {
    if (memo.has(n)) return memo.get(n);
    if (seen.has(n)) return 0;
    seen.add(n);
    const d = preds.get(n).length ? 1 + Math.max(...preds.get(n).map((p) => depth(p, seen))) : 0;
    memo.set(n, d);
    return d;
  };
  return Object.fromEntries(nodes.map((n) => [n, depth(n)]));
}

/** 전체 검증. 반환: { errors: [], warnings: [], rendered: Map(id → render) } */
export function validateAll({ graph, articles, profile = { projects: [] }, reviews = [], news = [], answers = [] }) {
  const hideIds = makeIdHider(docTitles({ graph, articles }));
  const errors = [];
  const warnings = [];
  const conceptIds = new Set();
  const titleOwner = new Map(), planOwner = new Map();
  for (const c of graph.concepts) {
    if (conceptIds.has(c.id)) errors.push(`개념 canonical_key 중복: ${c.id}`);
    conceptIds.add(c.id);
    if (!graph.disciplines[c.discipline]) errors.push(`개념 ${c.id}: 알 수 없는 학문 분류 ${c.discipline}`);
    if (!c.title_ko || !c.title_en) errors.push(`개념 ${c.id}: 한글/영문 제목 누락`);
    const tk = String(c.title_ko || '').replace(/\s/g, '').toLowerCase();
    if (tk && titleOwner.has(tk)) errors.push(`개념 ${c.id}: 제목이 ${titleOwner.get(tk)}와 같음(${c.title_ko})`);
    titleOwner.set(tk, c.id);
    if (c.planned_article) {
      if (!isDocId(c.planned_article)) errors.push(`개념 ${c.id}: planned_article 형식 오류(${c.planned_article})`);
      if (planOwner.has(c.planned_article)) errors.push(`개념 ${c.id}: planned_article ${c.planned_article}가 ${planOwner.get(c.planned_article)}와 중복`);
      planOwner.set(c.planned_article, c.id);
    }
  }
  // 별칭 충돌(서로 다른 개념이 같은 별칭을 쓰면 검색 결과가 모호해짐)
  const aliasOwner = new Map();
  for (const c of graph.concepts) {
    for (const a of [c.title_ko, c.title_en, ...(c.aliases || [])]) {
      const k = a.toLowerCase();
      if (aliasOwner.has(k) && aliasOwner.get(k) !== c.id) warnings.push(`별칭 "${a}"가 ${aliasOwner.get(k)}와 ${c.id}에 중복`);
      aliasOwner.set(k, c.id);
    }
  }
  for (const r of graph.relations) {
    if (!conceptIds.has(r.from)) errors.push(`관계의 시작 개념 없음: ${r.from}`);
    if (!conceptIds.has(r.to)) errors.push(`관계의 끝 개념 없음: ${r.to}`);
    if (!RELATION_TYPES.includes(r.type)) errors.push(`관계 유형 오류: ${r.type}`);
    if (r.from === r.to) errors.push(`자기 자신을 가리키는 관계: ${r.from}`);
  }
  for (const p of profile.projects || []) {
    if (!p.id || !p.name) errors.push('profile.json: 프로젝트에 id/name 필요');
    for (const k of ['facts', 'stack', 'problems']) if (p[k] !== undefined && !Array.isArray(p[k])) errors.push(`profile.json ${p.id}: ${k}는 배열이어야 함`);
    if (typeof p.verified_by_user !== 'boolean') errors.push(`profile.json ${p.id}: verified_by_user는 true/false`);
  }
  // 도메인 개념: 세부 분야·단계
  for (const dk of graph.domainDisciplines || []) {
    const disc = graph.disciplines[dk];
    if (!Array.isArray(disc.subfields) || !disc.subfields.length) errors.push(`도메인 분야 ${dk}: subfields(세부 분야 목록) 필요`);
  }
  for (const c of graph.concepts.filter((x) => (graph.domainDisciplines || []).includes(x.discipline))) {
    const disc = graph.disciplines[c.discipline];
    if (!(disc.subfields || []).includes(c.subfield)) errors.push(`개념 ${c.id}: subfield "${c.subfield}"는 ${c.discipline}의 세부 분야가 아님(${(disc.subfields || []).join(', ')})`);
    if (c.discipline !== INDUSTRY_DISC && ![1, 2, 3].includes(c.stage)) errors.push(`개념 ${c.id}: 학습 분야 개념은 stage 1|2|3(입문·자격 수준·전문가 수준) 필요`);
  }
  for (const r of graph.relations.filter((x) => x.type === 'application')) {
    const to = graph.concepts.find((c) => c.id === r.to);
    const fromC = graph.concepts.find((c) => c.id === r.from);
    if (fromC && (graph.domainDisciplines || []).includes(fromC.discipline) && to && to.discipline !== INDUSTRY_DISC) errors.push(`관계 ${r.from} → ${r.to}: 도메인 개념의 application은 산업 도메인(IND) 개념을 가리켜야 함`);
  }
  const cycles = detectCycles([...conceptIds], graph.relations);
  for (const c of cycles) errors.push(`선행 관계 순환: ${c.join(' → ')}`);

  const ids = new Set();
  const scopeKeys = new Set();
  const rendered = new Map();
  const knownIds = new Set([...articles.map((a) => a.meta.id), ...graph.concepts.map((c) => c.planned_article).filter(Boolean)]);
  const domainDisc = new Set(graph.domainDisciplines || []);
  const conceptById = new Map(graph.concepts.map((c) => [c.id, c]));
  for (const { file, dir = 'articles', meta, body } of articles) {
    const tag = meta.id || file;
    const req = ['id', 'concept', 'track', 'title', 'title_en', 'difficulty', 'depth', 'reading_minutes', 'objectives', 'status', 'version', 'created_at', 'updated_at', 'sources'];
    const isDraft = meta.status !== 'published';
    for (const k of req) if (meta[k] === undefined || meta[k] === '' ) errors.push(`${tag}: 필드 누락 ${k}`);
    if (isDraft) { warnings.push(`${tag}: 초안(${meta.status}) — 공개되지 않으며 내용 검사는 공개 시 수행`); ids.add(meta.id); continue; }
    if (file !== `${meta.id}.md`) errors.push(`${tag}: 파일명과 id 불일치 (${file})`);
    if (body.includes('\uFFFD')) errors.push(`${tag}: 본문에 대체 문자(U+FFFD)가 있음 — 깨진 글자 예시는 다른 기호로 표기(아티팩트 게시가 거부됨)`);
    if (!isDocId(meta.id)) errors.push(`${tag}: 문서 id 형식 오류(영문 대문자 2~6자-영문 대문자 2~10자-숫자 3자리) — 맞지 않으면 학습 기록이 저장되지 않음`);
    if (ids.has(meta.id)) errors.push(`${tag}: 문서 id 중복`);
    ids.add(meta.id);
    if (!conceptIds.has(meta.concept)) errors.push(`${tag}: 없는 개념 ${meta.concept}`);
    // 도메인 노트 ↔ 도메인 개념 ↔ content/domain/ 은 서로 짝이 맞아야 한다(두 예약 작업의 담당 영역 구분)
    const isDomainConcept = domainDisc.has(conceptById.get(meta.concept)?.discipline);
    if (meta.track === 'domain' && !isDomainConcept) errors.push(`${tag}: 도메인 노트는 domain-concepts.json의 개념만 다룸`);
    if (meta.track !== 'domain' && isDomainConcept) errors.push(`${tag}: 도메인 개념은 track "domain"으로만 씀`);
    if ((meta.track === 'domain') !== (dir === DOMAIN_DIR)) errors.push(`${tag}: 도메인 노트는 content/domain/, 그 외는 content/articles/에 둠`);
    if (!TRACKS.includes(meta.track)) errors.push(`${tag}: 트랙 오류 ${meta.track}`);
    if (!DIFFICULTIES.includes(meta.difficulty)) errors.push(`${tag}: 난이도 오류 ${meta.difficulty}`);
    if (!Array.isArray(meta.depth) || !meta.depth.every((d) => DEPTHS.includes(d))) errors.push(`${tag}: 학습 깊이 오류`);
    if (!STATUSES.includes(meta.status)) errors.push(`${tag}: 상태 오류 ${meta.status}`);
    const range = READING_RANGE[meta.track];
    if (range && (meta.reading_minutes < range[0] || meta.reading_minutes > range[1])) warnings.push(`${tag}: 읽기 시간 ${meta.reading_minutes}분이 ${meta.track} 권장 범위 ${range.join('~')}분 밖`);
    const scope = `${meta.concept}|${meta.track}|${meta.scope || 'core'}`;
    if (scopeKeys.has(scope)) errors.push(`${tag}: 같은 개념·트랙·범위의 문서가 이미 있음 (중복 생성 금지, scope 필드로 구분)`);
    scopeKeys.add(scope);
    // 분량 상한(2026-12-31 로드맵 2단계): 공백을 뺀 본문 글자 수. 이미 있는 글에는 적용하지 않는다. 도메인 노트는 우선 경고만
    const chars = body.replace(/\s/g, '').length;
    if (meta.created_at >= LENGTH_CAP.since && chars > LENGTH_CAP.max) (meta.track === 'domain' ? warnings : errors).push(`${tag}: 본문 ${chars.toLocaleString('en-US')}자가 상한 ${LENGTH_CAP.max.toLocaleString('en-US')}자(공백 제외)를 넘음 — 범위를 줄이거나 두 편으로 나눔(AUTOMATION.md §3)`);
    if (meta.status === 'published' && !meta.verified_at) errors.push(`${tag}: 공개 문서에 verified_at 없음`);

    // 출처 검증
    if (!Array.isArray(meta.sources) || meta.sources.length < 2) errors.push(`${tag}: 출처 2개 이상 필요`);
    for (const s of meta.sources || []) {
      if (!s.title) errors.push(`${tag}: 제목 없는 출처`);
      if (s.url) {
        if (!/^https:\/\//.test(s.url)) errors.push(`${tag}: https가 아닌 출처 URL ${s.url}`);
        if (/example\.(com|org)|localhost|lorem/i.test(s.url)) errors.push(`${tag}: 가짜로 보이는 URL ${s.url}`);
      }
    }
    // 절 구조(동향 브리프는 별도 규칙)
    const reqSecs = meta.track === 'trends' ? REQUIRED_SECTIONS_TRENDS : meta.track === 'domain' ? REQUIRED_SECTIONS_DOMAIN : REQUIRED_SECTIONS;
    for (const sec of reqSecs) if (!new RegExp(`^## \\d+\\. .*${sec}`, 'm').test(body)) errors.push(`${tag}: 필수 절 누락 "${sec}"`);
    // 읽기 화면 규칙(2026-12-12 교과서형 개편): 목차 번호 = 본문 절 번호이므로 0부터 빠짐없이. 서재 목록의 한 줄 = 첫 학습 목표
    const secNums = [...body.matchAll(/^## (\d+)\.\s/gm)].map((m) => Number(m[1]));
    if (secNums.some((n, i) => n !== i)) errors.push(`${tag}: 절 번호는 0부터 1씩 증가해야 함(목차 번호로 그대로 보임): ${secNums.join(',')}`);
    const obj0 = Array.isArray(meta.objectives) ? String(meta.objectives[0] || '').trim() : '';
    if (!Array.isArray(meta.objectives) || meta.objectives.length < 1) errors.push(`${tag}: objectives(학습 목표) 1개 이상 필요`);
    else if (obj0.length < 15 || obj0.length > 90) errors.push(`${tag}: 첫 학습 목표는 15~90자(서재 목록의 한 줄 설명으로 보임): ${obj0.length}자`);
    else if (!/[.)]$/.test(obj0) || /TODO/.test(obj0)) errors.push(`${tag}: 첫 학습 목표는 "~할 수 있다."처럼 완결된 한 문장`);
    const odd = tocUnclassified([...body.matchAll(/^## \d+\.\s*(.+)$/gm)].map((m) => m[1]));
    if (odd.length) warnings.push(`${tag}: 목차 묶음(시작하며·원리·실험과 풀이·실무와 복습)에 분류되지 않는 절 제목 — 앞 묶음에 붙음: ${odd.join(' / ')}`);
    if (meta.track === 'trends') {
      const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
      if (!isDate(meta.as_of)) errors.push(`${tag}: 동향 브리프에 as_of(기준일, YYYY-MM-DD) 필요`);
      if (!isDate(meta.valid_until)) errors.push(`${tag}: 동향 브리프에 valid_until(유효기간, YYYY-MM-DD) 필요`);
      if (isDate(meta.as_of) && isDate(meta.valid_until)) {
        const days = (Date.parse(meta.valid_until) - Date.parse(meta.as_of)) / 86400000;
        if (days <= 0 || days > 180) errors.push(`${tag}: valid_until은 as_of 이후 180일 이내여야 함(현재 ${days}일)`);
      }
      if (!meta.scope) errors.push(`${tag}: 동향 브리프에 scope(주제 이름표) 필요`);
      const rel = meta.related_articles || [];
      if (rel.length < 2) errors.push(`${tag}: related_articles(연결할 기초·실무 설명집) 2개 이상 필요`);
      for (const r of rel) {
        const target = articles.find((x) => x.meta.id === r);
        if (!target || target.meta.status !== 'published' || target.meta.track === 'trends') errors.push(`${tag}: related_articles의 ${r}는 공개된 기초·실무 설명집이 아님`);
      }
      if (!(meta.sources || []).some((s) => s.url)) errors.push(`${tag}: 동향 브리프는 접속해 확인한 URL 출처가 1개 이상 필요`);
    }
    if (meta.track === 'domain') {
      for (const r of meta.related_articles || []) {
        const target = articles.find((x) => x.meta.id === r);
        if (!target || target.meta.status !== 'published') errors.push(`${tag}: related_articles의 ${r}는 공개된 문서가 아님`);
      }
      const cdom = conceptById.get(meta.concept);
      // 의료·보건: 진단·치료 판단을 대신하지 않는다는 안내가 본문에 있어야 함(guides/fields/medicine-health.md)
      if (SENSITIVE_DISCS.includes(cdom?.discipline) && !/전문가/.test(body)) errors.push(`${tag}: 의료·보건 노트는 전문가 상담 안내가 필요`);
      // 단계와 난이도 일치(사다리 위치를 감으로 정하지 않도록)
      if (cdom?.stage && meta.difficulty !== STAGE_DIFFICULTY[cdom.stage]) errors.push(`${tag}: 개념 단계 ${STAGE_KO[cdom.stage]}이면 difficulty는 "${STAGE_DIFFICULTY[cdom.stage]}"`);
      // 학습 노트: '실무에서는' 절 + 산업 적용 간선(이 지식이 쓰이는 현장)
      if (PRACTICE_DISCS.includes(cdom?.discipline)) {
        const lack = [];
        if (!/^## \d+\. 실무에서는/m.test(body)) lack.push('"## n. 실무에서는" 절 없음');
        if (!graph.relations.some((x) => x.type === 'application' && x.from === meta.concept && conceptById.get(x.to)?.discipline === INDUSTRY_DISC)) lack.push('크로스도메인으로 가는 application 간선 없음(domain-concepts.json)');
        if (lack.length) (meta.quality_pending === true ? warnings : errors).push(`${tag}: 학습 노트 요건 미달${meta.quality_pending === true ? '(보강 예정)' : ''} — ${lack.join('; ')}`);
      }
      if (meta.quality_pending !== undefined) {
        if (meta.quality_pending !== true) errors.push(`${tag}: quality_pending은 true만 쓰고, 보강이 끝나면 키를 지움`);
        else if (!(meta.created_at < DOMAIN_QUALITY.pendingBefore)) errors.push(`${tag}: quality_pending은 ${DOMAIN_QUALITY.pendingBefore} 이전에 작성된 기존 노트에만 허용(새 노트는 품질 하한을 통과해야 함)`);
      }
    }
    // 본문이 참조하는 문서 ID가 실제로 존재(또는 계획)하는지
    for (const ref of body.matchAll(new RegExp(`\\b(${DOC_ID_PATTERN})\\b`, 'g'))) {
      if (!knownIds.has(ref[1])) errors.push(`${tag}: 존재하지 않는 문서 ID 참조 ${ref[1]}`);
    }
    // 렌더링(수식 오류 포함)
    try {
      const r = renderArticleBody(hideIds(body), meta.id); // 화면에는 ID 대신 제목(참조 검사는 위에서 원고로)
      rendered.set(meta.id, r);
      const minQ = meta.track === 'domain' && meta.quality_pending === true ? 2 : 3;
      if (r.questions.filter((q) => q.type !== 'easy').length < minQ) errors.push(`${tag}: 이해 확인 문항이 ${minQ}개 미만`);
      if (meta.track === 'domain') {
        const issues = domainQualityIssues(meta, body, r.questions);
        if (issues.length) (meta.quality_pending === true ? warnings : errors).push(`${tag}: 도메인 노트 품질 하한 미달${meta.quality_pending === true ? '(보강 예정)' : ''} — ${issues.join('; ')} (guides/DOMAIN_AUTOMATION.md §4-1)`);
      }
      if (r.questions.filter((q) => q.type === 'easy').length < 2) errors.push(`${tag}: 한눈에 보기의 쉬운 확인 질문(data-type="easy")이 2개 미만`);
      for (const q of r.questions) if (!/정답/.test(q.answer) || !/해설/.test(q.answer)) errors.push(`${tag}: 정답·해설이 없는 문항 — ${stripTags(q.question).slice(0, 30)}`);
      for (const v of r.vizUsed) if (!VIZ_NAMES.includes(v)) errors.push(`${tag}: 알 수 없는 시각화 ${v}`);
      // 선언형 viz 블록: 구조·의미·검산 오류는 게시 차단, 블록 id는 문서 안에서 유일
      const vizIds = new Set();
      r.vizBlocks.forEach((b, i) => {
        const where = `${tag}: viz 블록 #${i + 1}${b.id ? `(${b.id})` : ''}`;
        for (const e of b.errors) errors.push(`${where} — ${e}`);
        for (const w of b.warnings) warnings.push(`${where} — ${w}`);
        if (b.id && vizIds.has(b.id)) errors.push(`${where} — 같은 문서에 같은 id가 이미 있음`);
        if (b.id) vizIds.add(b.id);
      });
      // 실행 체험 블록: 형식, 기본값 실행, @expect(본문 값과 일치) 검사
      r.plays.forEach((pl, i) => {
        const where = `${tag}: 직접 해보기 #${i + 1}`;
        if (pl.parseError) { errors.push(`${where} — ${pl.parseError}`); return; }
        if (pl.error) errors.push(`${where} — 기본값 실행 실패: ${pl.error}`);
        if (!pl.expects.length) errors.push(`${where} — // @expect 가 최소 1개 필요(본문 값과 실행 결과 일치 확인)`);
        if (pl.params.length > 4) warnings.push(`${where} — 슬라이더 ${pl.params.length}개는 많음(4개 이하 권장)`);
        for (const ex of pl.expects) {
          const unknown = Object.keys(ex.assign).filter((k) => !pl.params.some((p) => p.name === k));
          if (unknown.length) { errors.push(`${where} — @expect에 없는 매개변수 ${unknown.join(', ')}`); continue; }
          const res = runPlayNode(pl, ex.assign);
          if (res.error) errors.push(`${where} — @expect 실행 실패(${JSON.stringify(ex.assign)}): ${res.error}`);
          else if (!playResultMatches(res.result, ex.value)) errors.push(`${where} — @expect 불일치(${JSON.stringify(ex.assign)}): 기대 ${ex.value}, 실제 ${res.result}`);
        }
      });
      if (/TODO|TBD|lorem/i.test(body)) errors.push(`${tag}: 미완성 표시(TODO/TBD) 포함`);
    } catch (e) {
      errors.push(`${tag}: 렌더링 실패 — ${e.message}`);
    }
  }
  // 고립된 글: 다른 어떤 글에서도 언급되지 않으면 읽다가 만날 길이 없다
  const alone = isolatedArticles(articles);
  if (alone.length) warnings.push(`다른 글에서 언급되지 않는 글 ${alone.length}편: ${alone.join(', ')} — 이어지는 글의 '선행·후속 학습'에 넣기(AUTOMATION.md §3)`);
  errors.push(...validateReviews(reviews, ids));
  const publishedIds = new Set(articles.filter((a) => a.meta.status === 'published').map((a) => a.meta.id));
  errors.push(...validateNews(news, publishedIds));
  errors.push(...validateAnswers(answers, publishedIds));
  return { errors, warnings, rendered };
}

/** 공개된 글 가운데 다른 공개 글의 본문이나 related_articles에 한 번도 나오지 않는 글의 ID */
export function isolatedArticles(articles) {
  const pub = articles.filter((a) => a.meta.status === 'published');
  return pub.filter((a) => !pub.some((b) => b !== a && (b.body.includes(a.meta.id) || (b.meta.related_articles || []).includes(a.meta.id)))).map((a) => a.meta.id);
}

/** 분야별 마지막 공개일(동향 브리프 제외). 글이 없는 분야는 ''. */
export function lastByField({ graph, articles }) {
  const disc = new Map(graph.concepts.map((c) => [c.id, c.discipline]));
  const last = Object.fromEntries(Object.keys(graph.disciplines).map((d) => [d, '']));
  for (const a of articles) {
    const d = disc.get(a.meta.concept);
    if (d && a.meta.status === 'published' && a.meta.track !== 'trends' && a.meta.created_at > last[d]) last[d] = a.meta.created_at;
  }
  return last;
}

/** 공학 후보 고르기(2026-12-31): 선행이 갖춰진 것 중 가장 오래 새 글이 없던 분야부터. 같은 분야 안에서는 받은 순서(학습 순서)를 지킨다. */
export function pickByRotation(candidates, last) {
  const ready = candidates.filter((c) => c.prerequisites_covered);
  return (ready.length ? ready : candidates).reduce((best, c) => (!best || last[c.discipline] < last[best.discipline] ? c : best), null);
}

/**
 * 주제 자동 보충 판단(2026-12-31 사용자 결정: 주제가 떨어지기 전에 자동으로 채운다. 절차는 AUTOMATION.md §3-8).
 * '남은 주제' = 공개된 글이 없는 개념. 공학은 전체가 min 미만이면, 도메인은 분야마다 min 미만이면 add개를 채운다.
 * 공학 보충 분야(fields)는 남은 주제가 적은 분야 → 전체 개념이 적은 분야 순서로 add개를 1개씩 돌려 담는다.
 */
export const REFILL = { engineering: { min: 20, add: 10 }, domain: { min: 3, add: 5 } };
export function planRefill({ graph, articles }) {
  const dom = new Set(graph.domainDisciplines || []);
  const covered = new Set(articles.filter((a) => a.meta.status === 'published' && a.meta.track !== 'trends').map((a) => a.meta.concept));
  const total = {}, left = {};
  for (const d of Object.keys(graph.disciplines)) { total[d] = 0; left[d] = 0; }
  for (const c of graph.concepts) { total[c.discipline]++; if (!covered.has(c.id)) left[c.discipline]++; }
  const eng = Object.keys(graph.disciplines).filter((d) => !dom.has(d));
  const remaining = eng.reduce((n, d) => n + left[d], 0);
  const fields = {};
  if (remaining < REFILL.engineering.min) {
    const l = { ...left }, t = { ...total };
    for (let i = 0; i < REFILL.engineering.add; i++) {
      const d = [...eng].sort((a, b) => (l[a] - l[b]) || (t[a] - t[b]))[0];
      fields[d] = (fields[d] || 0) + 1; l[d]++; t[d]++;
    }
  }
  const domain = {};
  for (const d of dom) if (left[d] < REFILL.domain.min) domain[d] = REFILL.domain.add;
  const needed = Object.keys(fields).length > 0 || Object.keys(domain).length > 0;
  const say = (o) => Object.entries(o).map(([d, n]) => `${graph.disciplines[d].ko}(${d}) ${n}개`).join(', ');
  return {
    needed,
    action: needed ? `이번 실행에서 주제 보충(AUTOMATION.md §3-8, Claude 예약 작업 담당): ${[say(fields), say(domain)].filter(Boolean).join(' / ')}` : '',
    engineering: { remaining, min: REFILL.engineering.min, add: fields },
    domain: { remaining: Object.fromEntries([...dom].map((d) => [d, left[d]])), min: REFILL.domain.min, add: domain },
  };
}

/**
 * 도메인 노트 다음 작업 계획(GPT 예약 작업, scripts/next-candidates.mjs --domain).
 * 순서: ① 보강 대기(quality_pending) → ② 산업 1편 → 학습 노트 1~2편 반복.
 *  - history: 실행 기록(content/domain-runs)의 created를 시간순으로 이은 ID 목록
 *  - 학습 노트 후보(2026-12-31 변경): 선행이 갖춰진 것 중 같은 분야 연속 2편 제한 → 공개 글이 적은 분야 → '최근 산업 노트와 이어지는 것'(같은 개념 2점, 같은 세부 분야 1점) → 단계 낮은 것 → 분야·세부 분야 순서
 *  - 산업 후보: 선행이 갖춰진 것 중 공개된 학습 노트가 적용되는 것 → 노트가 적은 세부 분야 → 순서
 *  - exclude: 이미 열린 PR에서 작업 중인 노트 ID·개념 ID(2026-12-16 추가). main에 아직 반영되지 않아 같은 노트를 다시 고르는 일을 막는다.
 *    보강 대기 노트가 모두 PR에 있으면 산업·학습 순서로 넘어간다.
 * 반환: { mode: 'upgrade'|'industry'|'learning'|'none', pick, reason, upgrade_queue, industry, learning, learning_since_industry, last_industry, in_open_pr }
 */
export function planDomainNext({ graph, articles, history = [], exclude = [] }) {
  const ex = new Set(exclude);
  const dom = new Set(graph.domainDisciplines || []);
  const byId = new Map(graph.concepts.map((c) => [c.id, c]));
  const pub = articles.filter((a) => a.meta.status === 'published');
  const covered = new Set(pub.filter((a) => a.meta.track !== 'trends').map((a) => a.meta.concept));
  const artById = new Map(articles.map((a) => [a.meta.id, a]));
  const prereqs = (id) => graph.relations.filter((r) => r.type === 'prerequisite' && r.to === id).map((r) => r.from);
  const ready = (id) => prereqs(id).every((p) => covered.has(p));
  const apps = (id) => graph.relations.filter((r) => r.type === 'application' && r.from === id).map((r) => r.to);
  const depth = prerequisiteDepth(graph.concepts.map((c) => c.id), graph.relations);
  const discOrder = graph.domainDisciplines || [];
  const subIdx = (c) => (graph.disciplines[c.discipline].subfields || []).indexOf(c.subfield);
  const draftOf = (cid) => articles.find((a) => a.meta.concept === cid && a.meta.status !== 'published');
  const describe = (c, extra = {}) => ({ concept: c.id, title_ko: c.title_ko, discipline: c.discipline, subfield: c.subfield, stage: c.stage ?? null, stage_ko: c.stage ? STAGE_KO[c.stage] : null, difficulty: c.stage ? STAGE_DIFFICULTY[c.stage] : null, suggested_id: draftOf(c.id)?.meta.id || c.planned_article, has_draft: !!draftOf(c.id), prerequisites: prereqs(c.id), applies_to: apps(c.id), ...extra });

  const upgradeQueue = pub.filter((a) => a.meta.track === 'domain' && a.meta.quality_pending === true)
    .sort((a, b) => (depth[a.meta.concept] - depth[b.meta.concept]) || a.meta.id.localeCompare(b.meta.id))
    .map((a) => ({ id: a.meta.id, file: `content/${a.dir}/${a.file}`, concept: a.meta.concept, title: a.meta.title, discipline: byId.get(a.meta.concept)?.discipline, in_open_pr: ex.has(a.meta.id) || ex.has(a.meta.concept) }));
  const upgradeReady = upgradeQueue.filter((u) => !u.in_open_pr);

  // 실행 기록에서 마지막 산업 노트와 그 뒤 학습 노트 수
  const isInd = (artId) => byId.get(artById.get(artId)?.meta.concept)?.discipline === INDUSTRY_DISC;
  const known = history.filter((id) => artById.has(id));
  let lastInd = null, since = 0;
  for (const id of known) { if (isInd(id)) { lastInd = id; since = 0; } else since++; }
  const lastIndConcept = lastInd ? byId.get(artById.get(lastInd).meta.concept) : null;

  const open = graph.concepts.filter((c) => dom.has(c.discipline) && !covered.has(c.id) && ready(c.id) && !ex.has(c.id) && !ex.has(draftOf(c.id)?.meta.id || c.planned_article));
  const closeness = (c) => {
    if (!lastIndConcept) return 0;
    const a = apps(c.id);
    if (a.includes(lastIndConcept.id)) return 2;
    return a.some((t) => byId.get(t)?.subfield === lastIndConcept.subfield) ? 1 : 0;
  };
  const nField = {};
  for (const a of pub) { const d = byId.get(a.meta.concept)?.discipline; if (a.meta.track === 'domain' && d) nField[d] = (nField[d] || 0) + 1; }
  const recent = known.filter((id) => !isInd(id)).slice(-2).map((id) => byId.get(artById.get(id).meta.concept)?.discipline);
  const streak = recent.length === 2 && recent[0] === recent[1] ? recent[0] : null; // 방금 같은 분야를 2편 이어 썼으면 다른 분야 먼저
  const learning = open.filter((c) => c.discipline !== INDUSTRY_DISC)
    .sort((a, b) => ((a.discipline === streak) - (b.discipline === streak)) || ((nField[a.discipline] || 0) - (nField[b.discipline] || 0)) || (closeness(b) - closeness(a)) || ((a.stage || 9) - (b.stage || 9)) || (discOrder.indexOf(a.discipline) - discOrder.indexOf(b.discipline)) || (subIdx(a) - subIdx(b)) || (depth[a.id] - depth[b.id]) || a.id.localeCompare(b.id))
    .map((c) => describe(c, { closeness: closeness(c) }));
  const pubLearningApps = new Set(pub.filter((a) => a.meta.track === 'domain').flatMap((a) => (byId.get(a.meta.concept)?.discipline !== INDUSTRY_DISC ? apps(a.meta.concept) : [])));
  const subCount = (sub) => pub.filter((a) => a.meta.track === 'domain' && byId.get(a.meta.concept)?.discipline === INDUSTRY_DISC && byId.get(a.meta.concept)?.subfield === sub).length;
  const industry = open.filter((c) => c.discipline === INDUSTRY_DISC)
    .sort((a, b) => (pubLearningApps.has(b.id) - pubLearningApps.has(a.id)) || (subCount(a.subfield) - subCount(b.subfield)) || (subIdx(a) - subIdx(b)) || (depth[a.id] - depth[b.id]) || a.id.localeCompare(b.id))
    .map((c) => describe(c));

  let mode, pick, reason;
  const inPr = upgradeQueue.length - upgradeReady.length;
  const prNote = inPr ? ` · ${inPr}편은 열린 PR에서 병합 대기라 건너뜀` : '';
  if (upgradeReady.length) {
    mode = 'upgrade'; pick = upgradeReady[0]; reason = `품질 하한 미달 기존 노트 ${upgradeQueue.length}편 보강이 먼저(guides/DOMAIN_AUTOMATION.md §2-1)${prNote}`;
  } else {
    // 산업 1편 → 학습 1~2편. 학습 1편 뒤에는 최근 산업과 이어지거나, 글이 3편도 안 되는 분야가 있으면 한 편 더
    let want = !lastInd || since >= 2 ? 'industry' : since === 0 ? 'learning' : (learning[0] && (learning[0].closeness > 0 || (nField[learning[0].discipline] || 0) < 3) ? 'learning' : 'industry');
    if (want === 'industry' && !industry.length) want = 'learning';
    if (want === 'learning' && !learning.length) want = industry.length ? 'industry' : 'none';
    mode = want; pick = want === 'industry' ? industry[0] : want === 'learning' ? learning[0] : null;
    reason = want === 'none' ? '남은 후보 없음: guides/DOMAIN_AUTOMATION.md §2에 따라 새 개념을 추가해야 함'
      : want === 'industry' ? (lastInd ? `최근 산업 노트(${lastInd}) 뒤 학습 노트 ${since}편 → 산업 차례` : '산업 노트 기록 없음 → 산업 차례')
        : `최근 산업 노트(${lastInd}) 뒤 학습 노트 ${since}편 → 학습 차례${pick?.closeness ? '(그 산업과 이어지는 개념)' : ''}`;
    reason += prNote;
  }
  return { mode, pick, reason, in_open_pr: [...ex].sort(), upgrade_queue: upgradeQueue, industry: industry.slice(0, 5), learning: learning.slice(0, 5), remaining: { industry: industry.length, learning: learning.length }, learning_since_industry: since, last_industry: lastInd };
}
