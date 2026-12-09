// 학습 노트 서버(Cloudflare Worker, ADR-008) 감지. 같은 주소의 api/me가 JSON으로 답하면 서버에서 열린 것이다.
// GitHub Pages·로컬 파일·아티팩트에서는 404(HTML)나 네트워크 오류가 나므로 { ok: false }로 끝나고 기존처럼 동작한다.

let serverPromise = null;

/** 현재 페이지 기준 API 주소(사이트 루트가 /가 아니어도 맞게 상대 경로로 만든다) */
export function apiUrl(path) {
  return new URL(`api/${path}`, location.href).toString();
}

/** → { ok: true, email, storage, feedback, model } | { ok: false, status, reason?, error? } (한 번만 확인하고 재사용) */
export function detectServer({ timeoutMs = 5000 } = {}) {
  if (serverPromise) return serverPromise;
  serverPromise = (async () => {
    if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return { ok: false, status: 0 };
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetch(apiUrl('me'), { credentials: 'same-origin', signal: ctl.signal, headers: { accept: 'application/json' } });
      if (!(r.headers.get('content-type') || '').includes('application/json')) return { ok: false, status: r.status };
      const body = await r.json().catch(() => ({}));
      return r.ok ? { ok: true, ...body } : { ok: false, status: r.status, reason: body.reason, error: body.error };
    } catch {
      return { ok: false, status: 0 }; // Access 세션 만료 시 로그인 페이지로 넘어가며 실패할 수 있다(새로고침하면 다시 로그인)
    } finally { clearTimeout(timer); }
  })();
  return serverPromise;
}

/** store.js의 원격 문서 인터페이스({ get, set })를 서버 /api/state로 구현 */
export function serverStateDoc() {
  const url = apiUrl('state');
  const fail = async (r) => { const e = new Error(`HTTP ${r.status}`); e.code = r.status; throw e; };
  return {
    async get() {
      const r = await fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } });
      if (!r.ok) return fail(r);
      const b = await r.json();
      return { exists: !!b.data, data: () => b.data };
    },
    async set(v, { keepalive = false } = {}) {
      const body = JSON.stringify(v);
      // keepalive 요청은 본문 64 KB 제한이 있다. 큰 기록은 일반 요청으로 보낸다.
      const r = await fetch(url, { method: 'PUT', credentials: 'same-origin', keepalive: keepalive && body.length < 60000, headers: { 'content-type': 'application/json' }, body });
      if (!r.ok) return fail(r);
    },
  };
}
