// سيرفر تجربة محلي: بيشغّل public/_worker.js الحقيقي على dist/، وجوجل متحاكي محليًا
// (مفتاح RSA في الذاكرة بيوقّع الـID token، ومفيش أي اتصال بـGoogle).
// التشغيل: node build.mjs && node --no-warnings tools/auth/serve.mjs   ← http://localhost:8788
// ده ملف تجربة بس — مش بينشر ومش بيتحط في dist.

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

process.removeAllListeners('warning');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const dist = path.join(root, 'dist');
const port = Number(process.env.PORT || 8788);

const { DatabaseSync } = await import('node:sqlite');

class Statement {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new Statement(this.db, this.sql, args); }
  async first() { const row = this.db.prepare(this.sql).get(...this.args); return row === undefined ? null : row; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args), success: true }; }
  async run() { return { success: true, meta: this.db.prepare(this.sql).run(...this.args) }; }
}

const raw = new DatabaseSync(':memory:');
raw.exec(fs.readFileSync(path.join(root, 'worker', 'schema.sql'), 'utf8'));
const db = { raw, prepare: (sql) => new Statement(raw, sql) };

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const KID = 'dev-key';
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: KID, alg: 'RS256', use: 'sig' };

const CLIENT_ID = 'dev-client-id.apps.googleusercontent.com';
const CLIENT_SECRET = 'dev-client-secret';
const SITE_PASS = process.env.SITE_PASS || 'dev-pass';
const ORIGIN = `http://localhost:${port}`;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const ASSETS = {
  async fetch(request) {
    const url = new URL(typeof request === 'string' ? request : request.url);
    const clean = decodeURIComponent(url.pathname);
    const base = path.join(dist, clean);
    if (!base.startsWith(dist)) return new Response('forbidden', { status: 403 });
    const candidates = clean.endsWith('/') ? [path.join(base, 'index.html')] : [base, `${base}.html`, path.join(base, 'index.html')];
    for (const candidate of candidates) {
      try {
        const info = await fsp.stat(candidate);
        if (info.isFile()) {
          return new Response(await fsp.readFile(candidate), {
            status: 200,
            headers: { 'content-type': TYPES[path.extname(candidate)] || 'application/octet-stream' },
          });
        }
      } catch (error) { /* جرّب اللي بعده */ }
    }
    try {
      return new Response(await fsp.readFile(path.join(dist, '404.html')), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
    } catch (error) {
      return new Response('مش موجود', { status: 404 });
    }
  },
};

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url === 'https://oauth2.googleapis.com/token') {
    const cookie = String((init && init.headers && (init.headers.cookie || init.headers.Cookie)) || '');
    const nonce = readNonce(init);
    const claims = {
      iss: 'https://accounts.google.com',
      aud: CLIENT_ID,
      sub: 'dev-sub-1',
      email: process.env.DEV_EMAIL || 'dev@gmail.com',
      email_verified: true,
      name: process.env.DEV_NAME || 'قارئ تجريبي',
      picture: '',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
      nonce,
    };
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: KID, typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const signature = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), privateKey).toString('base64url');
    void cookie;
    return new Response(JSON.stringify({ id_token: `${header}.${payload}.${signature}` }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }
  if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
    return new Response(JSON.stringify({ keys: [jwk] }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (url.startsWith('https://comments.test')) {
    const parsed = new URL(url);
    const headers = {};
    new Headers(init && init.headers ? init.headers : {}).forEach((value, key) => { headers[key] = value; });
    const body = init && init.body ? init.body : undefined;
    return commentsWorker.fetch(new Request(`https://comments.test${parsed.pathname}${parsed.search}`, {
      method: (init && init.method) || 'GET',
      headers,
      body,
    }), { DB: db, SITE_KEY: COMMENTS_KEY, IP_SALT: 'dev-salt-0123456789abcdef' });
  }
  return realFetch(input, init);
};

// الـnonce بيتقرا من الكوكي اللي الـWorker حطها (state.verifier.nonce.next.sig)
let lastNonce = '';
function readNonce() { return lastNonce; }

const workerModule = await import(path.join(root, 'public', '_worker.js'));
const worker = workerModule.default;

const { default: commentsWorker } = await import(path.join(root, 'worker', 'src', 'index.js'));
const COMMENTS_KEY = 'dev-comments-key';

const env = {
  SITE_PASS,
  COMMENTS_API: 'https://comments.test',
  COMMENTS_KEY,
  GOOGLE_CLIENT_ID: CLIENT_ID,
  GOOGLE_CLIENT_SECRET: CLIENT_SECRET,
  ADMIN_EMAILS: process.env.ADMIN_EMAILS || 'dev@gmail.com',
  ASSETS,
  DB: db,
};

const MOCK_PAGE = (query) => `<!doctype html><html lang="ar-EG" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>جوجل (محاكاة)</title>
<style>body{font-family:system-ui,sans-serif;background:#fff;color:#202124;display:grid;place-items:center;min-height:100vh;margin:0}
.box{width:360px;border:1px solid #dadce0;border-radius:12px;padding:28px}
h1{font-size:18px;margin:0 0 6px}p{color:#5f6368;font-size:13px;margin:0 0 20px}
a{display:block;text-align:center;background:#1a73e8;color:#fff;text-decoration:none;border-radius:8px;padding:11px;font-size:14px}
.note{margin-top:16px;font-size:11px;color:#80868b}</style></head>
<body><div class="box"><h1>اختيار حساب</h1><p>محاكاة محلية لشاشة جوجل — مفيش أي اتصال بـGoogle.</p>
<a href="/auth/google/callback?code=dev-code&${query}">المتابعة بحساب ${process.env.DEV_EMAIL || 'dev@gmail.com'}</a>
<p class="note">ده سيرفر تجربة بس (tools/auth/serve.mjs).</p></div></body></html>`;

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, ORIGIN);

  // دخول سريع للتجربة البصرية بس (DEV_LOGIN=1) — بيعمل جلسة بنفس صيغة الـWorker
  if (process.env.DEV_LOGIN === '1' && url.pathname === '/dev/login') {
    const email = url.searchParams.get('email') || process.env.DEV_EMAIL || 'dev@gmail.com';
    const name = url.searchParams.get('name') || process.env.DEV_NAME || 'قارئ تجريبي';
    const next = url.searchParams.get('next') || '/';
    let row = raw.prepare('SELECT id FROM users WHERE google_sub = ?').get('dev-sub-1');
    if (!row) {
      raw.prepare('INSERT INTO users (google_sub, email, name, picture, role, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run('dev-sub-1', email, name, '', 'reader', new Date().toISOString(), new Date().toISOString());
      row = raw.prepare('SELECT id FROM users WHERE google_sub = ?').get('dev-sub-1');
    }
    const asAdmin = url.searchParams.get('as') === 'admin';
    const exp = Date.now() + 30 * 24 * 3600 * 1000;
    const payload = `${asAdmin ? 'pw' : row.id}.${exp}`;
    const sig = crypto.createHmac('sha256', SITE_PASS).update(payload).digest('base64url');
    response.writeHead(302, {
      location: next,
      'set-cookie': `__Host-abdonovel_session=${payload}.${sig}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`,
      'cache-control': 'no-store',
    });
    response.end();
    return;
  }

  // شاشة جوجل المحاكية
  if (url.pathname === '/mock-google') {
    const query = url.searchParams.toString();
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(MOCK_PAGE(query));
    return;
  }

  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;

  const headers = {};
  for (const [key, value] of Object.entries(request.headers)) {
    if (value !== undefined) headers[key] = Array.isArray(value) ? value.join(', ') : value;
  }

  let result;
  try {
    result = await worker.fetch(new Request(url.toString(), {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : body,
      redirect: 'manual',
    }), env);
  } catch (error) {
    console.error('worker error', error);
    response.writeHead(500).end('خطأ في السيرفر المحلي');
    return;
  }

  const out = {};
  result.headers.forEach((value, key) => { out[key] = value; });

  // تحويل جوجل الحقيقي بيتحوّل للشاشة المحاكية، والـnonce بيتسجل للـtoken endpoint
  if (result.status === 302 && out.location && out.location.startsWith('https://accounts.google.com/')) {
    const target = new URL(out.location);
    lastNonce = target.searchParams.get('nonce') || '';
    const setCookie = out['set-cookie'];
    if (setCookie) out['set-cookie'] = setCookie;
    out.location = `/mock-google?${target.search}`;
  }

  const buffer = Buffer.from(await result.arrayBuffer());
  response.writeHead(result.status, out);
  response.end(buffer);
});

server.listen(port, () => {
  console.log(`سيرفر التجربة شغال على ${ORIGIN} — كلمة السر: ${SITE_PASS}`);
});
