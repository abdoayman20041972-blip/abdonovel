// اختبارات دخول جوجل والجلسة والمفضلة والإشراف — من غير أي مكتبات ومن غير مفاتيح جوجل حقيقية.
// بيشغّل كود الـWorker الحقيقي (public/_worker.js) على D1 محلي (node:sqlite)،
// وجوجل نفسه متحاكي: مفتاح RSA محلي بيوقّع الـID token، والـJWKS بتاعه هو اللي بيرجع من الشبكة.
//
// التشغيل من جذر الريبو:  node --no-warnings tools/auth/test.mjs

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

process.removeAllListeners('warning');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const { DatabaseSync } = await import('node:sqlite');

/* ---------- غلاف D1 فوق node:sqlite ---------- */

class Statement {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new Statement(this.db, this.sql, args); }
  async first() {
    const row = this.db.prepare(this.sql).get(...this.args);
    return row === undefined ? null : row;
  }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args), success: true }; }
  async run() { return { success: true, meta: this.db.prepare(this.sql).run(...this.args) }; }
}

function makeDb() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(fs.readFileSync(path.join(root, 'worker', 'schema.sql'), 'utf8'));
  return { raw, prepare: (sql) => new Statement(raw, sql) };
}

/* ---------- جوجل الوهمي ---------- */

const KID = 'test-key-1';
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: KID, alg: 'RS256', use: 'sig' };

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function signJwt(claims, { key = privateKey, kid = KID } = {}) {
  const header = b64url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const payload = b64url(JSON.stringify(claims));
  const signature = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), key).toString('base64url');
  return `${header}.${payload}.${signature}`;
}

const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
const CLIENT_SECRET = 'test-client-secret';

