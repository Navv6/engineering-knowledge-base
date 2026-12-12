// 학습 상태 저장소(src/store.js, 스키마·저장 키 'ekb.state.v1' 그대로)를 React에 연결한다.
import { useSyncExternalStore } from 'react';
import { createStore } from '../store.js';
import { detectServer, serverStateDoc } from '../server.js';
import { computePriorities } from '../core.js';
import { KB } from './data.js';

export const store = createStore();
// 상태 객체는 제자리에서 바뀌므로, 바뀔 때마다 올라가는 버전 번호로 다시 그린다
let version = 0;
store.subscribe(() => { version++; });
const subscribe = (f) => store.subscribe(f);
export function useStoreVersion() { return useSyncExternalStore(subscribe, () => version); }
export function useLearning() { useStoreVersion(); return store.state; }

// 학습 노트 서버(Cloudflare Worker, ADR-008) 감지
export const SERVER = detectServer();
let serverInfo = null;
const serverListeners = new Set();
SERVER.then((x) => { serverInfo = x; serverListeners.forEach((f) => f()); });
export function useServer() {
  return useSyncExternalStore((f) => { serverListeners.add(f); return () => serverListeners.delete(f); }, () => serverInfo);
}
export function connectRemote() {
  return store.connectRemote({ server: SERVER, serverDoc: serverStateDoc });
}

const EMPTY = { status: 'unread', bookmarked: false, notes: '', last_read_at: null, review_due_at: null };
export const prog = (id) => store.state.progress[id] || EMPTY;
export function setProgress(id, patch) {
  store.update((s) => {
    const cur = s.progress[id] || { ...EMPTY };
    s.progress[id] = { ...cur, ...patch, updated_at: new Date().toISOString() };
  });
}
export function statusByConcept() {
  const r = {};
  for (const c of KB.concepts) {
    const arts = KB.ART_BY_CONCEPT[c.id];
    if (!arts) continue;
    const sts = arts.map((a) => prog(a.id).status);
    r[c.id] = sts.includes('understood') ? 'understood' : sts.includes('review') ? 'review' : sts.includes('reading') ? 'reading' : 'unread';
  }
  return r;
}
export const priorities = () => computePriorities({ concepts: KB.concepts, relations: KB.relations, roles: KB.roles, selectedRoles: store.state.settings.selected_roles, statusByConcept: statusByConcept(), evidence: store.state.evidence, manual: store.state.manualPriority });
