// 학습 상태 저장소: 학습 노트 서버(Cloudflare Worker)에서는 /api/state(D1, 로그인 사용자별, ADR-008),
// 그 외(GitHub Pages)는 localStorage. 어느 경우든 localStorage에도 캐시한다. (아티팩트 저장소는 ADR-009에서 제거)
// 둘 다 실패하면 메모리에만 둔다(이번 방문 동안만 유지).

import { isDocId, isQuestionId } from './core.js';

const LS_KEY = 'ekb.state.v1';
export const DEFAULT_SETTINGS = {
  timezone: 'Asia/Seoul',
  cadence: 'daily',
  daily_foundation_count: 1,
  daily_engineering_count: 1,
  weekly_review_day: 1, // 월요일
  notification_mode: 'none',
  enabled: false, // 자동 생성 스케줄러는 미연동 → 기본 비활성
  selected_roles: ['fde', 'ai-app', 'ontology', 'ai-native'],
  reading_level: 1, // 설명집 기본 단계: 1 입문, 2 기본, 3 심화
};

export function emptyState() {
  return { v: 1, savedAt: null, progress: {}, evidence: [], manualPriority: {}, settings: { ...DEFAULT_SETTINGS }, readLog: [], cards: {} };
}

/** 가져오기·원격 데이터를 안전하게 정리(모르는 필드는 버림) */
export function sanitizeState(raw) {
  const s = emptyState();
  if (!raw || typeof raw !== 'object') return s;
  const okStatus = ['unread', 'reading', 'understood', 'review'];
  for (const [id, p] of Object.entries(raw.progress || {})) {
    if (!isDocId(id) || !p || typeof p !== 'object') continue;
    s.progress[id] = {
      status: okStatus.includes(p.status) ? p.status : 'unread',
      bookmarked: !!p.bookmarked,
      last_read_at: typeof p.last_read_at === 'string' ? p.last_read_at : null,
      notes: typeof p.notes === 'string' ? p.notes.slice(0, 5000) : '',
      review_due_at: typeof p.review_due_at === 'string' ? p.review_due_at : null,
      updated_at: typeof p.updated_at === 'string' ? p.updated_at : null,
      level: [1, 2, 3].includes(p.level) ? p.level : null,
      explanation: typeof p.explanation === 'string' ? p.explanation.slice(0, 2000) : '',
      feedback: p.feedback && typeof p.feedback.text === 'string' ? { text: p.feedback.text.slice(0, 4000), at: String(p.feedback.at || '') } : null,
    };
  }
  if (Array.isArray(raw.evidence)) {
    s.evidence = raw.evidence.filter((e) => e && typeof e.concept_id === 'string' && typeof e.dedup_key === 'string').slice(0, 2000).map((e) => ({
      id: String(e.id || ''), job_id: String(e.job_id || e.dedup_key), dedup_key: e.dedup_key, concept_id: e.concept_id,
      requirement_type: ['required', 'preferred', 'unknown'].includes(e.requirement_type) ? e.requirement_type : 'unknown',
      evidence_text: String(e.evidence_text || '').slice(0, 300), observed_at: String(e.observed_at || ''),
      company: String(e.company || '').slice(0, 100), title: String(e.title || '').slice(0, 150),
      url: /^https:\/\//.test(e.url || '') ? e.url : '', posting_status: e.posting_status === 'closed' ? 'closed' : 'active',
    }));
  }
  for (const [k, v] of Object.entries(raw.manualPriority || {})) if (typeof v === 'number' && v >= 0 && v <= 100) s.manualPriority[k] = v;
  const st = raw.settings || {};
  s.settings = { ...DEFAULT_SETTINGS };
  for (const k of Object.keys(DEFAULT_SETTINGS)) if (st[k] !== undefined && typeof st[k] === typeof DEFAULT_SETTINGS[k]) s.settings[k] = st[k];
  for (const [qid, c] of Object.entries(raw.cards || {})) {
    if (!isQuestionId(qid) || !c || typeof c !== 'object') continue;
    if (!['good', 'hard', 'again'].includes(c.last) || typeof c.due !== 'string') continue;
    s.cards[qid] = { box: Math.max(0, Math.min(4, Number(c.box) || 0)), reps: Number(c.reps) || 0, lapses: Number(c.lapses) || 0, last: c.last, due: c.due, graded_at: String(c.graded_at || '') };
  }
  if (Array.isArray(raw.readLog)) s.readLog = raw.readLog.filter((r) => r && r.id && r.at).slice(-300);
  s.savedAt = typeof raw.savedAt === 'string' ? raw.savedAt : null;
  return s;
}