let tokenResponse = null;
let jwksResponse = null;

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url === 'https://oauth2.googleapis.com/token') {
    if (!tokenResponse) return new Response('{}', { status: 400 });
    return new Response(JSON.stringify(tokenResponse), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
    return new Response(JSON.stringify(jwksResponse || { keys: [jwk] }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (url.startsWith('https://comments.test')) {
    return realFetch(input, init);
  }
  throw new Error(`fetch غير متوقع في الاختبار: ${url}`);
};

/* ---------- بيئة الـWorker ---------- */

const workerUrl = path.join(root, 'public', '_worker.js');
const { default: worker } = await import(workerUrl);

const ASSETS = {
  async fetch(request) {
    const url = new URL(typeof request === 'string' ? request : request.url);
    if (url.pathname.startsWith('/assets/fonts/')) {
      return new Response(new Uint8Array([0, 1, 2, 3]), { status: 200, headers: { 'content-type': 'font/woff2' } });
    }
    return new Response('<!doctype html><html><body>صفحة</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  },
};

function makeEnv(overrides = {}) {
  return {
    SITE_PASS: 'test-pass-123',
    GOOGLE_CLIENT_ID: CLIENT_ID,
    GOOGLE_CLIENT_SECRET: CLIENT_SECRET,
    ASSETS,
    DB: makeDb(),
    ...overrides,
  };
}

const ORIGIN = 'https://abdonovel.pages.dev';

async function call(env, pathname, { method = 'GET', headers = {}, body } = {}) {
  const url = pathname.startsWith('http') ? pathname : ORIGIN + pathname;
  return worker.fetch(new Request(url, { method, headers, body, redirect: 'manual' }), env);
}

function cookieOf(response, name) {
  const raw = response.headers.getSetCookie ? response.headers.getSetCookie() : [response.headers.get('set-cookie')].filter(Boolean);
  for (const line of raw) {
    if (line && line.startsWith(`${name}=`)) return line;
  }
  return '';
}

function cookiePair(setCookieLine) {
  return setCookieLine.split(';')[0];
}

/* ---------- أدوات التحقق ---------- */

let passed = 0;
const failures = [];
function check(name, ok, extra) {
  if (ok) { passed += 1; return; }
  failures.push(name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400)));
}

const nowSec = () => Math.floor(Date.now() / 1000);

function claimsFor(overrides = {}) {
  return {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    sub: 'google-sub-1',
    email: 'reader@gmail.com',
    email_verified: true,
    name: 'قارئ تجريبي',
    picture: 'https://lh3.googleusercontent.com/x.png',
    iat: nowSec(),
    exp: nowSec() + 3600,
    nonce: 'NONCE',
    ...overrides,
  };
}

// بيبدأ الفلو ويطلع الـcookie + الـstate + الـnonce من رد /auth/google/start
async function begin(env, next = '/') {
  const response = await call(env, `/auth/google/start?next=${encodeURIComponent(next)}`);
  const cookie = cookieOf(response, '__Host-abdonovel_oauth');
  const location = new URL(response.headers.get('location'));
  const state = location.searchParams.get('state');
  const nonce = location.searchParams.get('nonce');
  const payload = cookiePair(cookie).split('=')[1];
  const parts = payload.split('.');
  return { response, location, state, nonce, cookie: cookiePair(cookie), verifier: parts[1], parts };
}

async function completeFlow(env, { claims = {}, next = '/', tamper } = {}) {
  const start = await begin(env, next);
  const idToken = signJwt(claimsFor({ nonce: start.nonce, ...claims }));
  tokenResponse = { id_token: idToken, access_token: 'x', expires_in: 3600, token_type: 'Bearer' };
  const state = tamper === 'state' ? 'wrong-state' : start.state;
  const response = await call(env, `/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`, {
    headers: { cookie: start.cookie },
  });
  return { start, response };
}

/* ---------- الاختبارات ---------- */

// 1) الزائر بيقرأ عادي
{
  const env = makeEnv();
  const page = await call(env, '/');
  check('زائر: الصفحة الرئيسية 200', page.status === 200, page.status);

  const me = await call(env, '/api/me');
  const body = await me.json();
  check('زائر: /api/me بيرد signedIn=false', me.status === 200 && body.signedIn === false, body);

  const fav = await call(env, '/api/favorites');
  check('زائر: المفضلة 401', fav.status === 401, fav.status);

  const adminPage = await call(env, '/admin/');
  check('زائر: /admin/ 302 للدخول', adminPage.status === 302 && adminPage.headers.get('location').startsWith('/login?next='), adminPage.headers.get('location'));
  const adminApi = await call(env, '/api/admin/comments?filter=all');
  check('زائر: /api/admin 403', adminApi.status === 403, adminApi.status);
  const chapter = await call(env, '/novel/cleaver-of-sin/1333/');
  check('زائر: صفحة فصل 200', chapter.status === 200, chapter.status);

  const post = await call(env, '/api/comments', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({ novel: 'x', chapter: '1', body: 'hi' }),
  });
  check('زائر: التعليق من غير حساب 401', post.status === 401, post.status);
}

// 2) /auth/google/start بيبني الطلب الصح
{
  const env = makeEnv();
  const start = await begin(env, '/novel/x/');
  const loc = start.location;
  check('start: 302', start.response.status === 302, start.response.status);
  check('start: بيروح على accounts.google.com', loc.origin === 'https://accounts.google.com', loc.origin);
  check('start: client_id صح', loc.searchParams.get('client_id') === CLIENT_ID);
  check('start: redirect_uri من الـorigin', loc.searchParams.get('redirect_uri') === `${ORIGIN}/auth/google/callback`, loc.searchParams.get('redirect_uri'));
  check('start: scope مقتصر على الهوية', loc.searchParams.get('scope') === 'openid email profile', loc.searchParams.get('scope'));
  check('start: PKCE S256', loc.searchParams.get('code_challenge_method') === 'S256' && (loc.searchParams.get('code_challenge') || '').length > 20);
  check('start: state موجود', (loc.searchParams.get('state') || '').length >= 20);
  check('start: nonce موجود', (loc.searchParams.get('nonce') || '').length >= 20);
  check('start: كوكي مؤقتة HttpOnly+Secure+__Host-', /__Host-abdonovel_oauth=/.test(start.cookie) && /HttpOnly/.test(start.response.headers.get('set-cookie')) && /Secure/.test(start.response.headers.get('set-cookie')));

  const local = await call(env, 'http://localhost:8788/auth/google/start');
  const localLoc = new URL(local.headers.get('location'));
  check('start: localhost 8788 بيشتغل بنفس الكود', localLoc.searchParams.get('redirect_uri') === 'http://localhost:8788/auth/google/callback', localLoc.searchParams.get('redirect_uri'));
}

// 3) فلو كامل ناجح
{
  const env = makeEnv();
  const { response } = await completeFlow(env, { next: '/novel/x/' });
  check('callback: 302 للصفحة المطلوبة', response.status === 302 && response.headers.get('location') === '/novel/x/', response.headers.get('location'));
  const session = cookieOf(response, '__Host-abdonovel_session');
  check('callback: كوكي الجلسة اتعملت', Boolean(session));
  check('callback: الكوكي __Host- + HttpOnly + Secure + SameSite', /__Host-abdonovel_session=/.test(session) && /HttpOnly/.test(session) && /Secure/.test(session) && /SameSite=Lax/.test(session));
  check('callback: الكوكي المؤقتة اتشالت', /__Host-abdonovel_oauth=;/.test(response.headers.get('set-cookie')));
  // هيدرين منفصلين مش واحد مدموج بفاصلة — المتصفح بيرفض المدموج
  const rawCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
  check('callback: كوكيين في هيدرين منفصلين', rawCookies.length === 2 && !/, __Host-/.test(rawCookies[0] || ''), rawCookies.length);

  const row = env.DB.raw.prepare('SELECT id, email, name, role FROM users WHERE google_sub = ?').get('google-sub-1');
  check('callback: المستخدم اتخزن في D1', Boolean(row) && row.email === 'reader@gmail.com', row);
  check('callback: الدور reader', row && row.role === 'reader', row && row.role);

  const me = await call(env, '/api/me', { headers: { cookie: cookiePair(session) } });
  const meBody = await me.json();
  check('/api/me بالجلسة: signedIn', meBody.signedIn === true && meBody.name === 'قارئ تجريبي', meBody);
}

// 4) جلسة مزوّرة / منتهية
{
  const env = makeEnv();
  const { response } = await completeFlow(env);
  const token = cookiePair(cookieOf(response, '__Host-abdonovel_session')).split('=')[1];
  const parts = token.split('.');

  const forged = `${Number(parts[0]) + 1}.${parts[1]}.${parts[2]}`;
  const forgedMe = await call(env, '/api/me', { headers: { cookie: `__Host-abdonovel_session=${forged}` } });
  check('جلسة بتوقيع مش مطابق للمعرّف: مرفوضة', (await forgedMe.json()).signedIn === false);

  const legacy = `${parts[1]}.${parts[2]}`;
  const legacyMe = await call(env, '/api/me', { headers: { cookie: `__Host-abdonovel_session=${legacy}` } });
  check('جلسة بالصيغة القديمة (من غير معرّف): مرفوضة', (await legacyMe.json()).signedIn === false);

  const expired = `${parts[0]}.${Date.now() - 1000}.${parts[2]}`;
  const expiredMe = await call(env, '/api/me', { headers: { cookie: `__Host-abdonovel_session=${expired}` } });
  check('جلسة منتهية: مرفوضة', (await expiredMe.json()).signedIn === false);
}

// 5) state مش مطابق
{
  const env = makeEnv();
  const { response } = await completeFlow(env, { tamper: 'state' });
  check('state غلط: تحويل لصفحة الدخول بخطأ', response.status === 302 && response.headers.get('location') === '/login?error=google_state', response.headers.get('location'));
  check('state غلط: مفيش جلسة', cookieOf(response, '__Host-abdonovel_session') === '');
  check('state غلط: مفيش مستخدم', env.DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0);
}

// 6) توقيع ID token غلط / ادعاءات غلط
{
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const cases = [
    ['توقيع بمفتاح تاني', { key: other }, {}],
    ['aud غلط', {}, { aud: 'someone-else.apps.googleusercontent.com' }],
    ['منتهي', {}, { exp: nowSec() - 3600 }],
    ['إيميل مش متأكد', {}, { email_verified: false }],
    ['iss غلط', {}, { iss: 'https://evil.example' }],
  ];
  for (const [name, signOptions, claimOverrides] of cases) {
    const env = makeEnv();
    const start = await begin(env);
    const idToken = signJwt(claimsFor({ nonce: start.nonce, ...claimOverrides }), signOptions);
    tokenResponse = { id_token: idToken };
    const response = await call(env, `/auth/google/callback?code=abc&state=${start.state}`, { headers: { cookie: start.cookie } });
    check(`ID token مرفوض: ${name}`, response.headers.get('location') === '/login?error=google_failed' && cookieOf(response, '__Host-abdonovel_session') === '', response.headers.get('location'));
    check(`ID token مرفوض: ${name} — مفيش مستخدم اتخزن`, env.DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0);
  }

  // nonce من جلسة تانية
  const env = makeEnv();
  const start = await begin(env);
  const idToken = signJwt(claimsFor({ nonce: 'nonce-من-مكان-تاني' }));
  tokenResponse = { id_token: idToken };
  const response = await call(env, `/auth/google/callback?code=abc&state=${start.state}`, { headers: { cookie: start.cookie } });
  check('ID token مرفوض: nonce مختلف', response.headers.get('location') === '/login?error=google_failed', response.headers.get('location'));
}

// 7) من غير مفاتيح: الموقع شغال والدخول بجوجل متعطّل بهدوء
{
  const env = makeEnv({ GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' });
  const page = await call(env, '/');
  check('من غير مفاتيح: الصفحات شغالة', page.status === 200, page.status);

  const start = await call(env, '/auth/google/start');
  check('من غير مفاتيح: /auth/google/start بيرد 503 برسالة', start.status === 503, start.status);
  const startText = await start.text();
  check('من غير مفاتيح: الرسالة عربية وواضحة', startText.includes('مش متظبط'));

  const login = await call(env, '/login');
  const loginHtml = await login.text();
  check('من غير مفاتيح: صفحة الدخول من غير زر جوجل', !loginHtml.includes('/auth/google/start'));
  check('من غير مفاتيح: صفحة الدخول شغالة (200)', login.status === 200);

  const pass = await call(env, '/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' },
    body: 'password=test-pass-123&next=%2F',
  });
  check('من غير مفاتيح: كلمة السر لسه شغالة', pass.status === 302 && cookieOf(pass, '__Host-abdonovel_session') !== '');
}

// 7.5) next المشفّر مرتين مبيوديش لموقع برّه
{
  const env = makeEnv();
  const attacks = ['/%2F%2Fevil.com', '/%252F%252Fevil.com', '/\\evil.com', '/%09/evil.com', '//evil.com'];
  for (const next of attacks) {
    const res = await call(env, '/login', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' },
      body: 'password=test-pass-123&next=' + encodeURIComponent(next),
    });
    const location = res.headers.get('location') || '';
    check(`next=${next} بيرجع لـ/`, res.status === 302 && location === '/', location);
  }
}

// 8) كلمة السر = أدمن
{
  const env = makeEnv();
  const pass = await call(env, '/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' },
    body: 'password=test-pass-123',
  });
  const cookie = cookiePair(cookieOf(pass, '__Host-abdonovel_session'));
  const me = await call(env, '/api/me', { headers: { cookie } });
  const body = await me.json();
  check('كلمة السر: الجلسة أدمن', body.signedIn === true && body.role === 'admin', body);

  const admin = await call(env, '/admin/', { headers: { cookie } });
  check('كلمة السر: /admin/ بيفتح', admin.status === 200, admin.status);

  const wrong = await call(env, '/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' },
    body: 'password=ghalat',
  });
  check('كلمة السر الغلط: 200 برسالة خطأ من غير كوكي', wrong.status === 200 && cookieOf(wrong, '__Host-abdonovel_session') === '');
}

