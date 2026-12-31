// 문서 ID는 데이터 관리용이다. 원고에는 남겨 두고(검증기가 참조를 확인) 화면용 데이터를 만들 때만 글 제목으로 바꾼다.
//   제목(ID)          → 제목            이름을 이미 말했으면 괄호만 지운다
//   …한다(ID).        → …한다(「제목」).  이름이 없으면 제목을 넣는다
//   **ID**의, → ID    → 「제목」의       뒤 조사는 제목의 받침에 맞춘다
export const DOC_ID = /\b[A-Z]{2,6}-[A-Z0-9]{2,10}-\d{3}\b/;
const G = new RegExp(DOC_ID.source, 'g');
const STOP = new Set(['기초', '설명집', '노트', '설계', '관리', '이해', '개념', '원리', '구조', '및']);

const josaPairs = [['은', '는'], ['이', '가'], ['을', '를'], ['과', '와']];
/** 제목의 마지막 글자에 받침이 있는지(한글이 아니면 null: 조사를 그대로 둠) */
function jong(title) {
  const ch = title.replace(/\s*\([^)]*\)\s*$/, '').replace(/[^가-힣A-Za-z0-9]+$/, '').slice(-1);
  return /[가-힣]/.test(ch) ? (ch.charCodeAt(0) - 0xac00) % 28 : null;
}
export function fixJosa(title, after) {
  const j = jong(title);
  if (j == null) return after;
  const m = after.match(/^(\*{0,2})(으로|로|은|는|이|가|을|를|과|와)(?=[\s,.)*]|$)/);
  if (!m) return after;
  const rest = after.slice(m[0].length);
  if (m[2] === '으로' || m[2] === '로') return m[1] + (j && j !== 8 ? '으로' : '로') + rest;
  const p = josaPairs.find((x) => x.includes(m[2]));
  return m[1] + (j ? p[0] : p[1]) + rest;
}

const words = (s) => (s.toLowerCase().match(/[가-힣]+|[a-z0-9+#-]+/g) || []).filter((w) => w.length > 1 && !STOP.has(w));
/** 괄호 바로 앞에서 이미 그 글의 이름을 말했는지: 제목·개념 이름·별칭과 낱말이 겹치는지로 판단 */
function named(before, names) {
  const seg = before.replace(/[*`]/g, '').split(/[\n;:]|\. |→|\)[,·]? /).pop().slice(-40);
  const near = words(seg).slice(-5);
  return names.some((n) => words(n).some((w) => near.some((x) => x.includes(w) || (x.length > 1 && w.includes(x)))));
}

/** docs: Map(ID → { title, names[] }) */
export function makeIdHider(docs) {
  const title = (id) => docs.get(id)?.title || '관련 글';
  const quote = (id) => `「${title(id)}」`;
  const line = (text) => {
    // 1) ID만 들어 있는 괄호: (ID) (→ ID) (ID, ID) (ID·ID)
    let s = text.replace(new RegExp(`(\\*{0,2})\\s?\\(\\s*(?:→\\s*)?((?:${DOC_ID.source})(?:\\s*[,·/]\\s*(?:${DOC_ID.source}))*)\\s*\\)`, 'g'), (m, bold, list, off, all) => {
      const ids = list.match(G);
      const before = all.slice(0, off);
      const left = ids.filter((id) => !named(before, docs.get(id)?.names || []));
      return left.length ? `${bold}(${left.map(quote).join(', ')})` : bold;
    });
    // 이름(ID, 덧붙임) → 이름(덧붙임)
    s = s.replace(new RegExp(`\\(\\s*(${DOC_ID.source})\\s*[,:]\\s*`, 'g'), (m, id, off, all) => (named(all.slice(0, off), docs.get(id)?.names || []) ? '(' : m));
    // 2) 그 밖의 자리: 제목으로 바꾸고 뒤 조사를 맞춘다
    let out = ''; let i = 0;
    for (const m of [...s.matchAll(G)]) {
      if (m.index < i) continue;
      const before = s.slice(0, m.index);
      const id = m[0];
      let end = m.index + id.length;
      // "제목, ID)" · "제목 ID": 이름이 바로 앞에 있으면 ID만 지운다
      const lead = before.match(/[,·:]?\s*$/)[0];
      if (/^\s*[),]/.test(s.slice(end)) && /\([^()]*$/.test(before) && named(before.slice(before.lastIndexOf('(') + 1), docs.get(id)?.names || [])) {
        out += s.slice(i, m.index - lead.length); i = end; continue;
      }
      out += s.slice(i, m.index) + quote(id);
      const tail = s.slice(end, end + 8);
      const fixed = fixJosa(title(id), tail);
      if (fixed !== tail) { out += fixed; end += tail.length; }
      i = end;
    }
    return out + s.slice(i);
  };
  return (text) => (typeof text === 'string' && DOC_ID.test(text) ? text.split('\n').map(line).join('\n') : text);
}

/** 화면으로 나가는 데이터 전체에 적용. 값 전체가 ID(또는 문항 ID)인 문자열은 연결용 데이터이므로 그대로 둔다 */
export function hideIdsDeep(v, hide) {
  if (typeof v === 'string') return new RegExp(`^${DOC_ID.source}(#e?\\d+)?$`).test(v) ? v : hide(v);
  if (Array.isArray(v)) return v.map((x) => hideIdsDeep(x, hide));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /^(id|url|qid|qids|html|summaryHtml|summaryText)$/.test(k) ? x : hideIdsDeep(x, hide)]));
  return v;
}

/** 콘텐츠에서 ID → 제목 표를 만든다(아직 없는 예정 글은 개념 이름) */
export function docTitles({ graph, articles }) {
  const con = new Map(graph.concepts.map((c) => [c.id, c]));
  const docs = new Map();
  for (const c of graph.concepts) if (c.planned_article) docs.set(c.planned_article, { title: c.title_ko, names: [c.title_ko, c.title_en, ...(c.aliases || [])].filter(Boolean) });
  for (const { meta } of articles) {
    if (!meta?.id) continue;
    const c = con.get(meta.concept);
    docs.set(meta.id, { title: meta.track === 'trends' || !c ? meta.title : c.title_ko, names: [meta.title, meta.title_en, c?.title_ko, c?.title_en, ...(c?.aliases || [])].filter(Boolean) });
  }
  return docs;
}
