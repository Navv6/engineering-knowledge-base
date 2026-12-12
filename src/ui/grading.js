// 이해 확인 문항(details.qa)에 '스스로 채점' 막대를 붙인다. 본문 HTML 안에 들어가므로 DOM을 직접 다룬다.
import { gradeCard, GRADE_KO } from '../core.js';
import { store } from './store-hook.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDue = (iso) => { const d = Math.round((Date.parse(iso) - Date.now()) / 86400000); return d <= 0 ? '오늘' : `${d}일 뒤`; };

export function gradeBar(qid) {
  const c = (store.state.cards || {})[qid];
  return `<div class="grade" data-qid="${esc(qid)}" role="group" aria-label="스스로 채점"><span class="muted small">스스로 채점</span>${['good', 'hard', 'again'].map((g) => `<button type="button" class="btn small ghost g-${g} ${c?.last === g ? 'on' : ''}" data-g="${g}" aria-pressed="${c?.last === g}">${GRADE_KO[g]}</button>`).join('')}<span class="muted small grade-state">${c ? `다음 복습 ${fmtDue(c.due)} · ${c.reps}회 풀이` : ''}</span></div>`;
}

/** root 안의 details.qa에 채점 막대를 붙인다. qidOf(details, index) → qid. 반환값은 정리 함수. */
export function attachGrades(root, qidOf, onGraded) {
  if (!root) return () => {};
  root.querySelectorAll('details.qa').forEach((d, i) => {
    const qid = qidOf(d, i);
    if (!qid || d.querySelector('.grade')) return;
    d.insertAdjacentHTML('beforeend', gradeBar(qid));
  });
  const onClick = (e) => {
    const b = e.target.closest('.grade button[data-g]');
    if (!b || !root.contains(b)) return;
    const bar = b.closest('.grade'); const qid = bar.dataset.qid;
    store.update((s) => { s.cards ||= {}; s.cards[qid] = gradeCard(s.cards[qid], b.dataset.g); });
    bar.outerHTML = gradeBar(qid);
    root.querySelector(`.grade[data-qid="${CSS.escape(qid)}"] button[data-g="${b.dataset.g}"]`)?.focus();
    onGraded?.(qid);
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