// 9) CSRF: POST من غير إشارة same-origin مرفوض
{
  const env = makeEnv();
  const response = await call(env, '/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'password=test-pass-123',
  });
  check('POST من غير sec-fetch-site: 403', response.status === 403, response.status);
}

// 10) الأدمن = كلمة السر بس. حساب جوجل مايفتحش الإشراف بأي حال
{
  // حتى لو البريد في ADMIN_EMAILS (المتغير اتشال من الكود أصلًا) — الحساب قارئ
  const env = makeEnv({ ADMIN_EMAILS: 'owner@gmail.com,second@gmail.com' });
  const { response } = await completeFlow(env, { claims: { email: 'owner@gmail.com', sub: 'sub-owner', name: 'صاحب الموقع' } });
  const cookie = cookiePair(cookieOf(response, '__Host-abdonovel_session'));
  const me = await call(env, '/api/me', { headers: { cookie } });
  const meBody = await me.json();
  check('حساب جوجل: الدور reader دايمًا', meBody.role === 'reader', meBody);

  const adminPage = await call(env, '/admin/', { headers: { cookie } });
  check('حساب جوجل: /admin/ 403 مش لفة تحويل', adminPage.status === 403, adminPage.status);
  const adminPageText = await adminPage.text();
  check('حساب جوجل: /admin/ بتقول إنها للمسؤول بس', adminPageText.includes('للمسؤول بس'), adminPageText.slice(0, 80));
  const adminApi = await call(env, '/api/admin/comments?filter=all', { headers: { cookie } });
  check('حساب جوجل: /api/admin 403', adminApi.status === 403, adminApi.status);
  const adminPost = await call(env, '/api/admin/comments', {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({ id: 1, action: 'delete' }),
  });
  check('حساب جوجل: إجراء إشراف 403', adminPost.status === 403, adminPost.status);

  // وكلمة السر بتفتح
  const pass = await call(env, '/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' },
    body: 'password=test-pass-123',
  });
  const passCookie = cookiePair(cookieOf(pass, '__Host-abdonovel_session'));
  const passMe = await (await call(env, '/api/me', { headers: { cookie: passCookie } })).json();
  check('كلمة السر: الدور admin', passMe.role === 'admin', passMe);
  check('كلمة السر: /admin/ 200', (await call(env, '/admin/', { headers: { cookie: passCookie } })).status === 200);
}

