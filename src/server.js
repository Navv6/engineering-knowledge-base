// 학습 노트 서버(Cloudflare Worker, ADR-008) 감지. 같은 주소의 api/me가 JSON으로 답하면 로그인된 상태다.
// - 학습 내용(페이지)은 공개, /api/*만 Cloudflare Access 로그인으로 보호한다.
// - 로그인 전에는 Access가 api/me를 로그인 페이지로 돌려보낸다(redirect) → { ok: false, login: true }로 "로그인" 버튼을 보인다.
// - GitHub Pages·로컬 파일·아티팩트에서는 404(HTML)나 네트워크 오류 → { ok: false }로 끝나고 이 브라우저 저장으로 동작한다.

let serverPromise = null;

/** 현재 페이지 기준 API 주소(사이트 루트가 /가 아니어도 맞게 상대 경로로 만든다) */
export function apiUrl(path) {
  return new URL(`api/${path}`, location.href).toString();
}

/** 로그인 페이지로 가는 주소. 로그인 후 지금 보던 화면으로 돌아온다. */
export function loginUrl() {
  const u = new URL(apiUrl('login'));
  u.searchParams.set('next', `${location.pathname}${location.search}${location.hash}`);
  return u.toString();
}
/** Access 로그아웃(세션 쿠키 삭제) */
export function logoutUrl() { return new URL('/cdn-cgi/access/logout', location.href).toString(); }

/** Access가 로그인 페이지로 보내는 응답(fetch redirect: 'manual'이면 opaqueredirect로 보인다) */
const isLoginRedirect = (r) => r.type === 'opaqueredirect' || (r.status >= 300 && r.status < 400);

/** → { ok: true, email, storage, feedback, model, dailyLimit, usedToday } | { ok: false, status, login?, reason?, error? } (한 번만 확인하고 재사용) */
export function detectServer({ timeoutMs = 5000 } = {}) {
  if (serverPromise) return serverPromise;
  serverPromise = (async () => {
    if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return { ok: false, status: 0 };
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetch(apiUrl('me'), { credentials: 'same-origin', redirect: 'manual', signal: ctl.signal, headers: { accept: 'application/json' } });
      if (isLoginRedirect(r)) return { ok: false, status: r.status, login: true, reason: 'login' };
      if (!(r.headers.get('content-type') || '').includes('application/json')) return { ok: false, status: r.status };
      const body = await r.json().catch(() => ({}));
      return r.ok ? { ok: true, ...body } : { ok: false, status: r.status, reason: body.reason, error: body.error, login: body.reason === 'login' };
    } catch {
      return { ok: false, status: 0 };
    } finally { clearTimeout(timer); }
  })();
  return serverPromise;
}

/** store.js의 원격 문서 인터페이스({ get, set })를 서버 /api/state로 구현 */
export function serverStateDoc() {
  const url = apiUrl('state');
  const fail = async (r) => { const e = new Error(isLoginRedirect(r) ? '로그인 만료' : `HTTP ${r.status}`); e.code = isLoginRedirect(r) ? 'login' : r.status; throw e; };
  return {
    async get() {
      const r = await fetch(url, { credentials: 'same-origin', redirect: 'manual', headers: { accept: 'application/json' } });
      if (!r.ok) return fail(r);
      const b = await r.json();
      return { exists: !!b.data, data: () => b.data };
    },
    async set(v, { keepalive = false } = {}) {
      const body = JSON.stringify(v);
      // keepalive 요청은 본문 64 KB 제한이 있다. 큰 기록은 일반 요청으로 보낸다.
      const r = await fetch(url, { method: 'PUT', credentials: 'same-origin', redirect: 'manual', keepalive: keepalive && body.length < 60000, headers: { 'content-type': 'application/json' }, body });
      if (!r.ok) return fail(r);
    },
  };
}
