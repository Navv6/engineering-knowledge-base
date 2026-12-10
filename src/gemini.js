// Gemini API 피드백 클라이언트(ADR-006). 브라우저가 Google API를 직접 호출한다(BYOK).
// - API 키는 학습 기록과 다른 localStorage 키(GEMINI_LS_KEY)에만 둔다. 내보내기·아티팩트 db·저장소에 들어가지 않는다.
// - SDK 없이 REST(streamGenerateContent, SSE)만 쓴다: 새 의존성·CDN 없음.
// - 순수 함수(geminiRequest, parseGeminiSSE, geminiErrorMessage)는 Node 단위 테스트 대상.

const GEMINI_LS_KEY = 'ekb.gemini.v1';
export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
// 모델 이름은 자주 바뀌므로 설정에서 바꿀 수 있다. 기본값은 사용자 지정(2026-12-09) gemini-4-hydrogen.
// 실측: 스트리밍 200·약 29초(생각 토큰 약 4천). 빠른 대안은 gemini-3.5-flash(약 9~13초). ADR-006
export const GEMINI_DEFAULT_MODEL = 'gemini-4-hydrogen';
const MODEL_RE = /^[a-z0-9][a-z0-9.-]{1,63}$/;

export function loadGeminiConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(GEMINI_LS_KEY) || 'null');
    if (!raw || typeof raw.key !== 'string' || !raw.key) return null;
    return { key: raw.key, model: MODEL_RE.test(raw.model || '') ? raw.model : GEMINI_DEFAULT_MODEL };
  } catch { return null; }
}
/** 저장 성공 여부를 돌려준다(저장소 차단 시 false). */
export function saveGeminiConfig({ key, model }) {
  const k = String(key || '').trim();
  const m = String(model || '').trim() || GEMINI_DEFAULT_MODEL;
  if (!k) throw new Error('API 키를 입력하세요.');
  if (/\s/.test(k) || k.length > 200) throw new Error('API 키 형식이 올바르지 않습니다.');
  if (!MODEL_RE.test(m)) throw new Error('모델 이름 형식이 올바르지 않습니다(예: gemini-4-hydrogen).');
  try { localStorage.setItem(GEMINI_LS_KEY, JSON.stringify({ key: k, model: m })); return true; } catch { return false; }
}
export function clearGeminiConfig() { try { localStorage.removeItem(GEMINI_LS_KEY); } catch { /* 무시 */ } }

/** fetch에 넘길 { url, init }. 키는 URL이 아니라 헤더로 보낸다(주소 기록·리퍼러에 남지 않게). */
export function geminiRequest({ key, model }, prompt) {
  return {
    url: `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    init: {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3 } }),
      referrerPolicy: 'no-referrer',
    },
  };
}

/** SSE 본문 조각을 받아 완성된 data: 줄의 텍스트를 뽑는다. { texts, rest, blocked } */
export function parseGeminiSSE(buffer) {
  const lines = buffer.split(/\r?\n/);
  const rest = lines.pop();
  const texts = [];
  let blocked = null;
  for (const line of lines) {
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    let j; try { j = JSON.parse(payload); } catch { continue; }
    if (j.promptFeedback?.blockReason) blocked = j.promptFeedback.blockReason;
    for (const c of j.candidates || []) {
      for (const p of c.content?.parts || []) if (typeof p.text === 'string' && !p.thought) texts.push(p.text);
      if (c.finishReason && ['SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(c.finishReason)) blocked = c.finishReason;
    }
  }
  return { texts, rest, blocked };
}

/** HTTP 상태·Google 오류 본문 → 사용자에게 보일 한국어 문구 */
export function geminiErrorMessage(status, body) {
  const reason = body?.error?.details?.find?.((d) => d.reason)?.reason || body?.error?.status || '';
  if (status === 400 && /API_KEY_INVALID/.test(reason + JSON.stringify(body || ''))) return 'API 키가 올바르지 않습니다. 학습 설정에서 키를 확인하세요.';
  if (status === 400) return '요청이 거부되었습니다(400). 모델 이름이나 키를 확인하세요.';
  if (status === 401 || status === 403) return 'API 키에 이 모델을 쓸 권한이 없습니다(키 제한 설정 또는 지역 확인).';
  if (status === 404) return '이 키로 쓸 수 없는 모델입니다. 학습 설정에서 모델 이름을 바꾸세요(예: gemini-3.5-flash).';
  if (status === 429) return '무료 사용량 한도에 닿았습니다. 잠시 뒤 다시 시도하세요.';
  if (status === 503) return '모델이 혼잡합니다(503). 잠시 뒤 다시 시도하거나 학습 설정에서 다른 모델로 바꾸세요.';
  if (status >= 500) return 'Gemini 서버 오류입니다. 잠시 뒤 다시 시도하세요.';
  return `피드백을 받지 못했습니다(${status || '네트워크'}).`;
}

class GeminiError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

/** 스트리밍 호출. onText(누적 텍스트). 반환 { text }. 실패 시 GeminiError(message는 사용자용 문구). */
// 503(혼잡)은 일시적인 경우가 많다(2026-12-09 실측). 응답을 받기 전에만 이 간격으로 다시 시도한다.
export const GEMINI_RETRY_MS = [1500, 4000];
const sleep = (ms, signal) => new Promise((resolve) => { const t = setTimeout(resolve, ms); signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true }); });

export async function geminiGenerate(cfg, prompt, { onText, signal, retryMs = GEMINI_RETRY_MS } = {}) {
  const { url, init } = geminiRequest(cfg, prompt);
  let res;
  for (let attempt = 0; ; attempt++) {
    try { res = await fetch(url, { ...init, signal }); }
    catch (e) { throw new GeminiError(e?.name === 'AbortError' ? '취소했습니다.' : '네트워크 오류로 Gemini에 연결하지 못했습니다.', 'network'); }
    if (res.status !== 503 || attempt >= retryMs.length || signal?.aborted) break;
    await sleep(retryMs[attempt], signal);
  }
  if (!res.ok) {
    let body = null; try { body = await res.json(); } catch { /* 본문 없음 */ }
    throw new GeminiError(geminiErrorMessage(res.status, body), `http_${res.status}`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', text = '', blocked = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const r = parseGeminiSSE(buf + dec.decode(value, { stream: true }));
    buf = r.rest; blocked = r.blocked || blocked;
    if (r.texts.length) { text += r.texts.join(''); onText?.(text); }
  }
  const tail = parseGeminiSSE(`${buf}\n`);
  blocked = tail.blocked || blocked;
  if (tail.texts.length) { text += tail.texts.join(''); onText?.(text); }
  if (!text.trim()) throw new GeminiError(blocked ? `응답이 안전 정책으로 차단되었습니다(${blocked}).` : '빈 응답을 받았습니다. 다시 시도하세요.', 'empty');
  return { text: text.trim() };
}
