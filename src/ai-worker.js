// 피드백 Worker(Cloudflare Workers AI) 클라이언트(ADR-007). 키 없이 Worker 주소만 부른다.
// Worker 응답 형식: data: {"t":"…"} … data: {"done":true} | data: {"error":"…"}

const WORKER_OVERRIDE_KEY = 'ekb.feedback.worker_url'; // 배포 확인·테스트용 주소 덮어쓰기(https만)

/** 사용할 Worker 주소: localStorage 덮어쓰기 → 빌드 설정(content/feedback.json). 없으면 null */
export function feedbackWorkerUrl(configured) {
  let o = null;
  try { o = localStorage.getItem(WORKER_OVERRIDE_KEY); } catch { /* 저장소 차단 */ }
  const u = o || configured || '';
  return /^https:\/\/[\w.-]+(\/[\w./-]*)?$/.test(u) ? u.replace(/\/+$/, '') : null;
}

/** 조각 버퍼 → { texts, done, error, rest } */
export function parseWorkerSSE(buffer) {
  const lines = buffer.split(/\r?\n/);
  const rest = lines.pop();
  const texts = []; let done = false, error = null;
  for (const line of lines) {
    if (!line.startsWith('data:')) continue;
    let j; try { j = JSON.parse(line.slice(5).trim()); } catch { continue; }
    if (typeof j.t === 'string') texts.push(j.t);
    if (j.done) done = true;
    if (typeof j.error === 'string') error = j.error;
  }
  return { texts, done, error, rest };
}

class WorkerError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

/** a: { title, objectives, summaryText }. 반환 { text }. 실패 시 WorkerError(message는 사용자용 문구) */
export async function workerGenerate(base, a, text, { onText, signal } = {}) {
  let res;
  try {
    res = await fetch(`${base}/feedback`, {
      method: 'POST', signal, referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: a.title, objectives: a.objectives, summaryText: a.summaryText, text }),
    });
  } catch (e) { throw new WorkerError(e?.name === 'AbortError' ? '취소했습니다.' : '피드백 서버에 연결하지 못했습니다.', 'network'); }
  if (!res.ok) {
    let body = null; try { body = await res.json(); } catch { /* 본문 없음 */ }
    throw new WorkerError(body?.error || `피드백을 받지 못했습니다(${res.status}).`, `http_${res.status}`);
  }
  const reader = res.body.getReader(); const dec = new TextDecoder();
  let buf = '', out = '', err = null;
  for (;;) {
    const { value, done } = await reader.read();
    const r = parseWorkerSSE(buf + (done ? '\n' : dec.decode(value, { stream: true })));
    buf = r.rest; err = r.error || err;
    if (r.texts.length) { out += r.texts.join(''); onText?.(out); }
    if (done) break;
  }
  if (err) throw new WorkerError(err, 'stream');
  if (!out.trim()) throw new WorkerError('빈 응답을 받았습니다. 다시 시도하세요.', 'empty');
  return { text: out.trim() };
}