const later = (a, b) => String(a || '') > String(b || '');
/** 두 기록을 합친다(파일에서 불러오기). 글·문항마다 더 최근 것을 고르고, 글로 쓴 것은 한쪽이 비었으면 남은 쪽을 살린다. 설정은 지금 것을 지킨다 */
export function mergeStates(cur, incoming) {
  const a = sanitizeState(cur), b = sanitizeState(incoming);
  const at = (p) => [p.updated_at, p.last_read_at].filter(Boolean).sort().pop() || '';
  for (const [id, p] of Object.entries(b.progress)) {
    const mine = a.progress[id];
    if (!mine) { a.progress[id] = p; continue; }
    const [win, lose] = later(at(p), at(mine)) ? [p, mine] : [mine, p];
    a.progress[id] = { ...win, notes: win.notes || lose.notes, explanation: win.explanation || lose.explanation, feedback: win.feedback || lose.feedback, bookmarked: win.bookmarked || lose.bookmarked };
  }
  for (const [q, c] of Object.entries(b.cards)) if (!a.cards[q] || later(c.graded_at, a.cards[q].graded_at)) a.cards[q] = c;
  const seen = new Set();
  a.readLog = [...a.readLog, ...b.readLog].filter((r) => { const k = `${r.id}|${r.at}`; if (seen.has(k)) return false; seen.add(k); return true; }).sort((x, y) => String(x.at).localeCompare(String(y.at))).slice(-300);
  if (!a.evidence.length) a.evidence = b.evidence;
  a.manualPriority = { ...b.manualPriority, ...a.manualPriority };
  return a;
}

function lsGet() { try { const t = localStorage.getItem(LS_KEY); return t ? JSON.parse(t) : null; } catch { return null; } }
function lsSet(v) { try { localStorage.setItem(LS_KEY, JSON.stringify(v)); return true; } catch { return false; } }

export function createStore(onChange) {
  let state = sanitizeState(lsGet());
  let mode = lsSet(state) ? 'local' : 'memory';
  let docRef = null;
  let delayMs = 700; // 연속 입력을 한 번의 쓰기로 묶는 지연(서버는 쓰기 횟수를 줄이려고 더 길게)
  let syncError = null;
  let writing = false, pending = false, timer = null;
  const listeners = new Set(onChange ? [onChange] : []);
  const emit = () => listeners.forEach((f) => f(state, mode));

  async function flushRemote(opts) {
    clearTimeout(timer); timer = null;
    if (!docRef) return;
    if (writing) { pending = true; return; }
    writing = true;
    try {
      await docRef.set(JSON.parse(JSON.stringify(state)), opts);
      if (syncError) { syncError = null; emit(); }
    } catch (e) {
      console.warn('[ekb] 원격 저장 실패, 로컬에는 저장됨', e?.code || e);
      if (!syncError) { syncError = e?.code || 'error'; emit(); }
    }
    writing = false;
    if (pending) { pending = false; flushRemote(); }
  }

  /** 원격 문서(docRef: { get, set })에 연결: 더 최신인 쪽을 채택하고 모드를 바꾼다 */
  async function adopt(ref, nextMode) {
    const snap = await Promise.race([ref.get(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))]);
    const remote = snap.exists ? sanitizeState(snap.data()) : null;
    let replaced = false;
    if (remote && (!state.savedAt || (remote.savedAt && remote.savedAt > state.savedAt))) {
      state = remote; lsSet(state); replaced = true;
    }
    docRef = ref; mode = nextMode;
    // 이 기기 기록이 더 새로우면 올린다. 실패해도 연결은 유지한다(다음 편집 때 재시도).
    if (!replaced && state.savedAt) await flushRemote();
    emit();
    return { mode, replaced };
  }

  const api = {
    get state() { return state; },
    get mode() { return mode; },
    /** 마지막 원격 저장 실패 코드(성공하면 null) */
    get syncError() { return syncError; },
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
    /** 상태를 변경하고 저장. mutate는 state 초안을 직접 수정한다. */
    update(mutate) {
      mutate(state);
      state.savedAt = new Date().toISOString();
      if (!lsSet(state) && mode === 'local') mode = 'memory';
      clearTimeout(timer);
      timer = setTimeout(flushRemote, delayMs);
      emit();
    },
    replace(next) { api.update((s) => { Object.assign(s, sanitizeState(next)); }); },
    /** 기다리던 원격 저장을 바로 보낸다(페이지를 떠날 때). */
    flush() { if (timer) flushRemote({ keepalive: true }); },
    /**
     * 원격 저장소에 연결한다. 실패해도 로컬 모드로 계속 동작.
     *  server(감지 결과 Promise)가 학습 노트 서버를 가리키면 serverDoc()(/api/state)
     */
    async connectRemote({ server = null, serverDoc = null } = {}) {
      if (server && serverDoc) {
        try {
          const info = await server;
          if (!info?.ok || !info.storage) return { mode, replaced: false };
          delayMs = 2500;
          return await adopt(serverDoc(), 'server');
        } catch (e) {
          console.warn('[ekb] 서버 저장소 연결 실패, 로컬 저장으로 계속', e?.code || e?.message || e);
          docRef = null;
        }
      }
      return { mode, replaced: false };
    },
  };
  return api;
}
