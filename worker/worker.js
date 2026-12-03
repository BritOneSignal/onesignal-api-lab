// OneSignal API Lab proxy — a Cloudflare Worker.
// The browser can't call some OneSignal endpoints directly (no CORS), so the site
// POSTs { method, url, headers, body } here and this Worker makes the real call.
// It only forwards to OneSignal, only answers your own site, and stores nothing.

const ALLOWED_TARGETS = ['https://api.onesignal.com', 'https://onesignal.com'];

function cors(origin, allowed) {
  return {
    'Access-Control-Allow-Origin': allowed ? origin : 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowedOrigins = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const allowed = allowedOrigins.includes(origin);
    const h = cors(origin, allowed);

    if (request.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers: h });
    if (!allowed) return json({ error: `Origin not allowed: ${origin || '(none)'}` }, 403, h);
    if (request.method !== 'POST') return json({ error: 'POST only' }, 405, h);

    let req;
    try { req = await request.json(); } catch { return json({ error: 'Body must be JSON' }, 400, h); }

    let target;
    try { target = new URL(req.url); } catch { return json({ error: 'Invalid URL' }, 400, h); }
    if (!ALLOWED_TARGETS.includes(target.origin)) return json({ error: `Only ${ALLOWED_TARGETS.join(', ')} can be called` }, 400, h);

    const method = String(req.method || 'GET').toUpperCase();
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers || {})) {
      if (!/^(host|origin|referer|cookie|content-length)$/i.test(k)) headers.set(k, String(v));
    }

    const started = Date.now();
    try {
      const r = await fetch(target, {
        method,
        headers,
        body: ['GET', 'HEAD'].includes(method) ? undefined : req.body || undefined,
      });
      const respHeaders = {};
      r.headers.forEach((v, k) => (respHeaders[k] = v));
      return json({ status: r.status, statusText: r.statusText, headers: respHeaders, setCookies: r.headers.getSetCookie ? r.headers.getSetCookie() : [], body: await r.text(), ms: Date.now() - started }, 200, h);
    } catch (e) {
      return json({ error: String(e.message || e), ms: Date.now() - started }, 502, h);
    }
  },
};