// 11) المفضلة: إضافة/شيل/دمج أول دخول
{
  const env = makeEnv();
  const { response } = await completeFlow(env, { claims: { sub: 'sub-fav', email: 'fav@gmail.com' } });
  const cookie = cookiePair(cookieOf(response, '__Host-abdonovel_session'));

  const add = await call(env, '/api/favorites', {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({ slug: 'esm-el-rewaya', on: true }),
  });
  const addBody = await add.json();
  check('مفضلة: إضافة', addBody.ok === true && addBody.slugs.includes('esm-el-rewaya'), addBody);

  const sync = await call(env, '/api/favorites/sync', {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({ slugs: ['esm-el-rewaya', 'altartib', 'bad slug!'] }),
  });
  const syncBody = await sync.json();
  check('مفضلة: دمج أول دخول (اتحاد + رفض المدخل الغلط)', syncBody.slugs.length === 2 && syncBody.slugs.includes('altartib'), syncBody);

  const remove = await call(env, '/api/favorites', {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({ slug: 'altartib', on: false }),
  });
  const removeBody = await remove.json();
  check('مفضلة: شيل', removeBody.slugs.length === 1 && !removeBody.slugs.includes('altartib'), removeBody);

  const guestWrite = await call(env, '/api/favorites', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({ slug: 'x', on: true }),
  });
  check('مفضلة: زائر ماينفعش يكتب 401', guestWrite.status === 401, guestWrite.status);
}

