// OneSignal API Lab — local server.
// Serves the UI, the OpenAPI spec, your saved keys, and proxies requests to
// the OneSignal API (a browser can't call api.onesignal.com directly because of CORS).
// Binds to 127.0.0.1 only, so nothing here is reachable from other machines.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 4321;
const ROOT = __dirname;
const SPEC_FILE = path.join(ROOT, 'openapi.json');
const CONFIG_FILE = path.join(ROOT, 'config.json');
const DEFAULT_DOCS_SPEC = path.join(
  process.env.HOME || '',
  'Documents/_Dev_Projects/Other/mintlify-docs/openapi.json'
);

// Only these hosts can be called through the proxy.
const ALLOWED_BASES = ['https://api.onesignal.com', 'https://onesignal.com'];

const DEFAULT_CONFIG = {
  apps: {}, // { [appId]: { name, appApiKey } }
  activeAppId: '',
  orgApiKey: '',
  organizationId: '',
  baseUrl: 'https://api.onesignal.com',
  docsSpecPath: DEFAULT_DOCS_SPEC,
};

function readConfig() {
  try {
    return { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

function writeConfig(cfg) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function proxy(req, res) {
  const { method, url, headers, body } = JSON.parse(await readBody(req));
  let target;
  try {
    target = new URL(url);
  } catch {
    return send(res, 400, { error: 'Invalid URL' });
  }
  if (!ALLOWED_BASES.some((b) => target.origin === new URL(b).origin)) {
    return send(res, 400, { error: `Proxy only calls ${ALLOWED_BASES.join(', ')}` });
  }
  const started = Date.now();
  try {
    const r = await fetch(target, {
      method,
      headers,
      body: ['GET', 'HEAD'].includes(method) ? undefined : body || undefined,
    });
    const text = await r.text();
    const respHeaders = {};
    r.headers.forEach((v, k) => (respHeaders[k] = v));
    send(res, 200, {
      status: r.status,
      statusText: r.statusText,
      headers: respHeaders,
      setCookies: r.headers.getSetCookie ? r.headers.getSetCookie() : [],
      body: text,
      ms: Date.now() - started,
    });
  } catch (e) {
    send(res, 502, { error: String(e.cause?.message || e.message), ms: Date.now() - started });
  }
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (u.pathname === '/' || u.pathname === '/index.html') {
      return send(res, 200, fs.readFileSync(path.join(ROOT, 'index.html')), 'text/html; charset=utf-8');
    }
    if (u.pathname === '/api/spec' && req.method === 'GET') {
      return send(res, 200, fs.readFileSync(SPEC_FILE));
    }
    if (u.pathname === '/api/spec/sync' && req.method === 'POST') {
      const src = readConfig().docsSpecPath;
      if (!fs.existsSync(src)) return send(res, 404, { error: `Not found: ${src}` });
      JSON.parse(fs.readFileSync(src, 'utf8')); // validate before overwriting
      fs.copyFileSync(src, SPEC_FILE);
      return send(res, 200, { ok: true, from: src });
    }
    if (u.pathname === '/api/config' && req.method === 'GET') {
      return send(res, 200, readConfig());
    }
    if (u.pathname === '/api/config' && req.method === 'POST') {
      const cfg = JSON.parse(await readBody(req));
      writeConfig(cfg);
      return send(res, 200, { ok: true });
    }
    if (u.pathname === '/api/send' && req.method === 'POST') {
      return proxy(req, res);
    }
    send(res, 404, { error: 'Not found' });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`OneSignal API Lab running at http://localhost:${PORT}`);
});
