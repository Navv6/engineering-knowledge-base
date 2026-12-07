// 피드백 전용 아티팩트(ADR-006). 학습은 GitHub Pages에서 하고, 이 페이지는 30초 설명을 받아
// Claude(sample 기능)로 학습 목표·핵심 요약에 비추어 피드백한다. 기록은 기존 전체판과 같은 db 문서
// (data/users/<id>/ekb)에 저장하므로 기존 학습 기록이 그대로 유지된다.
import { createStore } from './store.js';
import { feedbackPrompt, feedbackError, EXPLAIN_MIN, EXPLAIN_MAX } from './feedback-prompt.js';

const FB = JSON.parse(document.getElementById('fb-data').textContent);
const BY_ID = Object.fromEntries(FB.articles.map((a) => [a.id, a]));
const TRACK_KO = { foundations: 'Foundations', engineering: 'Engineering', trends: '기술 동향' };
const fbMain = document.getElementById('fb-main');
const fbEsc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fbStore = createStore();
let fbToken = 0;
let fbDirty = false; // 현재 화면에서 사용자가 입력했는지(원격 기록 도착 시 덮어쓰지 않기 위해)
let samplePromise = null;
const getSample = () => (samplePromise ||= (window.claude?.use ? window.claude.use('sample').catch(() => null) : Promise.resolve(null)));

document.getElementById('fb-pages').href = FB.links.pages;

function fbProg(id) {
  return fbStore.state.progress[id] || null;
}
function fbSet(id, patch) {
  fbStore.update((s) => {
    const cur = s.progress[id] || { status: 'unread', bookmarked: false, notes: '', last_read_at: null, review_due_at: null };
    s.progress[id] = { ...cur, ...patch, updated_at: new Date().toISOString() };
  });
}

function viewList(q = '') {
  const needle = q.trim().toLowerCase();
  const hits = FB.articles.filter((a) => !needle || a.title.toLowerCase().includes(needle) || a.id.toLowerCase().includes(needle));
  const groups = Object.keys(TRACK_KO).map((t) => [t, hits.filter((a) => a.track === t)]).filter(([, xs]) => xs.length);
  const item = (a) => {
    const p = fbProg(a.id);
    const mark = p?.feedback ? '<span class="fb-mark">피드백 받음</span>' : p?.explanation ? '<span class="fb-mark">작성 중</span>' : '';
    return `<li><a href="#fb-${fbEsc(a.id)}"><span>${fbEsc(a.title)} <span class="fb-id">${fbEsc(a.id)}</span></span>${mark}</a></li>`;
  };
  return groups.length
    ? groups.map(([t, xs]) => `<h2 class="fb-group">${TRACK_KO[t]} · ${xs.length}</h2><ul class="fb-list">${xs.map(item).join('')}</ul>`).join('')
    : '<p class="muted">찾는 설명집이 없습니다.</p>';
}

function renderList() {
  fbMain.innerHTML = `<h1>어떤 설명집을 설명해 볼까요?</h1>
    <p class="muted">설명집 ${FB.articles.length}편. 학습 페이지의 각 설명집 아래 "피드백 페이지에서 받기"를 누르면 바로 이 페이지의 해당 설명집으로 옵니다.</p>
    <label for="fb-q" class="muted small">설명집 찾기</label>
    <input id="fb-q" class="fb-search" type="search" placeholder="제목 또는 ID" autocomplete="off">
    <div id="fb-results">${viewList()}</div>`;
  const qi = document.getElementById('fb-q');
  qi.addEventListener('input', () => { document.getElementById('fb-results').innerHTML = viewList(qi.value); });
}