// 12) التعليقات: الهوية بتيجي موقّعة من البروكسي، والـWorker بيتحقق منها
{
  const { default: commentsWorker } = await import(path.join(root, 'worker', 'src', 'index.js'));
  const db = makeDb();
  const env = { DB: db, SITE_KEY: 'site-key-test', IP_SALT: 'salt-0123456789abcdef' };

  const stamp = String(Date.now());
  const goodSig = crypto.createHmac('sha256', env.SITE_KEY).update(`7|قارئ|reader|${stamp}`).digest('base64url');
  const badSig = crypto.createHmac('sha256', 'wrong-key').update(`7|قارئ|reader|${stamp}`).digest('base64url');

  async function comment(sig, ip = '1.2.3.4') {
    return commentsWorker.fetch(new Request('https://comments.test/api/comments', {
      method: 'POST',
      headers: {
        'X-Site-Key': env.SITE_KEY,
        'X-Client-IP': ip,
        'content-type': 'application/json',
        'X-User-Id': '7',
        'X-User-Name': encodeURIComponent('قارئ'),
        'X-User-Role': 'reader',
        'X-User-Ts': stamp,
        'X-User-Sig': sig,
      },
      body: JSON.stringify({ novel: 'esm-el-rewaya', chapter: '1', name: 'قارئ', body: 'تعليق تجريبي' }),
    }), env);
  }

  const okResponse = await comment(goodSig);
  const okBody = await okResponse.json();
  check('تعليق بتوقيع صح: 201', okResponse.status === 201, okResponse.status);
  const stored = db.raw.prepare('SELECT user_id, author_name FROM comments WHERE id = ?').get(okBody.comment.id);
  check('تعليق بتوقيع صح: user_id اتخزن', stored && stored.user_id === 7, stored);

  const badResponse = await comment(badSig, '5.6.7.8');
  check('تعليق بتوقيع غلط: 401 مش تعليق مجهول', badResponse.status === 401, badResponse.status);
  const count = db.raw.prepare('SELECT COUNT(*) AS n FROM comments').get().n;
  check('تعليق بتوقيع غلط: مفيش صف اتكتب', count === 1, count);

  // الإشراف
  const adminSig = crypto.createHmac('sha256', env.SITE_KEY).update(`9|مسؤول|admin|${stamp}`).digest('base64url');
  const listResponse = await commentsWorker.fetch(new Request('https://comments.test/api/admin/comments?filter=all', {
    method: 'GET',
    headers: {
      'X-Site-Key': env.SITE_KEY,
      'X-Client-IP': '1.2.3.4',
      'X-User-Id': '9',
      'X-User-Name': encodeURIComponent('مسؤول'),
      'X-User-Role': 'admin',
      'X-User-Ts': stamp,
      'X-User-Sig': adminSig,
    },
  }), env);
  const listBody = await listResponse.json();
  check('إشراف: القايمة بترجع التعليقات', listResponse.status === 200 && (listBody.comments || []).length === 1, listBody);

  const hideResponse = await commentsWorker.fetch(new Request('https://comments.test/api/admin/comments', {
    method: 'POST',
    headers: {
      'X-Site-Key': env.SITE_KEY,
      'X-Client-IP': '1.2.3.4',
      'content-type': 'application/json',
      'X-User-Id': '9',
      'X-User-Name': encodeURIComponent('مسؤول'),
      'X-User-Role': 'admin',
      'X-User-Ts': stamp,
      'X-User-Sig': adminSig,
    },
    body: JSON.stringify({ id: okBody.comment.id, action: 'hide' }),
  }), env);
  check('إشراف: إخفاء تعليق', hideResponse.status === 200, hideResponse.status);
  const hidden = db.raw.prepare('SELECT status FROM comments WHERE id = ?').get(okBody.comment.id);
  check('إشراف: الحالة بقت hidden', hidden && hidden.status === 'hidden', hidden);

  const readerAdmin = await commentsWorker.fetch(new Request('https://comments.test/api/admin/comments?filter=all', {
    method: 'GET',
    headers: {
      'X-Site-Key': env.SITE_KEY,
      'X-Client-IP': '1.2.3.4',
      'X-User-Id': '7',
      'X-User-Name': encodeURIComponent('قارئ'),
      'X-User-Role': 'reader',
      'X-User-Ts': stamp,
      'X-User-Sig': goodSig,
    },
  }), env);
  check('إشراف: قارئ عادي مرفوض', readerAdmin.status === 403, readerAdmin.status);
}

