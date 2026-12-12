// 읽기 화면 목차 묶음. 화면(Article.jsx)과 검증(scripts/lib.mjs)이 같이 쓴다.
// 절 제목으로 성격을 판정하고, 묶음은 앞으로만 나아간다(뒤 절이 앞 묶음으로 돌아가지 않음).
export const TOC_GROUPS = [
  ['시작하며', /한눈에 보기|핵심 요약/],
  ['원리', /등장 배경|배경과 맥락|직관|정의|원리|무엇이 바뀌었나|확실한 것과 논쟁|자세히 보기|수식|기호/],
  ['실험과 풀이', /직접 해보기|계산|예제|시각화|가정|한계|오해/],
  ['실무와 복습', /비교|선택|실무|프로젝트|이해 확인|면접|연결|선행·후속|참고/],
];

/** toc: [{ text, ... }] → [{ label, items }] */
export function tocGroups(toc) {
  const out = [];
  let g = 0;
  for (const t of toc) {
    const k = TOC_GROUPS.findIndex(([, re], i) => i >= g && re.test(t.text));
    if (k >= 0) g = k;
    if (!out.length || out[out.length - 1].label !== TOC_GROUPS[g][0]) out.push({ label: TOC_GROUPS[g][0], items: [] });
    out[out.length - 1].items.push(t);
  }
  return out;
}

/** 어느 묶음에도 해당하지 않는 절 제목(앞 묶음에 그대로 붙는다). 검증 경고용 */
export const tocUnclassified = (titles) => titles.filter((t) => !TOC_GROUPS.some(([, re]) => re.test(t)));
