// 배너 제목·설명의 줄바꿈: 화면이 아무 데서나 끊지 않도록 줄을 의미대로 먼저 나누고, 글자 크기를 가장 긴 줄에 맞춘다.
const WJ = '\u2060', ZW = '\u200b';

/** 글자 폭 어림(한글 1em 기준) */
export function units(s) {
  let n = 0;
  for (const ch of s) n += /[ㄱ-ㆎ가-힣]/.test(ch) ? 0.9 : /[A-Z0-9Σ&]/.test(ch) ? 0.66 : /[a-z]/.test(ch) ? 0.56 : 0.32;
  return n;
}

/** 쌍점 뒤나 끝의 긴 괄호는 작은 부제로 뗀다 */
function splitSub(title) {
  const c = title.indexOf(': ');
  if (c > 0) return [title.slice(0, c), title.slice(c + 2), ': '];
  const m = /^(.+?)\(([^()]+)\)$/.exec(title);
  if (m && units(title) > 14) return [m[1], m[2], ' '];
  return [title, '', ''];
}

/** 두 줄로 나눌 자리: 긴 줄이 가장 짧아지게 하되, '~와·과·,' 뒤를 반기고 '및' 뒤와 한 단어만 남는 것을 피한다 */
function twoLines(text) {
  const w = text.split(' ');
  let best = null;
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(' '), b = w.slice(i).join(' ');
    let cost = Math.max(units(a), units(b));
    if (/([와과]|,)$/.test(w[i - 1])) cost -= 1.5;
    if (w[i - 1] === '및') cost += 4;
    if (units(b) < 2.5 || units(a) < 2.5) cost += 3;
    if (!best || cost < best.cost) best = { cost, lines: [a, b] };
  }
  return best ? best.lines : [text];
}

/** 제목 → { lines: 한두 줄, sub: 부제, sep: 화면 읽기용 구분, em: 가장 긴 줄의 폭 } */
export function headline(title, one = 11.6) {
  const [main, sub, sep] = splitSub(title);
  const lines = units(main) <= one ? [main] : twoLines(main);
  return { lines, sub, sep, em: Math.max(...lines.map(units)) };
}

/** 설명 글: 가운뎃점은 앞말에 붙이고 그 뒤에서만 끊는다. 괄호는 앞뒤 말(조사)과 떨어지지 않게 한다 */
export const softWrap = (s) => s
  .replace(/·/g, `${WJ}·${ZW}`)
  .replace(/(\S)\(/g, `$1${WJ}(`)
  .replace(/\)(?=[가-힣])/g, `)${WJ}`);