// 12ب) سياسة الخصوصية عامة دايمًا
{
  const env = makeEnv({ PUBLIC_READING: 'off' });
  const privacy = await call(env, '/privacy');
  const html = await privacy.text();
  check('/privacy: 200 حتى والقفل راجع', privacy.status === 200, privacy.status);
  check('/privacy: فيها نص سياسة فعلي', html.includes('سياسة الخصوصية') && html.includes('جوجل'), html.slice(0, 80));
  check('/privacy: CSP مقفول', /default-src 'none'/.test(privacy.headers.get('content-security-policy') || ''));
}

// 12ج) جوجل رفضت الحساب (Testing / مش في قائمة التجربة)
{
  const env = makeEnv();
  const start = await begin(env);
  const response = await call(env, `/auth/google/callback?error=access_denied&state=${start.state}`, { headers: { cookie: start.cookie } });
  check('رفض جوجل: تحويل برسالة واضحة', response.headers.get('location') === '/login?error=google_unavailable', response.headers.get('location'));
  const page = await call(env, '/login?error=google_unavailable');
  const html = await page.text();
  check('رفض جوجل: الرسالة بتظهر في صفحة الدخول', html.includes('لسه مش متاح للكل'));
}

// 13) القفل القديم لو PUBLIC_READING=off
{
  const env = makeEnv({ PUBLIC_READING: 'off' });
  const page = await call(env, '/novel/x/');
  check('PUBLIC_READING=off: الزائر بيتحوّل للدخول', page.status === 302 && page.headers.get('location').startsWith('/login?next='), page.headers.get('location'));
  const assets = await call(env, '/assets/css/base.css');
  check('PUBLIC_READING=off: الستايل برضه ورا القفل', assets.status === 302, assets.status);
}