function renderArticle(id) {
  const a = BY_ID[id];
  if (!a) { fbMain.innerHTML = `<h1>설명집을 찾을 수 없습니다</h1><p><a href="#list">목록으로</a></p>`; return; }
  const p = fbProg(id);
  fbMain.innerHTML = `<p class="small"><a href="#list">← 목록</a></p>
    <h1>${fbEsc(a.title)}</h1>
    <p class="muted small"><span class="fb-id">${fbEsc(a.id)}</span> · <a href="${fbEsc(FB.links.pages)}#a-${fbEsc(a.id)}" target="_blank" rel="noopener noreferrer">학습 페이지에서 읽기 ↗</a></p>
    <h2>학습 목표</h2>
    <ul class="fb-obj">${a.objectives.map((o) => `<li>${fbEsc(o)}</li>`).join('')}</ul>
    <details><summary class="small">핵심 요약(피드백 근거)</summary><p class="fb-sum">${fbEsc(a.summaryText)}</p></details>
    <h2><label for="fb-text">30초 설명</label></h2>
    <p class="muted small">면접관에게 30초 안에 설명한다고 생각하고 자기 말로 쓰세요. 학습 목표를 다 덮었는지가 기준입니다(${EXPLAIN_MIN}자 이상).</p>
    <textarea id="fb-text" rows="6" maxlength="${EXPLAIN_MAX}"></textarea>
    <div class="row"><button type="button" class="btn" id="fb-go" disabled>Claude에게 피드백 받기</button><span class="muted small" id="fb-state" aria-live="polite"></span></div>
    <div id="fb-out" class="feedback" aria-live="polite" hidden></div>`;
  const ta = document.getElementById('fb-text'), btn = document.getElementById('fb-go');
  const st = document.getElementById('fb-state'), out = document.getElementById('fb-out');
  ta.value = p?.explanation || '';
  const showFb = (fb) => { if (!fb) return; out.hidden = false; out.textContent = fb.text; st.textContent = `마지막 피드백 ${new Date(fb.at).toLocaleString('ko-KR')}`; };
  showFb(p?.feedback);
  let t;
  ta.addEventListener('input', () => { fbDirty = true; clearTimeout(t); t = setTimeout(() => fbSet(id, { explanation: ta.value.slice(0, EXPLAIN_MAX) }), 600); });
  const tok = fbToken;
  getSample().then((sample) => {
    if (tok !== fbToken) return;
    if (!sample) {
      st.textContent = '이 화면에서는 Claude 호출을 쓸 수 없습니다. Claude 아티팩트로 열었을 때만 피드백을 받을 수 있습니다.';
      return;
    }
    btn.disabled = false;
    btn.addEventListener('click', async () => {
      const text = ta.value.trim();
      if (text.length < EXPLAIN_MIN) { st.textContent = `${EXPLAIN_MIN}자 이상 써야 피드백할 수 있습니다.`; return; }
      fbSet(id, { explanation: text.slice(0, EXPLAIN_MAX) });
      btn.disabled = true; st.textContent = '피드백을 받는 중…'; out.hidden = false; out.textContent = '';
      try {
        const res = await sample(feedbackPrompt(a, text), { onText: ({ text: tx }) => { out.textContent = tx; }, cache: false });
        const fb = { text: res.text, at: new Date().toISOString() };
        fbSet(id, { feedback: fb });
        if (tok === fbToken) showFb(fb);
      } catch (e) {
        out.textContent = ''; out.hidden = true;
        st.textContent = feedbackError(e);
        if (e?.code === 'not_granted') { btn.hidden = true; return; }
      }
      btn.disabled = false;
    });
  });
}

function fbRoute() {
  fbToken++; fbDirty = false;
  const m = location.hash.match(/^#fb-([A-Z]{2,6}-[A-Z]{2,6}-\d{3})$/);
  if (m) renderArticle(m[1]); else renderList();
  fbMain.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function fbBadge() {
  const el = document.getElementById('fb-store');
  el.textContent = { cloud: '계정 저장소', local: '이 브라우저에만 저장', memory: '저장 안 됨' }[fbStore.mode] || fbStore.mode;
}

window.addEventListener('hashchange', fbRoute);
fbBadge();
fbRoute();
fbStore.connectRemote().then(({ replaced }) => {
  fbBadge();
  if (replaced && !fbDirty) fbRoute(); // 원격 기록이 더 최신이면 다시 그린다. 이미 입력 중이면 입력을 지키고 그대로 둔다
});