// 14) حدّ محاولات الدخول: الحجب لازم يوقف التخمين، مش يغيّر الرسالة بس
// (F-67) قبل الإصلاح: المحاولة الـ11 المحجوبة بكلمة السر الصح كانت بتدخل.
{
  const env = makeEnv();
  const form = { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' };
  const login = (password) => call(env, '/login', { method: 'POST', headers: form, body: 'password=' + encodeURIComponent(password) });
  const unlock = (password) => call(env, '/admin-unlock', { method: 'POST', headers: form, body: 'password=' + encodeURIComponent(password) });

  const statuses = [];
  for (let i = 0; i < 10; i += 1) statuses.push((await login('ghalat-' + i)).status);
  check('حدّ الدخول: أول 10 محاولات فاشلة بترجع 200', statuses.every((status) => status === 200), statuses);

  const eleventh = await login('ghalat-10');
  check('حدّ الدخول: المحاولة الـ11 بترجع 429', eleventh.status === 429, eleventh.status);

  const lucky = await login('test-pass-123');
  check('حدّ الدخول: كلمة السر الصح وهي محجوبة مابتدخلش',
    lucky.status === 429 && cookieOf(lucky, '__Host-abdonovel_session') === '', lucky.status);

  // /admin-unlock: نفس الباب ونفس كلمة السر، ولازم يكون عليه عدّاد برضه
  const unlockStatuses = [];
  for (let i = 0; i < 10; i += 1) unlockStatuses.push((await unlock('ghalat-' + i)).status);
  check('admin-unlock: أول 10 محاولات فاشلة بترجع 200', unlockStatuses.every((status) => status === 200), unlockStatuses);
  const unlockEleventh = await unlock('ghalat-10');
  check('admin-unlock: المحاولة الـ11 بترجع 429', unlockEleventh.status === 429, unlockEleventh.status);
  const unlockLucky = await unlock('test-pass-123');
  check('admin-unlock: كلمة السر الصح وهي محجوبة مابتدخلش',
    unlockLucky.status === 429 && cookieOf(unlockLucky, '__Host-abdonovel_session') === '', unlockLucky.status);
}

/* ---------- النتيجة ---------- */

console.log(`\nنجح: ${passed}`);
if (failures.length) {
  console.log(`فشل: ${failures.length}`);
  for (const failure of failures) console.log('  ✗ ' + failure);
  process.exit(1);
}
console.log('كل الاختبارات نجحت.');
