// قفل الموقع: صفحة دخول بتصميم الموقع + كوكي HttpOnly موقّع بـ HMAC.
// كلمة السر بتتقرأ من متغير البيئة SITE_PASS — مش في الكود.
// (SITE_USER لسه متسجل في إعدادات المشروع بس مش مستخدم: الدخول بكلمة سر واحدة.)

// بادئة __Host- بتخلي المتصفح يرفض أي كوكي بنفس الاسم جاي من دومين فرعي أو من غير Secure —
// يعني مفيش حد يقدر يزرع كوكي جلسة من subdomain أو من http. شرطها: Secure + Path=/ + مفيش Domain.
const COOKIE = '__Host-abdonovel_session';
const SESSION_SECONDS = 60 * 60 * 24 * 30; // 30 يوم

// كوكي مؤقتة بتعيش 10 دقايق بس، بين ما نروح لجوجل ونرجع. فيها state + PKCE verifier + nonce + المسار.
const OAUTH_COOKIE = '__Host-abdonovel_oauth';
const OAUTH_TTL_SECONDS = 600;

// جلسة كلمة السر (صاحب الموقع) معرّفها ثابت 'pw'، ومستخدمين جوجل معرّفهم رقم الصف في D1.
const PASSWORD_UID = 'pw';

const enc = new TextEncoder();

// رؤوس الأمان اللي لازم تكون على كل رد من الـWorker — الصفحات الديناميكية (الدخول/الإشعارات)
// والتحويلات (302) مش بتعدّي على _headers، فكانت بترجع من غير HSTS ومن غير Permissions-Policy.
const SECURITY_HEADERS = {
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'permissions-policy': 'geolocation=(), camera=(), microphone=()',
  'x-robots-tag': 'noindex, nofollow, noarchive, nosnippet',
};

function withSecurity(headers) {
  const out = new Headers(headers || {});
  Object.keys(SECURITY_HEADERS).forEach((key) => {
    if (!out.has(key)) out.set(key, SECURITY_HEADERS[key]);
  });
  return out;
}

/* ---------- أدوات ---------- */

function toBase64(bytes) {
  let text = '';
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 0x8000) {
    text += String.fromCharCode.apply(null, view.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

function toBase64Url(bytes) {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function timingSafeEqual(a, b) {
  const left = enc.encode(a);
  const right = enc.encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}

async function sign(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toBase64Url(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

function cookieHeader(value, maxAge, name = COOKIE) {
  // Secure دايمًا: بادئة __Host- بترفض الكوكي من غيرها، والموقع https أصلاً (http بيتحوّل 301)
  return [
    `${name}=${value}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ].join('; ');
}

function readCookie(header) {
  const out = {};
  header.split(';').forEach((part) => {
    const index = part.indexOf('=');
    if (index < 0) return;
    out[part.slice(0, index).trim()] = part.slice(index + 1).trim();
  });
  return out;
}

// الجلسة: `<المعرّف>.<وقت الانتهاء>.<التوقيع>` — التوقيع على الاتنين اللي قبلهم، فمفيش حد يقدر يغيّر
// المعرّف ويبقى أدمن. مفيش تخزين جلسات: تغيير SITE_PASS بيلغي كل الجلسات (زي ما كان).
async function readSession(request, secret) {
  const raw = readCookie(request.headers.get('Cookie') || '')[COOKIE];
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 3) return null;
  const [uid, exp, signature] = parts;
  if (!/^(pw|[0-9]{1,12})$/.test(uid)) return null;
  if (!/^\d+$/.test(exp)) return null;
  if (Number(exp) < Date.now()) return null;
  if (!timingSafeEqual(signature, await sign(secret, `${uid}.${exp}`))) return null;
  return { uid, exp: Number(exp) };
}

async function sessionToken(uid, secret) {
  const exp = Date.now() + SESSION_SECONDS * 1000;
  return { token: `${uid}.${exp}.${await sign(secret, `${uid}.${exp}`)}`, exp };
}

// المسار اللي هنرجعله بعد الدخول: لازم يكون مسار داخلي بس (ممنوع تحويل لموقع تاني)
function safeNext(raw) {
  if (!raw) return '/';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/';
  if (/[\s\\]/.test(raw)) return '/';
  // فك الترميز مرتين: /%2F%2Fevil.com أو /%252F%252Fevil.com لازم يترفضوا كمان
  let decoded = raw;
  for (let i = 0; i < 2; i += 1) {
    try { decoded = decodeURIComponent(decoded); } catch (error) { return '/'; }
    if (decoded.startsWith('//') || /[\s\\]/.test(decoded) || !decoded.startsWith('/')) return '/';
  }
  return raw;
}

/* ---------- الدخول بحساب جوجل (OAuth 2.0 + PKCE) ---------- */
// المسار: /auth/google/start ← جوجل ← /auth/google/callback. الـredirect URI بيتحسب من
// الـorigin بتاع الطلب نفسه، فيشتغل على الدومين وعلى localhost من غير قيمة ثابتة في الكود.
// مفيش refresh token ومفيش تخزين توكنات: بناخد الهوية من الـID token وبس.

const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

const LOGIN_ERRORS = {
  google_denied: 'الدخول بجوجل اتلغى. جرّب تاني أو ادخل بكلمة السر.',
  google_unavailable: 'الدخول بجوجل لسه مش متاح للكل — التطبيق لسه في مرحلة التجربة. ادخل بكلمة السر دلوقتي، أو اطلب من صاحب الموقع يضيف حسابك.',
  google_state: 'الجلسة المؤقتة بتاعة الدخول خلصت أو مش مطابقة. جرّب تاني.',
  google_failed: 'مش قادرين نتأكد من حساب جوجل دلوقتي. جرّب تاني.',
  google_off: 'الدخول بجوجل مش متظبط على السيرفر لسه.',
};

function googleEnabled(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function fromBase64Url(text) {
  const normal = String(text).replace(/-/g, '+').replace(/_/g, '/');
  const padded = normal + '='.repeat((4 - (normal.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function randomToken(bytes = 32) {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return toBase64Url(buffer);
}

async function sha256Base64Url(text) {
  return toBase64Url(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

function redirectUri(url) {
  return `${url.origin}/auth/google/callback`;
}

// الأدمن هو اللي داخل بكلمة السر وبس. حساب جوجل قارئ دايمًا، حتى لو بريده في أي قائمة.
// (ADMIN_EMAILS اتشال عن قصد: قائمة بريدات كانت هتخلي أي حساب جوجل ياخد إشراف.)
function isAdmin(user) {
  // صاحب الموقع: جلسة الباسورد، أو حساب جوجل اللي إيمهيله = ADMIN_EMAIL
  return Boolean(user) && (user.uid === PASSWORD_UID || user.role === 'admin');
}

// مفاتيح جوجل العامة بتتغير ببطء — بنكاشها في الذاكرة ساعة، وبنعيد الجلب مرة لو الـkid مش موجود.
let jwksCache = { keys: [], fetchedAt: 0 };

async function googleKeys(force) {
  const now = Date.now();
  if (!force && jwksCache.keys.length && now - jwksCache.fetchedAt < 3600000) return jwksCache.keys;
  const response = await fetch(GOOGLE_JWKS, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error('jwks_fetch_failed');
  const body = await response.json();
  const keys = Array.isArray(body.keys) ? body.keys : [];
  jwksCache = { keys, fetchedAt: now };
  return keys;
}

// التحقق الكامل من الـID token: التوقيع بمفتاح جوجل العام (RS256)، وبعدين المُدّعين.
async function verifyIdToken(idToken, { clientId, nonce }) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) return null;
  const [rawHeader, rawPayload, rawSignature] = parts;

  let header;
  let claims;
  try {
    header = JSON.parse(new TextDecoder().decode(fromBase64Url(rawHeader)));
    claims = JSON.parse(new TextDecoder().decode(fromBase64Url(rawPayload)));
  } catch (error) {
    return null;
  }
  if (!header || header.alg !== 'RS256' || !header.kid) return null;

  let keys = await googleKeys(false);
  let jwk = keys.find((key) => key.kid === header.kid);
  if (!jwk) {
    keys = await googleKeys(true);
    jwk = keys.find((key) => key.kid === header.kid);
  }
  if (!jwk) return null;

  const key = await crypto.subtle.importKey(
    'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'],
  );
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', key, fromBase64Url(rawSignature), enc.encode(`${rawHeader}.${rawPayload}`),
  );
  if (!valid) return null;

  const now = Math.floor(Date.now() / 1000);
  if (!GOOGLE_ISSUERS.includes(claims.iss)) return null;
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes(clientId)) return null;
  if (!Number.isFinite(claims.exp) || claims.exp < now - 60) return null;
  if (Number.isFinite(claims.iat) && claims.iat > now + 300) return null;
  if (nonce && claims.nonce !== nonce) return null;
  if (!claims.sub || !claims.email) return null;
  if (claims.email_verified !== true) return null;
  return claims;
}

function cleanName(value) {
  return String(value || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

async function startGoogle(env, url) {
  if (!googleEnabled(env)) {
    console.warn('auth: GOOGLE_CLIENT_ID مش متظبط — الدخول بجوجل متعطّل');
    return noticePage('الدخول بجوجل مش متظبط', 'ناقص GOOGLE_CLIENT_ID وGOOGLE_CLIENT_SECRET في إعدادات المشروع.', 503);
  }

  const state = randomToken(16);
  const verifier = randomToken(32);
  const nonce = randomToken(16);
  const next = safeNext(url.searchParams.get('next'));
  const payload = `${state}.${verifier}.${nonce}.${encodeURIComponent(next)}`;
  const signature = await sign(env.SITE_PASS, payload);

  const target = new URL(GOOGLE_AUTH);
  target.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
  target.searchParams.set('redirect_uri', redirectUri(url));
  target.searchParams.set('response_type', 'code');
  target.searchParams.set('scope', 'openid email profile');
  target.searchParams.set('state', state);
  target.searchParams.set('code_challenge', await sha256Base64Url(verifier));
  target.searchParams.set('code_challenge_method', 'S256');
  target.searchParams.set('nonce', nonce);
  target.searchParams.set('prompt', 'select_account');

  return new Response(null, {
    status: 302,
    headers: withSecurity({
      Location: target.toString(),
      'Set-Cookie': cookieHeader(`${payload}.${signature}`, OAUTH_TTL_SECONDS, OAUTH_COOKIE),
      'cache-control': 'no-store',
    }),
  });
}

async function upsertUser(env, claims) {
  const email = String(claims.email).trim().toLowerCase();
  const role = 'reader';
  const name = cleanName(claims.name) || email.split('@')[0];
  const picture = /^https:\/\//.test(String(claims.picture || '')) ? String(claims.picture) : '';
  const now = new Date().toISOString();

  return env.DB.prepare(
    `INSERT INTO users (google_sub, email, name, picture, role, created_at, last_login_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
     ON CONFLICT(google_sub) DO UPDATE SET
       email = ?2, name = ?3, picture = ?4, role = ?5, last_login_at = ?6
     RETURNING id, role`,
  ).bind(String(claims.sub), email, name, picture, role, now).first();
}

async function googleCallback(request, env, url) {
  const clearCookie = cookieHeader('', 0, OAUTH_COOKIE);
  const fail = (code) => new Response(null, {
    status: 302,
    headers: withSecurity({
      Location: `/login?error=${code}`,
      'Set-Cookie': clearCookie,
      'cache-control': 'no-store',
    }),
  });

  const googleError = url.searchParams.get('error');
  if (googleError) return fail(googleError === 'access_denied' ? 'google_unavailable' : 'google_denied');

  const code = url.searchParams.get('code') || '';
  const state = url.searchParams.get('state') || '';
  const raw = readCookie(request.headers.get('Cookie') || '')[OAUTH_COOKIE] || '';
  const parts = raw.split('.');
  if (!code || !state || parts.length < 5) return fail('google_state');

  const signature = parts[parts.length - 1];
  const payload = parts.slice(0, -1).join('.');
  if (!timingSafeEqual(signature, await sign(env.SITE_PASS, payload))) return fail('google_state');

  const [cookieState, verifier, nonce] = parts;
  if (!timingSafeEqual(state, cookieState)) return fail('google_state');
  const next = safeNext(decodeURIComponent(parts.slice(3, -1).join('.')));

  if (!googleEnabled(env)) return fail('google_off');
  if (!env.DB) return fail('google_off');

  let claims = null;
  try {
    const response = await fetch(GOOGLE_TOKEN, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri(url),
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }).toString(),
    });
    if (!response.ok) throw new Error(`token_${response.status}`);
    const tokens = await response.json();
    claims = await verifyIdToken(tokens.id_token, { clientId: env.GOOGLE_CLIENT_ID, nonce });
  } catch (error) {
    console.warn('auth: تبادل كود جوجل فشل', error && error.message ? error.message : 'unknown');
    return fail('google_failed');
  }
  if (!claims) return fail('google_failed');

  let user;
  try {
    user = await upsertUser(env, claims);
  } catch (error) {
    console.warn('auth: حفظ المستخدم فشل', error && error.message ? error.message : 'unknown');
    return fail('google_failed');
  }
  if (!user || !user.id) return fail('google_failed');

  const session = await sessionToken(String(user.id), env.SITE_PASS);
  const isOwnerEmail = String(claims.email || '').toLowerCase() === String(env.ADMIN_EMAIL || '').toLowerCase() && Boolean(env.ADMIN_EMAIL);
  // كوكي الجلسة وكوكي التنظيف لازم يكونوا **هيدرين منفصلين**: لو اتحطوا في مصفوفة
  // جوه Headers بيتجمعوا في هيدر واحد بفاصلة، والمتصفح بيرفض الاتنين — الجلسة بتضيع
  // والرد بيبان ناجح. (اتمسك في تجربة حقيقية: صف المستخدم اتعمل والكوكي ماوصلتش.)
  const target = isOwnerEmail ? `/admin-unlock?next=${encodeURIComponent(next)}` : next;
  const headers = withSecurity({ Location: target, 'cache-control': 'no-store' });
  headers.append('set-cookie', cookieHeader(session.token, SESSION_SECONDS));
  headers.append('set-cookie', clearCookie);
  return new Response(null, { status: 302, headers });
}

/* ---------- التحقق من مصدر طلبات الكتابة ---------- */
// أي POST (دخول أو تعليق) لازم ييجي من صفحات الموقع نفسه: Origin مطابق أو Sec-Fetch-Site: same-origin.
// SameSite=Lax بيمنع الكوكي في POST من موقع تاني، وده خط تاني فوقه.
function isSameOriginWrite(request, url) {
  const site = request.headers.get('sec-fetch-site');
  if (site !== 'same-origin') return false;   // مفيش إشارة موثوقة = مرفوض (مش بنعدّي بالافتراض)
  const origin = request.headers.get('origin');
  // مع referrer-policy: no-referrer المتصفح بيبعت Origin: null في POST من نفس الصفحة،
  // فبنعتمد على Sec-Fetch-Site في الحالة دي (اتأكد بتجربة كروم حقيقية).
  if (origin && origin !== 'null') {
    try { return new URL(origin).host === url.host; } catch (error) { return false; }
  }
  return true;
}

/* ---------- حدّ محاولات الدخول ---------- */
// كلمة السر واحدة للموقع كله، فالتخمين الآلي هو أخطر باب. العدّاد هنا في ذاكرة الـisolate:
// بيوقف الهجوم من نفس الـIP فورًا، ومش ضمانة مطلقة (Cloudflare ممكن تشغّل أكتر من isolate)
// بس بيقلل المحاولات من آلاف لـ10 كل 10 دقايق. المفتاح بصمة IP (مش الـIP نفسه).
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILS = 10;
const LOGIN_MAX_TRACKED = 2000;
const LOGIN_GLOBAL_MAX = 60;   // سقف كل الـisolate: بيمسك التوزيع على شبكات كتير
const loginFails = new Map();
const loginGlobal = { count: 0, first: Date.now(), until: 0 };

async function attemptKey(request, secret) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`${secret}:${ip}`));
  return toBase64Url(new Uint8Array(digest)).slice(0, 24);
}

function globalBlocked() {
  const now = Date.now();
  if (loginGlobal.until && loginGlobal.until > now) return Math.ceil((loginGlobal.until - now) / 1000);
  if (now - loginGlobal.first > LOGIN_WINDOW_MS) { loginGlobal.count = 0; loginGlobal.first = now; loginGlobal.until = 0; }
  return 0;
}

function loginBlocked(key) {
  const entry = loginFails.get(key);
  if (!entry) return 0;
  const now = Date.now();
  if (entry.until && entry.until > now) return Math.ceil((entry.until - now) / 1000);
  if (now - entry.first > LOGIN_WINDOW_MS) loginFails.delete(key);
  return 0;
}

function noteLoginFail(key) {
  const now = Date.now();
  const entry = loginFails.get(key) || { count: 0, first: now, until: 0 };
  if (now - entry.first > LOGIN_WINDOW_MS) { entry.count = 0; entry.first = now; entry.until = 0; }
  entry.count += 1;
  if (entry.count >= LOGIN_MAX_FAILS) entry.until = now + LOGIN_WINDOW_MS;
  loginFails.set(key, entry);
  // سقف عام + سطر لوج من غير أي بيانات شخصية (لا IP ولا كلمة سر)
  loginGlobal.count += 1;
  if (loginGlobal.count >= LOGIN_GLOBAL_MAX) loginGlobal.until = now + LOGIN_WINDOW_MS;
  if (entry.count === LOGIN_MAX_FAILS) console.warn('login: تم حجب محاولات متكررة (حد الـIP)');
  if (loginFails.size > LOGIN_MAX_TRACKED) {
    for (const [staleKey, stale] of loginFails) {
      if (now - stale.first > LOGIN_WINDOW_MS) loginFails.delete(staleKey);
      if (loginFails.size <= LOGIN_MAX_TRACKED) break;
    }
  }
}

/* ---------- الخطوط (بتتقرأ من ملفات الموقع نفسها، ومش متاحة من غير دخول) ---------- */

const fontCache = new Map();

async function assetDataUri(env, path, mime) {
  if (fontCache.has(path)) return fontCache.get(path);
  const response = await env.ASSETS.fetch(new Request(`https://assets.internal${path}`));
  if (!response.ok) return '';
  const uri = `data:${mime};base64,${toBase64(await response.arrayBuffer())}`;
  fontCache.set(path, uri);
  return uri;
}

async function fontDataUri(env, path) {
  if (fontCache.has(path)) return fontCache.get(path);
  const response = await env.ASSETS.fetch(new Request(`https://assets.internal${path}`));
  if (!response.ok) return '';
  const uri = `data:font/woff2;base64,${toBase64(await response.arrayBuffer())}`;
  fontCache.set(path, uri);
  return uri;
}

/* ---------- صفحة الدخول ---------- */

function loginCss(kufi, latin, _logo) {
  return `
@font-face{font-family:"Kufi";src:url(${kufi}) format("woff2");font-weight:400 700;font-display:swap}
@font-face{font-family:"Brand";src:url(${latin}) format("woff2");font-weight:400 700;font-display:swap;unicode-range:U+0020-007E}
:root{color-scheme:light;--paper:#f7f1e6;--surface:#fffdf8;--ink:#221e19;--ink-2:#5d5446;--ink-3:#8b8171;--line:#e3d8c5;--accent:#1f5fd0;--accent-ink:#fff;--danger:#a3361f;--danger-wash:#f7e4de}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--paper:#131110;--surface:#1d1916;--ink:#e9e1d3;--ink-2:#b3a794;--ink-3:#8a8071;--line:#302923;--accent:#749ce2;--accent-ink:#1a1210;--danger:#f0a08a;--danger-wash:#2b1a15;--input:#241f1b}}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;background:var(--paper);color:var(--ink);font-family:"Kufi",system-ui,sans-serif;line-height:1.7}
.card{width:100%;max-width:360px;background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:1.7rem 1.4rem;box-shadow:0 2px 4px rgba(0,0,0,.04),0 24px 48px -32px rgba(0,0,0,.45)}
.brand{display:block;font-family:"Brand",system-ui,sans-serif;font-weight:600;font-size:1.05rem;color:var(--ink);text-decoration:none;margin-bottom:1.5rem}
h1{font-size:1.3rem;margin:0 0 .4rem}
.sub{margin:0 0 1.3rem;color:var(--ink-2);font-size:.88rem}
.error{margin:0 0 1.1rem;padding:.7rem .85rem;border:1px solid var(--danger);border-radius:12px;background:var(--danger-wash);color:var(--danger);font-size:.82rem;line-height:1.6}
label{display:block;font-size:.82rem;color:var(--ink-2);margin-bottom:.45rem}
input[type=password]{width:100%;min-height:48px;padding:0 .9rem;border:1px solid var(--line);border-radius:12px;background:var(--input);color:var(--ink);font-family:inherit;font-size:1rem}
input[type=password]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
button{width:100%;min-height:48px;margin-top:.9rem;border:0;border-radius:12px;background:var(--accent);color:var(--accent-ink);font-family:inherit;font-size:.95rem;font-weight:700;cursor:pointer}
button:active{transform:translateY(1px)}
.hint{margin:1.15rem 0 0;color:var(--ink-3);font-size:.76rem;line-height:1.7}
.card{position:relative;z-index:1}
.gbtn{display:flex;align-items:center;justify-content:center;gap:.55rem;min-height:48px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);text-decoration:none;font-size:.92rem;font-weight:700}
.gbtn:active{transform:translateY(1px)}
.gbtn svg{width:18px;height:18px;flex:none}
.or{display:flex;align-items:center;gap:.6rem;margin:1rem 0 .2rem;color:var(--ink-3);font-size:.74rem}
.or::before,.or::after{content:"";flex:1;height:1px;background:var(--line)}
.card{text-align:center}
.hero-logo{display:block;width:96px;height:96px;margin:0 auto 1rem}
.brand{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;margin-bottom:1.1rem}
.brand__logo{width:22px;height:22px;display:block;flex:0 0 auto}
.brand__name{color:var(--accent);font-size:1.05rem}
`.trim();
}

async function loginPage(env, { error = '', next = '/', status = 200, retryAfter = 0 } = {}) {
  const [kufi, latin] = await Promise.all([
    fontDataUri(env, '/assets/fonts/kufi-regular.woff2'),
    fontDataUri(env, '/assets/fonts/latin.woff2'),
  ]);
  const logo = await assetDataUri(env, '/assets/favicon.svg', 'image/svg+xml');
  const css = loginCss(kufi, latin, logo);
  const hash = `'sha256-${toBase64(await crypto.subtle.digest('SHA-256', enc.encode(css)))}'`;
  const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23241d19'/%3E%3Cpath d='M32 14l9 18-9 18-9-18z' fill='%23e7d6b8'/%3E%3C/svg%3E";

  const google = googleEnabled(env);
  const nextAttr = next.replace(/"/g, '&quot;');
  const html = `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<title>دخول — FoxNovel</title>
<link rel="icon" href="${icon}">
<style>${css}</style>
</head>
<body>
<main class="card">
  ${logo ? `<img class="hero-logo" src="${logo}" alt="" width="96" height="96">` : ''}
  <a class="brand" href="/login"><span class="brand__name">FoxNovel</span></a>
  <h1>تسجيل دخول</h1>
  ${error ? `<p class="error" role="alert">${error}</p>` : ''}
  ${google ? `<a class="gbtn" href="/auth/google/start?next=${encodeURIComponent(next)}">
    <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-2.8-.4-4H24v7.6h12.1c-.2 2-1.5 5-4.4 7l6.7 5.2c4-3.7 6.7-9.1 6.7-15.8z"/><path fill="#34A853" d="M24 46c5.9 0 10.8-1.9 14.4-5.3l-6.7-5.2c-1.9 1.3-4.4 2.2-7.7 2.2-5.9 0-10.9-3.9-12.7-9.3l-7 5.4C7.9 41.1 15.3 46 24 46z"/><path fill="#FBBC05" d="M11.3 28.4c-.5-1.4-.7-2.9-.7-4.4s.3-3 .7-4.4l-7-5.4C2.8 17 2 20.4 2 24s.8 7 2.3 9.8l7-5.4z"/><path fill="#EA4335" d="M24 10.9c3.3 0 5.6 1.4 6.9 2.6l5.9-5.7C33.3 4.3 28.9 2 24 2 15.3 2 7.9 6.9 4.3 14.2l7 5.4c1.8-5.4 6.8-8.7 12.7-8.7z"/></svg>
    الدخول بحساب جوجل
  </a>
` : `<form method="post" action="/login">
    <input type="hidden" name="next" value="${nextAttr}">
    <label for="password">كلمة السر</label>
    <input id="password" name="password" type="password" required autofocus autocomplete="current-password" spellcheck="false" dir="ltr">
    <button type="submit">دخول</button>
  </form>
`}
</main>
</body>
</html>`;

  return new Response(html, {
    status,
    headers: withSecurity({
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      ...(retryAfter ? { 'retry-after': String(retryAfter) } : {}),
      'content-security-policy': `default-src 'none'; style-src ${hash}; font-src data:; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    }),
  });
}

// خطوة تانية للأدمن بس: بعد رجوع جوجل، لو الإيميل هو إيميل صاحب الموقع،
// بنطلب كلمة السر. غلط فيها = بيفضل قارئ عادي.
async function adminUnlockPage(env, { error = '', next = '/', status = 200 } = {}) {
  const [kufi, latin] = await Promise.all([
    fontDataUri(env, '/assets/fonts/kufi-regular.woff2'),
    fontDataUri(env, '/assets/fonts/latin.woff2'),
  ]);
  const logo = await assetDataUri(env, '/assets/favicon.svg', 'image/svg+xml');
  const css = loginCss(kufi, latin, logo);
  const hash = `'sha256-${toBase64(await crypto.subtle.digest('SHA-256', enc.encode(css)))}'`;
  const html = `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>خطوة الأدمن — FoxNovel</title>
<style>${css}</style></head>
<body><div class="wm" aria-hidden="true"></div>
<main class="card">
  <a class="brand" href="/">FoxNovel</a>
  <h1>خطوة الأدمن</h1>
  <p class="sub">انت داخل بحساب صاحب الموقع. اكتب كلمة السر عشان تبقى أدمن.</p>
  ${error ? `<p class="error" role="alert">${error}</p>` : ''}
  <form method="post" action="/admin-unlock">
    <input type="hidden" name="next" value="${next.replace(/"/g, '&quot;')}">
    <label for="password">كلمة السر</label>
    <input id="password" name="password" type="password" required autofocus autocomplete="current-password" spellcheck="false" dir="ltr">
    <button type="submit">يلا بينا</button>
  </form>
  <p class="hint">مش عايز؟ <a href="/">كمّل زي قارئ عادي</a>.</p>
</main></body></html>`;
  return new Response(html, {
    status,
    headers: withSecurity({
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': `default-src 'none'; style-src ${hash}; font-src data:; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    }),
  });
}

function noticePage(title, text, status) {
  const html = `<!doctype html><html lang="ar-EG" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f7f1e6;color:#221e19;
font-family:system-ui,"Noto Kufi Arabic",sans-serif;text-align:center;padding:2rem}
h1{font-size:1.25rem;margin:0 0 .6rem}p{margin:0;color:#5d5446;font-size:.92rem}</style></head>
<body><div><h1>${title}</h1><p>${text}</p></div></body></html>`;
  return new Response(html, {
    status,
    headers: withSecurity({
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    }),
  });
}

/* ---------- المستخدم الحالي + المفضلة ---------- */

function jsonOut(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: withSecurity({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    }),
  });
}

async function readJsonBody(request, maxBytes = 4096) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > maxBytes) return { error: 'too_large' };
  let raw;
  try {
    raw = await request.text();
  } catch (error) {
    return { error: 'bad_body' };
  }
  if (raw.length > maxBytes) return { error: 'too_large' };
  try {
    const parsed = JSON.parse(raw || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { error: 'bad_body' };
    return { data: parsed };
  } catch (error) {
    return { error: 'bad_body' };
  }
}

// بيرجّع { uid, name, role } أو null. مستخدم جوجل بيتأكد من صفّه في D1 (عشان الحذف/الحجب يشتغل
// فورًا حتى لو الكوكي لسه معاه).
async function currentUser(env, session) {
  if (!session) return null;
  if (session.uid === PASSWORD_UID) return { uid: PASSWORD_UID, name: 'صاحب الموقع', email: String(env.ADMIN_EMAIL || ''), role: 'admin' };
  if (!env.DB) return null;
  const id = Number(session.uid);
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = await env.DB.prepare('SELECT id, name, email, role FROM users WHERE id = ?1').bind(id).first();
  if (!row) return null;
  const ownerEmail = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  const isOwner = Boolean(ownerEmail) && String(row.email || '').trim().toLowerCase() === ownerEmail;
  return {
    uid: String(row.id),
    name: cleanName(row.name) || String(row.email || '').split('@')[0],
    email: String(row.email || ''),
    // F-68: صاحب الموقع مش بياخد admin من الإيميل لوحده. الإيميل بيعمل حاجة واحدة:
    // إنه يتحوّل على /admin-unlock بعد الدخول بجوجل. الـadmin بييجي من كلمة السر بس
    // (جلسة PASSWORD_UID) أو من دور محفوظ في D1.
    role: row.role === 'admin' ? 'admin' : 'reader',
    isOwner,
  };
}

const FAVORITES_MAX = 200;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function favoritesList(env, owner) {
  const rows = await env.DB.prepare(
    'SELECT novel_slug FROM favorites WHERE owner = ?1 ORDER BY created_at DESC, novel_slug ASC',
  ).bind(owner).all();
  return (rows.results || []).map((row) => row.novel_slug);
}

async function favoritesRoute(request, env, user, url) {
  if (!env.DB) return jsonOut(503, { ok: false, message: 'المفضلة محتاجة قاعدة البيانات، وهي مش متظبطة لسه.' });
  const owner = user.uid;

  if (request.method === 'GET') {
    return jsonOut(200, { ok: true, slugs: await favoritesList(env, owner) });
  }

  if (request.method !== 'POST') return jsonOut(405, { ok: false, message: 'الطلب ده مش مسموح.' });

  const body = await readJsonBody(request);
  if (body.error) return jsonOut(400, { ok: false, message: 'الطلب مش مفهوم.' });

  // دمج أول دخول: قايمة الجهاز + قايمة الحساب — اتحاد، مفيش حاجة بتضيع.
  if (url.pathname === '/api/favorites/sync') {
    const slugs = Array.isArray(body.data.slugs) ? body.data.slugs : [];
    const clean = [...new Set(slugs.map((slug) => String(slug || '').trim().toLowerCase()))]
      .filter((slug) => SLUG_RE.test(slug))
      .slice(0, FAVORITES_MAX);
    const now = new Date().toISOString();
    for (const slug of clean) {
      await env.DB.prepare(
        'INSERT OR IGNORE INTO favorites (owner, novel_slug, created_at) VALUES (?1, ?2, ?3)',
      ).bind(owner, slug, now).run();
    }
    return jsonOut(200, { ok: true, slugs: await favoritesList(env, owner) });
  }

  const slug = String(body.data.slug || '').trim().toLowerCase();
  if (!SLUG_RE.test(slug)) return jsonOut(400, { ok: false, message: 'الرواية مش معروفة.' });

  if (body.data.on === false) {
    await env.DB.prepare('DELETE FROM favorites WHERE owner = ?1 AND novel_slug = ?2').bind(owner, slug).run();
  } else {
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM favorites WHERE owner = ?1').bind(owner).first();
    if (Number(count && count.n) >= FAVORITES_MAX) {
      return jsonOut(400, { ok: false, message: 'وصلت الحد الأقصى للمفضلة.' });
    }
    await env.DB.prepare(
      'INSERT OR IGNORE INTO favorites (owner, novel_slug, created_at) VALUES (?1, ?2, ?3)',
    ).bind(owner, slug, new Date().toISOString()).run();
  }

  return jsonOut(200, { ok: true, slugs: await favoritesList(env, owner) });
}

/* ---------- إعدادات القراءة وموضع القراءة على الحساب ---------- */
// حجم الخط والوضع والمحاذاة، وآخر موضع جوه الفصل — كلها مربوطة بالحساب (user_settings / reading_positions).
// لو الجداول لسه مااتعملتش على القاعدة، الرد بيفضل 200 بـok:false والصفحة بتكمل محليًا.

const PREF_THEMES = ['white', 'wood', 'warm', 'dark', 'system'];
const PREF_ALIGNS = ['start', 'center', 'justify', 'end'];
const PREF_SIZE_MIN = 14;
const PREF_SIZE_MAX = 30;
const PREF_FONTS = ['naskh', 'kufi', 'brand'];
const PREF_WIDTHS = ['narrow', 'normal', 'wide'];
const PREF_PADS = ['tight', 'normal', 'wide'];
// مدى كل إعداد رقمي في لوحة القارئ — أي قيمة برّه المدى بتترفض
const PREF_RANGES = { lh: [1.6, 2.4], gap: [0.2, 2.4], indent: [0, 2], bright: [55, 100], speed: [0.3, 3] };

function cleanPrefs(body) {
  const out = {};
  if (body.size !== undefined && body.size !== null) {
    const size = Number(body.size);
    if (Number.isInteger(size) && size >= PREF_SIZE_MIN && size <= PREF_SIZE_MAX) out.size = size;
  }
  if (typeof body.theme === 'string' && PREF_THEMES.indexOf(body.theme) >= 0) out.theme = body.theme;
  if (typeof body.align === 'string' && PREF_ALIGNS.indexOf(body.align) >= 0) out.align = body.align;
  if (typeof body.font === 'string' && PREF_FONTS.indexOf(body.font) >= 0) out.font = body.font;
  if (typeof body.width === 'string' && PREF_WIDTHS.indexOf(body.width) >= 0) out.width = body.width;
  if (typeof body.pad === 'string' && PREF_PADS.indexOf(body.pad) >= 0) out.pad = body.pad;
  Object.keys(PREF_RANGES).forEach((key) => {
    if (body[key] === undefined || body[key] === null) return;
    const value = Number(body[key]);
    if (!Number.isFinite(value)) return;
    const range = PREF_RANGES[key];
    if (value < range[0] || value > range[1]) return;
    out[key] = key === 'bright' ? Math.round(value) : Math.round(value * 100) / 100;
  });
  return out;
}

function settingsJson(row) {
  if (!row) return null;
  return {
    size: row.font_size,
    theme: row.theme,
    align: row.align,
    font: row.font,
    lh: row.line_height,
    gap: row.para_gap,
    indent: row.indent,
    bright: row.brightness,
    speed: row.scroll_speed,
    width: row.page_width,
    pad: row.page_pad,
    updated_at: row.updated_at,
  };
}

async function settingsRoute(request, env, user) {
  if (!env.DB) return jsonOut(503, { ok: false, message: 'إعدادات الحساب محتاجة قاعدة البيانات.' });
  const select = 'SELECT font_size, theme, align, font, line_height, para_gap, indent, brightness, scroll_speed, page_width, page_pad, updated_at FROM user_settings WHERE user_id = ?1';

  if (request.method === 'GET') {
    try {
      const row = await env.DB.prepare(select).bind(user.uid).first();
      return jsonOut(200, { ok: true, settings: settingsJson(row) });
    } catch (error) {
      return jsonOut(200, { ok: true, settings: null });
    }
  }

  const body = await readJsonBody(request);
  if (body.error) return jsonOut(400, { ok: false, message: 'الطلب مش مفهوم.' });
  const prefs = cleanPrefs(body.data);
  if (!Object.keys(prefs).length) return jsonOut(400, { ok: false, message: 'مفيش إعدادات مفهومة في الطلب.' });

  try {
    await env.DB.prepare(
      `INSERT INTO user_settings (user_id, font_size, theme, align, font, line_height, para_gap, indent, brightness, scroll_speed, page_width, page_pad, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
       ON CONFLICT(user_id) DO UPDATE SET
         font_size = COALESCE(excluded.font_size, user_settings.font_size),
         theme = COALESCE(excluded.theme, user_settings.theme),
         align = COALESCE(excluded.align, user_settings.align),
         font = COALESCE(excluded.font, user_settings.font),
         line_height = COALESCE(excluded.line_height, user_settings.line_height),
         para_gap = COALESCE(excluded.para_gap, user_settings.para_gap),
         indent = COALESCE(excluded.indent, user_settings.indent),
         brightness = COALESCE(excluded.brightness, user_settings.brightness),
         scroll_speed = COALESCE(excluded.scroll_speed, user_settings.scroll_speed),
         page_width = COALESCE(excluded.page_width, user_settings.page_width),
         page_pad = COALESCE(excluded.page_pad, user_settings.page_pad),
         updated_at = excluded.updated_at`,
    ).bind(
      user.uid,
      prefs.size === undefined ? null : prefs.size,
      prefs.theme === undefined ? null : prefs.theme,
      prefs.align === undefined ? null : prefs.align,
      prefs.font === undefined ? null : prefs.font,
      prefs.lh === undefined ? null : prefs.lh,
      prefs.gap === undefined ? null : prefs.gap,
      prefs.indent === undefined ? null : prefs.indent,
      prefs.bright === undefined ? null : prefs.bright,
      prefs.speed === undefined ? null : prefs.speed,
      prefs.width === undefined ? null : prefs.width,
      prefs.pad === undefined ? null : prefs.pad,
      new Date().toISOString(),
    ).run();
    const row = await env.DB.prepare(select).bind(user.uid).first();
    return jsonOut(200, { ok: true, settings: settingsJson(row) });
  } catch (error) {
    return jsonOut(200, { ok: false, stored: false });
  }
}

async function positionRoute(request, env, user, url) {
  if (!env.DB) return jsonOut(503, { ok: false, message: 'الموضع محتاج قاعدة البيانات.' });

  if (request.method === 'GET') {
    const novel = String(url.searchParams.get('novel') || '').trim().toLowerCase();
    if (!SLUG_RE.test(novel)) return jsonOut(400, { ok: false, message: 'الرواية مش معروفة.' });
    try {
      const row = await env.DB.prepare(
        'SELECT chapter_slug, percent, para, updated_at FROM reading_positions WHERE user_id = ?1 AND novel_slug = ?2',
      ).bind(user.uid, novel).first();
      return jsonOut(200, {
        ok: true,
        position: row
          ? { chapter: row.chapter_slug, percent: row.percent, para: row.para, updated_at: row.updated_at }
          : null,
      });
    } catch (error) {
      return jsonOut(200, { ok: true, position: null });
    }
  }

  const body = await readJsonBody(request);
  if (body.error) return jsonOut(400, { ok: false, message: 'الطلب مش مفهوم.' });
  const novel = String(body.data.novel || '').trim().toLowerCase();
  const chapter = String(body.data.chapter || '').trim();
  if (!SLUG_RE.test(novel) || !/^[0-9]{1,6}$/.test(chapter)) {
    return jsonOut(400, { ok: false, message: 'محتاجين اسم الرواية ورقم الفصل.' });
  }
  const percent = Number(body.data.percent);
  const para = Number(body.data.para);

  try {
    await env.DB.prepare(
      `INSERT INTO reading_positions (user_id, novel_slug, chapter_slug, percent, para, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(user_id, novel_slug) DO UPDATE SET
         chapter_slug = excluded.chapter_slug,
         percent = excluded.percent,
         para = excluded.para,
         updated_at = excluded.updated_at`,
    ).bind(
      user.uid,
      novel,
      chapter,
      Number.isFinite(percent) ? Math.max(0, Math.min(100, Math.round(percent))) : null,
      Number.isFinite(para) ? Math.max(0, Math.round(para)) : null,
      new Date().toISOString(),
    ).run();
    return jsonOut(200, { ok: true });
  } catch (error) {
    return jsonOut(200, { ok: false, stored: false });
  }
}

/* ---------- التعليقات: بروكسي لـ/api/* ---------- */
// الصفحات بتكلّم /api/comments على نفس أصل الموقع (الـCSP فيه connect-src 'self')،
// والـWorker بتاع التعليقات مش بيتنادى من المتصفح مباشرة: البروكسي ده هو اللي بيكلمه
// بمفتاح مشترك (COMMENTS_KEY) وبـIP الزائر (عشان حدّ المعدّل).
// إعدادات مشروع Pages المطلوبة: COMMENTS_API = رابط الـWorker، COMMENTS_KEY = نفس SITE_KEY بتاعه.

const API_MAX_BYTES = 4096;

function apiJson(status, message) {
  return new Response(JSON.stringify({ ok: false, error: 'proxy', message }), {
    status,
    headers: withSecurity({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    }),
  });
}

async function proxyComments(request, env, user) {
  const base = String(env.COMMENTS_API || '').replace(/\/+$/, '');
  if (!base || !env.COMMENTS_KEY) {
    return apiJson(503, 'التعليقات مش متظبطة على السيرفر لسه.');
  }
  // DELETE كمان: حذف التعليق بيتبعت للـWorker من هنا، وكان بيترفض بـ405
  if (request.method !== 'GET' && request.method !== 'POST' && request.method !== 'DELETE') {
    return apiJson(405, 'الطلب ده مش مسموح.');
  }

  let body;
  if (request.method !== 'GET') {
    const raw = await request.arrayBuffer();
    if (raw.byteLength > API_MAX_BYTES) return apiJson(413, 'الطلب أكبر من المسموح.');
    body = raw;
  }

  const url = new URL(request.url);
  const headers = new Headers({
    'x-site-key': String(env.COMMENTS_KEY),
    'x-client-ip': request.headers.get('cf-connecting-ip') || '',
    accept: 'application/json',
  });
  // هوية المستخدم بتتبعت موقّعة بمفتاح التعليقات — الـWorker بيتحقق منها قبل ما يثق فيها،
  // والمتصفح عمره ما بيقدر يزوّرها (البروكسي هو اللي بيحطها).
  if (user) {
    const stamp = String(Date.now());
    headers.set('x-user-id', user.uid);
    headers.set('x-user-name', encodeURIComponent(user.name || ''));
    const role = isAdmin(user) ? 'admin' : 'reader';
    headers.set('x-user-role', role);
    headers.set('x-user-ts', stamp);
    headers.set('x-user-sig', await sign(String(env.COMMENTS_KEY), `${user.uid}|${user.name || ''}|${role}|${stamp}`));
  }
  if (body) headers.set('content-type', 'application/json');

  let upstream;
  try {
    upstream = await fetch(base + url.pathname + url.search, { method: request.method, headers, body });
  } catch (error) {
    return apiJson(502, 'مش قادرين نوصل لخدمة التعليقات دلوقتي. جرّب تاني.');
  }

  const out = new Headers(upstream.headers);
  out.set('cache-control', 'no-store');
  out.set('x-content-type-options', 'nosniff');
  out.delete('set-cookie');
  return new Response(upstream.body, { status: upstream.status, headers: out });
}


/* صفحات التنقل السفلية: نفس روابط الشريط، ومسموح لكروم يعمل لها prerender.
   أي صفحة تانية (فصول/روايات) بتفضل private, no-store. */
const PRERENDER_PATHS = new Set([
  '/', '/index.html',
  '/downloads/', '/downloads/index.html',
  '/favorites/', '/favorites/index.html',
  '/updates/', '/updates/index.html',
]);

/* ---------- سياسة الخصوصية (عامة) ---------- */
// جوجل بتطلب رابط سياسة خصوصية شغّال عشان تنشر تطبيق OAuth، فالصفحة دي برّه القفل.
// النص النهائي بيتكتب بعد موافقة صاحب الموقع — اللي هنا نسخة مؤقتة بتوصّف اللي الكود بيعمله فعلًا.

function privacyPage() {
  const html = `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<title>سياسة الخصوصية — FoxNovel</title>
__CSS_LINKS_ALL__
</head>
<body class="page-privacy">
<main class="wrap privacy">
  <h1>سياسة الخصوصية</h1>
  <p class="privacy__updated">آخر تحديث: نسخة مؤقتة — النص النهائي لسه محتاج موافقة صاحب الموقع.</p>

  <h2>إيه اللي بناخده</h2>
  <p>لو دخلت بحساب جوجل، بناخد من جوجل: معرّف الحساب الثابت، البريد الإلكتروني، الاسم، وصورة الحساب (لو موجودة). مفيش أي حاجة تانية، ومفيش وصول لأي بريد أو ملفات أو جهات اتصال.</p>
  <p>لو دخلت بكلمة السر بس، مفيش أي بيانات شخصية بتتخزن.</p>

  <h2>إيه اللي بيتخزن</h2>
  <ul>
    <li>صف حساب: معرّف جوجل، البريد، الاسم، الصورة، الدور (قارئ/مسؤول)، وتواريخ أول دخول وآخر دخول.</li>
    <li>مفضلتك: أسماء الروايات اللي حفظتها.</li>
    <li>تعليقاتك: الاسم اللي كتبته والنص والتوقيت.</li>
    <li>بصمة جهاز مجزّأة (SHA-256 مع ملح سري) لحدّ المعدّل ومنع التكرار — مش عنوان IP.</li>
  </ul>

  <h2>إيه اللي مش بنعمله</h2>
  <p>مفيش تحليلات، ولا تتبع، ولا إعلانات، ولا بيع أو مشاركة بيانات مع أي طرف تاني. مفيش أي سكربت من نطاق خارجي على صفحات الموقع.</p>

  <h2>الاحتفاظ والحذف</h2>
  <p>البيانات بتفضل لحد ما تطلب حذفها. لطلب حذف حسابك وبياناتك: اطلبها من صاحب الموقع.</p>

  <p class="privacy__back"><a href="/">رجوع للمكتبة</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: withSecurity({
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    }),
  });
}

/* ---------- صفحة الإشراف (للمسؤول بس) ---------- */
// صفحة خفيفة: الهيكل هنا، والبيانات والزرار في /assets/js/admin.js اللي بيكلّم /api/admin/*
// (البروكسي بيمرّر الطلب لـWorker التعليقات بهوية المسؤول الموقّعة).

const ICONS_ADMIN = {
  moon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8Z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
};

const ADMIN_TABS = [
  { key: 'comments', label: 'التعليقات', live: true },
  { key: 'novels', label: 'الروايات', live: true },
  { key: 'chapters', label: 'الفصول', live: true },
  { key: 'reading', label: 'القراءة', live: true },
  { key: 'users', label: 'المستخدمين', live: true },
  { key: 'settings', label: 'إعدادات الموقع', live: true },
  { key: 'stats', label: 'الإحصائيات', live: true },
];

function adminPage(user, active = 'comments') {
  const current = ADMIN_TABS.some((tab) => tab.key === active) ? active : 'comments';
  const tabs = ADMIN_TABS.map((tab) => `<a class="admin__tab${tab.key === current ? ' is-on' : ''}${tab.live ? '' : ' is-soon'}"
    href="/admin/${tab.key === 'comments' ? '' : tab.key + '/'}"${tab.key === current ? ' aria-current="page"' : ''}>${tab.label}${tab.live ? '' : '<span class="admin__soon">قريب</span>'}</a>`).join('\n    ');

  const usersPanel = `<section class="admin__panel" data-panel="users">
    <div class="admin__toolbar">
      <input type="search" id="users-q" class="admin__search" placeholder="بحث" aria-label="بحث في المستخدمين">
      <span class="admin__count" id="users-count"></span>
    </div>
    <p class="admin__state" id="users-state" role="status">بيحمّل…</p>
    <div class="admin__empty" id="users-empty" hidden></div>
    <ul class="admin__list" id="users-list"></ul>
  </section>`;

  const readingPanel = `<section class="admin__panel" data-panel="reading">
    <p class="admin__state" id="reading-state" role="status">بيحمّل…</p>
    <div class="admin__empty" id="reading-empty" hidden></div>
    <div class="admin__grid" id="reading-totals"></div>
    <h2 class="admin__subhead">آخر النشاط</h2>
    <ul class="admin__list" id="reading-list"></ul>
    <h2 class="admin__subhead">بالرواية</h2>
    <ul class="admin__list" id="reading-novels"></ul>
  </section>`;

  const chaptersPanel = `<section class="admin__panel" data-panel="chapters">
    <div class="admin__toolbar">
      <select class="admin__input" id="ch-novel" aria-label="الرواية"></select>
      <span class="admin__count" id="ch-count"></span>
      <button class="admin__btn" type="button" id="ch-new">فصل جديد</button>
    </div>
    <p class="admin__state" id="ch-state" role="status">بيحمّل…</p>
    <div class="admin__empty" id="ch-empty" hidden></div>
    <ul class="admin__list" id="ch-list"></ul>
    <form class="admin__form" id="ch-form" hidden>
      <div class="admin__row admin__row--fields">
        <label class="admin__field"><span>رقم الفصل</span>
          <input class="admin__input" type="number" id="ch-num" min="0" inputmode="numeric"></label>
        <label class="admin__field"><span>العنوان</span>
          <input class="admin__input" type="text" id="ch-title" maxlength="200"></label>
      </div>
      <label class="admin__field"><span>النص</span>
        <textarea class="admin__input admin__input--area" id="ch-body" rows="12"></textarea></label>
      <div class="admin__actions">
        <button class="admin__btn" type="button" id="ch-preview">معاينة</button>
        <button class="admin__btn admin__btn--primary" type="submit" id="ch-save">حفظ</button>
        <button class="admin__btn admin__btn--danger" type="button" id="ch-hide">شيل من الفهرس</button>
        <button class="admin__btn" type="button" id="ch-cancel">إلغاء</button>
      </div>
      <div class="admin__preview" id="ch-preview-box" hidden></div>
    </form>
  </section>`;

  const novelsPanel = `<section class="admin__panel" data-panel="novels">
    <p class="admin__state" id="novels-state" role="status">بيحمّل…</p>
    <div class="admin__empty" id="novels-empty" hidden></div>
    <ul class="admin__list" id="novels-list"></ul>
    <form class="admin__form" id="novel-form" hidden>
      <input type="hidden" id="novel-slug">
      <label class="admin__field"><span>العنوان</span>
        <input class="admin__input" type="text" id="novel-title" maxlength="120"></label>
      <label class="admin__field"><span>الحالة</span>
        <select class="admin__input" id="novel-status">
          <option value="مستمرة">مستمرة</option>
          <option value="مكتملة">مكتملة</option>
        </select></label>
      <label class="admin__field"><span>النبذة</span>
        <textarea class="admin__input admin__input--area" id="novel-synopsis" rows="4" maxlength="4000"></textarea></label>
      <div class="admin__actions">
        <button class="admin__btn admin__btn--primary" type="submit" id="novel-save">حفظ</button>
        <button class="admin__btn" type="button" id="novel-cancel">إلغاء</button>
      </div>
    </form>
  </section>`;

  const settingsPanel = `<section class="admin__panel" data-panel="settings">
    <form class="admin__form" id="settings-form" autocomplete="off">
      <label class="admin__field"><span>اسم الموقع</span>
        <input class="admin__input" type="text" id="set-site-name" maxlength="40" dir="ltr"></label>
      <label class="admin__field"><span>إعلان علوي</span>
        <input class="admin__input" type="text" id="set-announcement" maxlength="200"></label>
      <label class="admin__field"><span>حد التنزيلات</span>
        <input class="admin__input" type="number" id="set-download-limit" min="0" max="100000" inputmode="numeric"></label>
      <div class="admin__switches">
        <label class="admin__switch"><input type="checkbox" id="set-comments"><span>التعليقات</span></label>
        <label class="admin__switch"><input type="checkbox" id="set-maintenance"><span>وضع الصيانة</span></label>
      </div>
      <div class="admin__actions">
        <button class="admin__btn admin__btn--primary" type="submit" id="settings-save">حفظ</button>
      </div>
      <p class="admin__state" id="settings-state" role="status"></p>
    </form>
  </section>`;

  const statsPanel = `<section class="admin__panel" data-panel="stats">
    <p class="admin__state" id="stats-state" role="status">بيحمّل…</p>
    <div class="admin__grid" id="stats-grid"></div>
  </section>`;

  const body = current === 'comments'
    ? `<section class="admin__panel" data-panel="comments">
    <div class="admin__toolbar">
      <input type="search" id="admin-q" class="admin__search" placeholder="بحث" aria-label="بحث في التعليقات">
      <span class="admin__count" id="admin-count"></span>
    </div>
    <nav class="admin__tabs admin__tabs--sub" aria-label="فلتر">
      <button type="button" class="admin__tab is-on" data-filter="reported" aria-pressed="true">مبلَّغ عنها</button>
      <button type="button" class="admin__tab" data-filter="hidden" aria-pressed="false">مخفية</button>
      <button type="button" class="admin__tab" data-filter="all" aria-pressed="false">كلها</button>
    </nav>
    <p class="admin__state" id="admin-state" role="status">بيحمّل…</p>
    <div class="admin__empty" id="admin-empty" hidden></div>
    <ul class="admin__list" id="admin-list"></ul>
  </section>`
    : current === 'chapters'
      ? chaptersPanel
    : current === 'novels'
      ? novelsPanel
    : current === 'users'
      ? usersPanel
      : current === 'reading'
        ? readingPanel
        : current === 'stats'
          ? statsPanel
          : current === 'settings'
            ? settingsPanel
            : `<section class="admin__panel"><div class="admin__empty">قيد البناء</div></section>`;

  const html = `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<title>الإشراف — FoxNovel</title>
<script src="/assets/js/theme-init.js"></script>
__CSS_LINKS_ALL__
</head>
<body class="page-admin">
<main class="wrap admin">
  <header class="admin__head">
    <h1>لوحة الأدمن</h1>
    <div class="admin__who">${user.name ? `<span>${user.name}</span>` : ''}
      <button class="admin__home admin__theme" type="button" data-admin-theme aria-pressed="false" aria-label="الوضع الليلي">
        <span class="theme-toggle__moon">${ICONS_ADMIN.moon}</span><span class="theme-toggle__sun">${ICONS_ADMIN.sun}</span>
      </button>
      <a class="admin__home" href="/home/">الموقع</a></div>
  </header>
  <nav class="admin__tabs admin__tabs--main" aria-label="أقسام اللوحة">
    ${tabs}
  </nav>
  ${body}
</main>
<script src="/assets/js/admin-theme.js" defer></script>
${current === 'comments' ? '<script src="/assets/js/admin.js" defer></script>' : ''}
${current === 'users' ? '<script src="/assets/js/admin-users.js" defer></script>' : ''}
${current === 'novels' ? '<script src="/assets/js/admin-novels.js" defer></script>' : ''}
${current === 'chapters' ? '<script src="/assets/js/admin-chapters.js" defer></script>' : ''}
${current === 'reading' ? '<script src="/assets/js/admin-reading.js" defer></script>' : ''}
${current === 'stats' ? '<script src="/assets/js/admin-stats.js" defer></script>' : ''}
${current === 'settings' ? '<script src="/assets/js/admin-settings.js" defer></script>' : ''}
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: withSecurity({
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    }),
  });
}

/* ---------- شاشات اللوحة (قراءة من D1) ---------- */

function likePattern(value) {
  const text = String(value || '').trim().slice(0, 60);
  if (!text) return '';
  return '%' + text.replace(/[\\%_]/g, (ch) => '\\' + ch) + '%';
}

async function adminUsers(env, url) {
  if (!env.DB) return jsonOut(503, { ok: false, message: 'قاعدة البيانات مش متظبطة.' });
  const q = likePattern(url.searchParams.get('q'));
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 25, 1), 100);
  const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0);
  try {
    const totals = await env.DB.prepare(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admins FROM users",
    ).first();
    const where = q ? "WHERE email LIKE ?1 ESCAPE '\\' OR name LIKE ?1 ESCAPE '\\'" : '';
    const statement = env.DB.prepare(
      `SELECT id, email, name, role, created_at, last_login_at FROM users ${where}
        ORDER BY COALESCE(last_login_at, created_at) DESC, id DESC LIMIT ${limit} OFFSET ${offset}`,
    );
    const rows = q ? await statement.bind(q).all() : await statement.all();
    return jsonOut(200, {
      ok: true,
      users: rows.results || [],
      total: Number((totals && totals.total) || 0),
      admins: Number((totals && totals.admins) || 0),
      limit,
      offset,
    });
  } catch (error) {
    return jsonOut(500, { ok: false, message: 'مش قادرين نجيب المستخدمين.' });
  }
}

async function adminReading(env, url) {
  if (!env.DB) return jsonOut(503, { ok: false, message: 'قاعدة البيانات مش متظبطة.' });
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 25, 1), 100);
  const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0);
  try {
    const totals = await env.DB.prepare(
      'SELECT COUNT(*) AS rows_count, COUNT(DISTINCT user_id) AS readers, MAX(updated_at) AS last_at FROM reading_positions',
    ).first();
    const recent = await env.DB.prepare(
      `SELECT user_id, novel_slug, chapter_slug, percent, updated_at FROM reading_positions ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}`,
    ).all();
    const byNovel = await env.DB.prepare(
      'SELECT novel_slug, COUNT(*) AS readers, MAX(updated_at) AS last_at FROM reading_positions GROUP BY novel_slug ORDER BY readers DESC, last_at DESC LIMIT 12',
    ).all();
    return jsonOut(200, {
      ok: true,
      totals: {
        rows: Number((totals && totals.rows_count) || 0),
        readers: Number((totals && totals.readers) || 0),
        last_at: (totals && totals.last_at) || '',
      },
      recent: recent.results || [],
      novels: byNovel.results || [],
      limit,
      offset,
      recent_total: Number((totals && totals.rows_count) || 0),
    });
  } catch (error) {
    return jsonOut(500, { ok: false, message: 'مش قادرين نجيب بيانات القراءة.' });
  }
}

async function adminStats(env) {
  if (!env.DB) return jsonOut(503, { ok: false, message: 'قاعدة البيانات مش متظبطة.' });
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  try {
    const row = await env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM users) AS users,
         (SELECT COUNT(*) FROM users WHERE role = 'admin') AS admins,
         (SELECT COUNT(*) FROM users WHERE created_at >= ?1) AS new_users_24h,
         (SELECT COUNT(*) FROM comments) AS comments,
         (SELECT COUNT(*) FROM comments WHERE status = 'published') AS published,
         (SELECT COUNT(*) FROM comments WHERE status = 'hidden') AS hidden,
         (SELECT COUNT(*) FROM comments WHERE status = 'published' AND reports > 0) AS reported,
         (SELECT COUNT(*) FROM comments WHERE created_at >= ?1) AS comments_24h,
         (SELECT COUNT(*) FROM favorites) AS favorites,
         (SELECT COUNT(*) FROM reading_positions) AS reading_rows,
         (SELECT COUNT(DISTINCT user_id) FROM reading_positions) AS readers`,
    ).bind(since).first();
    return jsonOut(200, { ok: true, stats: row || {} });
  } catch (error) {
    return jsonOut(500, { ok: false, message: 'مش قادرين نجيب الإحصائيات.' });
  }
}

/* ---------- إعدادات الموقع (D1 + كاش ٦٠ ثانية) ---------- */

const SITE_SETTING_DEFAULTS = {
  site_name: 'Fox Novel',
  announcement: '',
  comments_enabled: '1',
  download_limit: '',
  maintenance: '0',
};
const SITE_CONFIG_CACHE_URL = 'https://abdonovel.internal/site-config';
let settingsTableReady = false;

async function ensureSettingsTable(env) {
  if (!env.DB) return false;
  if (settingsTableReady) return true;
  try {
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)',
    ).run();
    settingsTableReady = true;
    return true;
  } catch (error) {
    return false;
  }
}

function siteSettingsJson(values) {
  return {
    site_name: String(values.site_name || '').trim() || SITE_SETTING_DEFAULTS.site_name,
    announcement: String(values.announcement || ''),
    comments_enabled: values.comments_enabled === '0' ? '0' : '1',
    download_limit: String(values.download_limit || ''),
    maintenance: values.maintenance === '1' ? '1' : '0',
  };
}

async function readSiteSettings(env) {
  if (!env.DB) return siteSettingsJson(SITE_SETTING_DEFAULTS);
  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const key = new Request(SITE_CONFIG_CACHE_URL);
  try {
    const hit = cache ? await cache.match(key) : null;
    if (hit) return siteSettingsJson(await hit.json());
  } catch (error) {
    /* الكاش مش متاح — بنقرا من D1 على طول */
  }
  const values = { ...SITE_SETTING_DEFAULTS };
  if (await ensureSettingsTable(env)) {
    try {
      const rows = await env.DB.prepare('SELECT key, value FROM site_settings').all();
      for (const row of rows.results || []) {
        if (Object.prototype.hasOwnProperty.call(values, row.key)) values[row.key] = row.value;
      }
    } catch (error) {
      /* قاعدة البيانات مش جاهزة — بنرجع الافتراضي */
    }
  }
  const settings = siteSettingsJson(values);
  try {
    if (cache) await cache.put(
      key,
      new Response(JSON.stringify(settings), {
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'max-age=60' },
      }),
    );
  } catch (error) {
    /* مفيش كاش — مش مشكلة */
  }
  return settings;
}

async function purgeSiteSettingsCache() {
  try {
    if (typeof caches !== 'undefined' && caches.default) {
      await caches.default.delete(new Request(SITE_CONFIG_CACHE_URL));
    }
  } catch (error) {
    /* مفيش كاش */
  }
}

function cleanSetting(key, raw) {
  const value = String(raw === null || raw === undefined ? '' : raw);
  if (key === 'site_name') return value.trim().slice(0, 40);
  if (key === 'announcement') return value.trim().slice(0, 200);
  if (key === 'comments_enabled' || key === 'maintenance') return value === '1' || value === '0' ? value : null;
  if (key === 'download_limit') {
    const text = value.trim();
    if (!text) return '';
    const number = Number(text);
    if (!Number.isInteger(number) || number < 1 || number > 100000) return null;
    return String(number);
  }
  return null;
}

async function adminSettings(env) {
  if (!env.DB) return jsonOut(503, { ok: false, message: 'قاعدة البيانات مش متظبطة.' });
  const settings = await readSiteSettings(env);
  return jsonOut(200, { ok: true, settings });
}

async function saveAdminSettings(request, env) {
  if (!env.DB) return jsonOut(503, { ok: false, message: 'قاعدة البيانات مش متظبطة.' });
  const body = await readJsonBody(request, 4096);
  if (body.error) return jsonOut(400, { ok: false, message: 'الطلب مش مفهوم.' });
  const input = body.data || {};
  const clean = {};
  for (const key of Object.keys(SITE_SETTING_DEFAULTS)) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) continue;
    const value = cleanSetting(key, input[key]);
    if (value === null) return jsonOut(400, { ok: false, message: 'قيمة غير مقبولة.' });
    clean[key] = value;
  }
  if (!Object.keys(clean).length) return jsonOut(400, { ok: false, message: 'مفيش إعدادات في الطلب.' });
  if (!(await ensureSettingsTable(env))) return jsonOut(503, { ok: false, message: 'مش قادرين نوصل للإعدادات.' });

  const now = new Date().toISOString();
  try {
    for (const [key, value] of Object.entries(clean)) {
      await env.DB.prepare(
        `INSERT INTO site_settings (key, value, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      ).bind(key, value, now).run();
    }
  } catch (error) {
    return jsonOut(500, { ok: false, message: 'الحفظ فشل.' });
  }
  await purgeSiteSettingsCache();
  const settings = await readSiteSettings(env);
  return jsonOut(200, { ok: true, settings });
}

function maintenancePage() {
  const html = `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>صيانة — FoxNovel</title>
__CSS_LINKS_ALL__
</head>
<body class="page-offline">
<main class="wrap">
  <h1>الموقع تحت الصيانة</h1>
  <p class="admin__state">هنرجع قريب.</p>
</main>
</body>
</html>`;
  return new Response(html, {
    status: 503,
    headers: withSecurity({
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'retry-after': '600',
    }),
  });
}

/* ---------- الروايات: حالة الكتابة + تعديل على فرع admin/edits ---------- */

const EDIT_BRANCH = 'admin/edits';
const NOVELS_PATH = 'data/novels.json';
const NOVEL_STATUSES = ['مستمرة', 'مكتملة'];

function ghRepo(env) {
  return String(env.GITHUB_REPO || 'abdoayman20041972-blip/abdonovel');
}

async function ghJson(env, path, init) {
  const headers = {
    accept: 'application/vnd.github+json',
    authorization: 'Bearer ' + String(env.GITHUB_TOKEN || ''),
    'user-agent': 'abdonovel-admin',
    'content-type': 'application/json',
  };
  const response = await fetch('https://api.github.com' + path, {
    method: (init && init.method) || 'GET',
    headers,
    body: init && init.body,
  });
  let data = null;
  try { data = await response.json(); } catch (error) { data = null; }
  return { status: response.status, ok: response.ok, data };
}

function b64encode(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function b64decode(value) {
  const binary = atob(String(value || '').replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function ensureEditBranch(env) {
  const repo = ghRepo(env);
  const existing = await ghJson(env, `/repos/${repo}/git/ref/heads/${EDIT_BRANCH}`);
  if (existing.ok) {
    // الفرع موجود: لازم يكون مبني على رأس main الحالي، وإلا تعديل جديد فوق شغل قديم
    // هيرجّع محتوى قديم مع الدمج. «ahead» يعني main أصل للفرع، و«identical» يعني لسه فاضي.
    const cmp = await ghJson(env, `/repos/${repo}/compare/${String(env.GITHUB_BRANCH || 'main')}...${EDIT_BRANCH}`);
    if (!cmp.ok || !cmp.data) return false;
    return cmp.data.status === 'ahead' || cmp.data.status === 'identical';
  }
  if (existing.status !== 404) return false;
  const base = await ghJson(env, `/repos/${repo}/git/ref/heads/${String(env.GITHUB_BRANCH || 'main')}`);
  if (!base.ok || !base.data || !base.data.object) return false;
  const created = await ghJson(env, `/repos/${repo}/git/refs`, {
    method: 'POST',
    body: JSON.stringify({ ref: 'refs/heads/' + EDIT_BRANCH, sha: base.data.object.sha }),
  });
  return created.ok || created.status === 422;
}

async function adminNovelsState(env) {
  return jsonOut(200, {
    ok: true,
    writable: Boolean(env.GITHUB_TOKEN),
    branch: EDIT_BRANCH,
    message: env.GITHUB_TOKEN ? '' : 'الكتابة متوقفة: السر مش مسجل',
  });
}

async function saveNovelEdit(request, env) {
  if (!env.GITHUB_TOKEN) {
    return jsonOut(503, { ok: false, message: 'الكتابة متوقفة: السر مش مسجل', writable: false });
  }
  const body = await readJsonBody(request, 8192);
  if (body.error) return jsonOut(400, { ok: false, message: 'الطلب مش مفهوم.' });
  const input = body.data || {};
  const slug = String(input.slug || '').trim();
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return jsonOut(400, { ok: false, message: 'الرواية مش معروفة.' });

  const patch = {};
  if (Object.prototype.hasOwnProperty.call(input, 'title')) {
    const title = String(input.title || '').trim();
    if (!title || title.length > 120) return jsonOut(400, { ok: false, message: 'العنوان لازم من ١ لـ١٢٠ حرف.' });
    patch.title = title;
  }
  if (Object.prototype.hasOwnProperty.call(input, 'status')) {
    const status = String(input.status || '').trim();
    if (NOVEL_STATUSES.indexOf(status) < 0) return jsonOut(400, { ok: false, message: 'الحالة مستمرة أو مكتملة بس.' });
    patch.status = status;
  }
  if (Object.prototype.hasOwnProperty.call(input, 'synopsis')) {
    const synopsis = String(input.synopsis || '').trim();
    if (synopsis.length > 4000) return jsonOut(400, { ok: false, message: 'النبذة طويلة عن اللازم.' });
    patch.synopsis = synopsis;
  }
  if (!Object.keys(patch).length) return jsonOut(400, { ok: false, message: 'مفيش تعديل في الطلب.' });

  const repo = ghRepo(env);
  if (!(await ensureEditBranch(env))) {
    return jsonOut(409, {
      ok: false,
      stale: true,
      message: 'فيه تعديلات معلّقة على فرع التعديلات — لازم تتنشر الأول قبل أي تعديل جديد.',
    });
  }

  const current = await ghJson(env, `/repos/${repo}/contents/${NOVELS_PATH}?ref=${EDIT_BRANCH}`);
  if (!current.ok || !current.data || !current.data.content) {
    return jsonOut(502, { ok: false, message: 'مش قادرين نقرا بيانات الروايات.' });
  }
  let parsed;
  try {
    parsed = JSON.parse(b64decode(current.data.content));
  } catch (error) {
    return jsonOut(500, { ok: false, message: 'ملف الروايات مش مقروء.' });
  }
  const entry = (parsed.novels || []).find((novel) => novel.slug === slug);
  if (!entry) return jsonOut(404, { ok: false, message: 'الرواية مش موجودة.' });
  Object.assign(entry, patch);

  const saved = await ghJson(env, `/repos/${repo}/contents/${NOVELS_PATH}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: 'لوحة الأدمن: تعديل «' + (patch.title || entry.title) + '»',
      content: b64encode(JSON.stringify(parsed, null, 1)),
      sha: current.data.sha,
      branch: EDIT_BRANCH,
    }),
  });
  if (!saved.ok) return jsonOut(502, { ok: false, message: 'GitHub رفض الحفظ — جرّب تاني.' });
  return jsonOut(200, {
    ok: true,
    branch: EDIT_BRANCH,
    commit: (saved.data && saved.data.commit && saved.data.commit.sha) || '',
    message: 'اتحفظ على فرع التعديلات ومستني البوابات.',
  });
}

/* ---------- الفصول: قراءة وتعديل على فرع admin/edits ---------- */

// نفس سقف بوابة النشر بالحرف: tools/publish/protected-chapters.mjs — الفصل المحمي = رقمه ≤ --max (302).
// البوابة بتقارن كل فصل ≤ 302 على الفرع بـ blob بتاعه على origin/main؛ فالمجموعة = كل فصل رقمه ≤ 302.
// اللي بيطلع للشاشة هو protectedMax من الـAPI، مش رقم مكتوب في الجافاسكريبت.
const CHAPTER_PROTECTED_MAX = 302;

async function ghReadBranch(env) {
  const repo = ghRepo(env);
  const edit = await ghJson(env, `/repos/${repo}/git/ref/heads/${EDIT_BRANCH}`);
  return edit.ok ? EDIT_BRANCH : String(env.GITHUB_BRANCH || 'main');
}

async function ghGetFile(env, path, branch) {
  const repo = ghRepo(env);
  const res = await ghJson(env, `/repos/${repo}/contents/${path}?ref=${branch}`);
  if (!res.ok || !res.data || !res.data.content) return null;
  try {
    return { json: JSON.parse(b64decode(res.data.content)), sha: res.data.sha };
  } catch (error) {
    return null;
  }
}

async function ghPutFile(env, path, data, message, sha, branch) {
  const repo = ghRepo(env);
  const body = { message, content: b64encode(JSON.stringify(data, null, 1)), branch };
  if (sha) body.sha = sha;
  return ghJson(env, `/repos/${repo}/contents/${path}`, { method: 'PUT', body: JSON.stringify(body) });
}

async function adminChapterList(env, url) {
  const slug = String(url.searchParams.get('slug') || '').trim();
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return jsonOut(400, { ok: false, message: 'الرواية مش معروفة.' });
  const branch = await ghReadBranch(env);
  const data = await ghGetFile(env, NOVELS_PATH, branch);
  if (!data || !data.json) return jsonOut(502, { ok: false, message: 'مش قادرين نقرا بيانات الروايات.' });
  const novel = (data.json.novels || []).find((entry) => entry.slug === slug);
  if (!novel) return jsonOut(404, { ok: false, message: 'الرواية مش موجودة.' });
  const chapters = (novel.chapters || []).map((chapter) => ({
    number: chapter.number,
    title: chapter.title || '',
    date: chapter.date || '',
    file: chapter.file || '',
    protected: Number(chapter.number) <= CHAPTER_PROTECTED_MAX,
  }));
  return jsonOut(200, {
    ok: true,
    slug,
    title: novel.title || '',
    branch,
    writable: Boolean(env.GITHUB_TOKEN),
    protectedMax: CHAPTER_PROTECTED_MAX,
    chapters,
  });
}

async function adminChapterRead(env, url) {
  const slug = String(url.searchParams.get('slug') || '').trim();
  const num = Number(url.searchParams.get('num'));
  if (!/^[a-z0-9-]{2,60}$/.test(slug) || !Number.isInteger(num) || num < 0) {
    return jsonOut(400, { ok: false, message: 'الفصل مش معروف.' });
  }
  const branch = await ghReadBranch(env);
  const path = `data/novels/${slug}/ch-${num}.json`;
  const file = await ghGetFile(env, path, branch);
  if (!file) return jsonOut(404, { ok: false, message: 'ملف الفصل مش موجود.' });
  return jsonOut(200, {
    ok: true,
    branch,
    writable: Boolean(env.GITHUB_TOKEN),
    protected: num <= CHAPTER_PROTECTED_MAX,
    chapter: {
      number: file.json.number || num,
      title: file.json.title || '',
      paragraphs: Array.isArray(file.json.paragraphs) ? file.json.paragraphs : [],
    },
  });
}

async function adminChapterSave(request, env) {
  if (!env.GITHUB_TOKEN) {
    return jsonOut(503, { ok: false, message: 'الكتابة متوقفة: السر مش مسجل', writable: false });
  }
  const body = await readJsonBody(request, 200000);
  if (body.error) return jsonOut(400, { ok: false, message: 'الطلب مش مفهوم.' });
  const input = body.data || {};
  const action = String(input.action || '');
  const slug = String(input.slug || '').trim();
  const num = Number(input.num);
  if (!/^[a-z0-9-]{2,60}$/.test(slug) || !Number.isInteger(num) || num < 0) {
    return jsonOut(400, { ok: false, message: 'الفصل مش معروف.' });
  }
  const confirmed = input.confirm === true;
  if (num <= CHAPTER_PROTECTED_MAX && !confirmed) {
    return jsonOut(409, {
      ok: false,
      needsConfirm: true,
      message: 'الفصل ' + num + ' محمي (≤ ' + CHAPTER_PROTECTED_MAX + '). لازم تأكيد صريح.',
    });
  }
  if (!(await ensureEditBranch(env))) {
    return jsonOut(409, {
      ok: false,
      stale: true,
      message: 'فيه تعديلات معلّقة على فرع التعديلات — لازم تتنشر الأول قبل أي تعديل جديد.',
    });
  }

  const branch = EDIT_BRANCH;
  const chapterPath = `data/novels/${slug}/ch-${num}.json`;

  if (action === 'save') {
    const title = String(input.title || '').trim().slice(0, 200);
    const paragraphs = Array.isArray(input.paragraphs) ? input.paragraphs.map((p) => String(p)) : [];
    if (!title) return jsonOut(400, { ok: false, message: 'العنوان مطلوب.' });
    if (!paragraphs.length) return jsonOut(400, { ok: false, message: 'النص فاضي.' });
    const current = await ghGetFile(env, chapterPath, branch);
    const next = Object.assign({}, current ? current.json : { number: num }, { number: num, title, paragraphs });
    const saved = await ghPutFile(env, chapterPath, next, 'لوحة الأدمن: تعديل الفصل ' + num, current ? current.sha : '', branch);
    if (!saved.ok) return jsonOut(502, { ok: false, message: 'GitHub رفض الحفظ — جرّب تاني.' });
    return jsonOut(200, { ok: true, branch, message: 'الفصل اتحفظ على فرع التعديلات ومستني البوابات.' });
  }

  if (action === 'hide') {
    const data = await ghGetFile(env, NOVELS_PATH, branch);
    if (!data || !data.json) return jsonOut(502, { ok: false, message: 'مش قادرين نقرا بيانات الروايات.' });
    const novel = (data.json.novels || []).find((entry) => entry.slug === slug);
    if (!novel) return jsonOut(404, { ok: false, message: 'الرواية مش موجودة.' });
    const before = (novel.chapters || []).length;
    novel.chapters = (novel.chapters || []).filter((chapter) => Number(chapter.number) !== num);
    if (novel.chapters.length === before) return jsonOut(404, { ok: false, message: 'الفصل مش في الفهرس.' });
    const saved = await ghPutFile(env, NOVELS_PATH, data.json, 'لوحة الأدمن: شيل الفصل ' + num + ' من الفهرس (الملف باقي)', data.sha, branch);
    if (!saved.ok) return jsonOut(502, { ok: false, message: 'GitHub رفض الحفظ — جرّب تاني.' });
    return jsonOut(200, { ok: true, branch, message: 'اتشال من الفهرس — الملف لسه في الريبو.' });
  }

  if (action === 'add') {
    const title = String(input.title || '').trim().slice(0, 200);
    const paragraphs = Array.isArray(input.paragraphs) ? input.paragraphs.map((p) => String(p)) : [];
    if (!title) return jsonOut(400, { ok: false, message: 'العنوان مطلوب.' });
    if (!paragraphs.length) return jsonOut(400, { ok: false, message: 'النص فاضي.' });
    const existing = await ghGetFile(env, chapterPath, branch);
    if (existing) return jsonOut(409, { ok: false, message: 'فصل بالرقم ده موجود بالفعل.' });
    const created = await ghPutFile(env, chapterPath, { number: num, title, paragraphs }, 'لوحة الأدمن: إضافة الفصل ' + num, '', branch);
    if (!created.ok) return jsonOut(502, { ok: false, message: 'GitHub رفض إضافة الملف — جرّب تاني.' });
    const data = await ghGetFile(env, NOVELS_PATH, branch);
    if (!data || !data.json) return jsonOut(502, { ok: false, message: 'الملف اتضاف بس الفهرس مش مقروء — راجع الفرع.' });
    const novel = (data.json.novels || []).find((entry) => entry.slug === slug);
    if (!novel) return jsonOut(404, { ok: false, message: 'الرواية مش موجودة.' });
    const today = new Date().toISOString().slice(0, 10);
    novel.chapters = (novel.chapters || []).concat([{ number: num, title, date: today, file: `${slug}/ch-${num}.json` }]);
    novel.chapters.sort((a, b) => Number(a.number) - Number(b.number));
    novel.updated = today;
    const saved = await ghPutFile(env, NOVELS_PATH, data.json, 'لوحة الأدمن: إضافة الفصل ' + num + ' للفهرس', data.sha, branch);
    if (!saved.ok) return jsonOut(502, { ok: false, message: 'الملف اتضاف والفهرس فشل — راجع الفرع.' });
    return jsonOut(200, { ok: true, branch, message: 'الفصل اتضاف على فرع التعديلات ومستني البوابات.' });
  }

  return jsonOut(400, { ok: false, message: 'إجراء غير معروف.' });
}

/* ---------- المسار الرئيسي ---------- */

export default {
  async fetch(request, env) {
    const password = env.SITE_PASS;
    if (!password) {
      return noticePage('الموقع مقفول', 'ناقص ضبط كلمة السر في إعدادات المشروع.', 500);
    }

    const url = new URL(request.url);
    // سلاش في الآخر ما يفرقش: /login/ = /login (كانت بترجّع 404)
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;

    if (path === '/logout') {
      return new Response(null, {
        status: 302,
        headers: withSecurity({ Location: '/login', 'Set-Cookie': cookieHeader('', 0), 'cache-control': 'no-store' }),
      });
    }

    if (path === '/login') {
      if (request.method === 'POST') {
        if (!isSameOriginWrite(request, url)) {
          return noticePage('طلب مرفوض', 'الطلب ده مش جاي من صفحات الموقع.', 403);
        }
        let form;
        try {
          form = await request.formData();
        } catch (error) {
          return loginPage(env, { error: 'الطلب مش مفهوم. جرّب تاني.' });
        }
        const given = String(form.get('password') || '');
        const next = safeNext(String(form.get('next') || '/'));

        const attemptKeyValue = await attemptKey(request, password);
        // الحجب قبل المقارنة: محاولة من شبكة محجوبة ما بتوصلش لكلمة السر خالص،
        // وإلا التخمين بيكمل والحجب مجرد رسالة.
        const blockedFor = loginBlocked(attemptKeyValue) || globalBlocked();
        if (blockedFor) {
          return loginPage(env, {
            error: `محاولات دخول كتير من الشبكة دي. جرّب تاني بعد ${Math.ceil(blockedFor / 60)} دقيقة.`,
            next,
            status: 429,
            retryAfter: blockedFor,
          });
        }
        const correct = timingSafeEqual(given, password);

        if (correct) {
          loginFails.delete(attemptKeyValue);
          const session = await sessionToken(PASSWORD_UID, password);
          return new Response(null, {
            status: 302,
            headers: withSecurity({
              Location: next,
              'Set-Cookie': cookieHeader(session.token, SESSION_SECONDS),
              'cache-control': 'no-store',
            }),
          });
        }
        noteLoginFail(attemptKeyValue);
        return loginPage(env, { error: 'كلمة السر غلط. جرّب تاني.', next });
      }

      if (await readSession(request, password)) {
        return new Response(null, { status: 302, headers: withSecurity({ Location: safeNext(url.searchParams.get('next')), 'cache-control': 'no-store' }) });
      }
      const code = String(url.searchParams.get('error') || '');
      return loginPage(env, {
        next: safeNext(url.searchParams.get('next')),
        error: LOGIN_ERRORS[code] || '',
      });
    }

    const session = await readSession(request, password);

    if (path === '/admin-unlock') {
      const next = safeNext(url.searchParams.get('next') || (request.method === 'POST' ? '' : '/'));
      if (request.method === 'POST') {
        if (!isSameOriginWrite(request, url)) {
          return noticePage('طلب مرفوض', 'الطلب ده مش جاي من صفحات الموقع.', 403);
        }
        let form;
        try {
          form = await request.formData();
        } catch (error) {
          return adminUnlockPage(env, { error: 'الطلب مش مفهوم. جرّب تاني.', next });
        }
        const given = String(form.get('password') || '');
        const wantNext = safeNext(String(form.get('next') || '/'));
        // نفس حارس الدخول: الحجب قبل المقارنة، والمحاولات الغلط بتتحسب.
        const unlockKey = await attemptKey(request, password);
        const unlockBlocked = loginBlocked(unlockKey) || globalBlocked();
        if (unlockBlocked) {
          return adminUnlockPage(env, {
            error: `محاولات كتير. جرّب تاني بعد ${Math.ceil(unlockBlocked / 60)} دقيقة.`,
            next: wantNext,
          });
        }
        if (timingSafeEqual(given, password)) {
          loginFails.delete(unlockKey);
          const adminSession = await sessionToken(PASSWORD_UID, password);
          return new Response(null, {
            status: 302,
            headers: withSecurity({ Location: wantNext, 'Set-Cookie': cookieHeader(adminSession.token, SESSION_SECONDS), 'cache-control': 'no-store' }),
          });
        }
        noteLoginFail(unlockKey);
        return adminUnlockPage(env, { error: 'كلمة السر غلط. مش هتبقى أدمن.', next: wantNext });
      }
      return adminUnlockPage(env, { next });
    }

    if (path === '/auth/google/start') return await startGoogle(env, url);
    if (path === '/auth/google/callback') return await googleCallback(request, env, url);

    const user = await currentUser(env, session);

    // مين أنا؟ بترد للزوّار كمان (signedIn: false) — الصفحات بتستخدمها عشان ترسم زر الدخول/الاسم.
    // سياسة الخصوصية: عامة دايمًا (جوجل بتطلب رابط شغّال من غير بوابة)، ومفيش عليها كاش.
    if (path === '/privacy' || path === '/privacy/') {
      return privacyPage();
    }

    if (path === '/api/me') {
      return jsonOut(200, user
        ? { ok: true, signedIn: true, name: user.name, email: user.email || '', role: isAdmin(user) ? 'admin' : 'reader' }
        : { ok: true, signedIn: false, name: '', email: '', role: '' });
    }

    if (path === '/api/favorites' || path === '/api/favorites/sync') {
      if (!user) return jsonOut(401, { ok: false, message: 'سجّل دخول الأول عشان تحفظ في المفضلة.' });
      if (request.method !== 'GET' && !isSameOriginWrite(request, url)) {
        return jsonOut(403, { ok: false, message: 'الطلب ده مش جاي من صفحات الموقع.' });
      }
      return await favoritesRoute(request, env, user, url);
    }

    // إعدادات القراءة وموضع القراءة على الحساب
    if (path === '/api/settings' || path === '/api/position') {
      if (!user) return jsonOut(401, { ok: false, message: 'سجّل دخول الأول عشان تتحفظ إعداداتك على حسابك.' });
      if (request.method !== 'GET' && !isSameOriginWrite(request, url)) {
        return jsonOut(403, { ok: false, message: 'الطلب ده مش جاي من صفحات الموقع.' });
      }
      return path === '/api/settings'
        ? await settingsRoute(request, env, user)
        : await positionRoute(request, env, user, url);
    }

    // التعليقات بتمشي على بروكسي للـWorker — مفيش أي طلب من الصفحة لسيرفر تاني
    if (/^\/api\/(comments|health|progress)/.test(path)) {
      if (request.method !== 'GET' && !isSameOriginWrite(request, url)) {
        return apiJson(403, 'الطلب ده مش جاي من صفحات الموقع.');
      }
      if (request.method !== 'GET' && !user) {
        return apiJson(401, 'سجّل دخول الأول عشان تعلّق أو تبلّغ.');
      }
      return await proxyComments(request, env, user);
    }

    if (path === '/api/admin' || path.indexOf('/api/admin/') === 0) {
      if (!isAdmin(user)) {
        return jsonOut(403, { ok: false, message: 'الصفحة دي للمسؤول بس.' });
      }
      if (request.method !== 'GET' && !isSameOriginWrite(request, url)) {
        return jsonOut(403, { ok: false, message: 'الطلب ده مش جاي من صفحات الموقع.' });
      }
      // شاشات اللوحة اللي بتقرا من D1 مباشرة (قراءة بس)
      if (path === '/api/admin/chapters' && request.method === 'GET') {
        return url.searchParams.get('slug') ? await adminChapterList(env, url) : await adminNovelsState(env);
      }
      if (path === '/api/admin/chapter' && request.method === 'GET') return await adminChapterRead(env, url);
      if (path === '/api/admin/chapters' && request.method === 'POST') return await adminChapterSave(request, env);
      if (path === '/api/admin/novels' && request.method === 'GET') return await adminNovelsState(env);
      if (path === '/api/admin/novels' && request.method === 'POST') return await saveNovelEdit(request, env);
      if (path === '/api/admin/settings' && request.method === 'GET') return await adminSettings(env);
      if (path === '/api/admin/settings' && request.method === 'POST') return await saveAdminSettings(request, env);
      if (path === '/api/admin/users' && request.method === 'GET') return await adminUsers(env, url);
      if (path === '/api/admin/reading' && request.method === 'GET') return await adminReading(env, url);
      if (path === '/api/admin/stats' && request.method === 'GET') return await adminStats(env);
      return await proxyComments(request, env, user);
    }

    if (path === '/admin' || path.indexOf('/admin/') === 0) {
      if (!isAdmin(user)) {
        // داخل بحساب قارئ؟ لو رحّدناه على /login، صفحة الدخول بترجّعه على /admin/
        // تاني (لأنه مسجّل دخول) فالنتيجة لفة ERR_TOO_MANY_REDIRECTS. فبنقوله هنا
        // على طول إن الصفحة للمسؤول بس.
        if (user) {
          return noticePage(
            'الصفحة دي للمسؤول بس',
            'الحساب اللي داخل مش حساب المسؤول. <a href="/" style="color:#1f5fd0">ارجع للرئيسية</a>',
            403,
          );
        }
        return new Response(null, {
          status: 302,
          headers: withSecurity({ Location: `/login/?next=${encodeURIComponent('/admin/')}`, 'cache-control': 'no-store' }),
        });
      }
      return adminPage(user, path.replace(/^\/admin\/?/, '').replace(/\/$/, '') || 'comments');
    }

    // إعدادات الموقع العامة — الصفحات بتقراها وقت التشغيل
    if (path === '/api/site-config' && request.method === 'GET') {
      return jsonOut(200, { ok: true, settings: await readSiteSettings(env) });
    }

    // وضع الصيانة: كل الصفحات بترجّع شاشة صيانة، والمسؤول بيدخل عادي.
    // الملفات الثابتة (CSS/JS/الصور) مش بتتقفل عشان شاشة الصيانة نفسها تشتغل.
    if (request.method === 'GET' && !isAdmin(user) && !/^\/(assets|covers)\//.test(path) && path !== '/sw.js' && path !== '/manifest.webmanifest') {
      const siteSettings = await readSiteSettings(env);
      if (siteSettings.maintenance === '1') return maintenancePage();
    }

    // القراءة مفتوحة للزوّار (PUBLIC_READING=off بيرجّع القفل القديم على كل حاجة).
    const publicReading = String(env.PUBLIC_READING || 'on') !== 'off';
    if (!publicReading && !user) {
      // مسارات الـAPI بترد JSON مش تحويل لصفحة الدخول
      if (path === '/api' || path.indexOf('/api/') === 0) {
        return apiJson(401, 'لازم تدخل الموقع الأول.');
      }
      const target = path + url.search;
      return new Response(null, {
        status: 302,
        headers: withSecurity({ Location: `/login?next=${encodeURIComponent(target)}`, 'cache-control': 'no-store' }),
      });
    }

    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    // لما الموقع يبقى عام ومفتوح لجوجل، الـnoindex بيتشال من الهيدر كمان مش من robots.txt بس.
    if (publicReading) headers.delete('x-robots-tag');
    else headers.set('x-robots-tag', 'noindex, nofollow, noarchive, nosnippet');
    if (!path.startsWith('/assets/')) {
      // صفحات التنقل الأربعة بس بتخرج من no-store عشان كروم يقدر يعمل prerender
      // (كروم بيرفض prerender لأي مستند بـno-store). لسه private ولسه بتتأكد من
      // السيرفر في كل تنقل (no-cache)، فمفيش كاش مشترك ومفيش محتوى قديم.
      headers.set('cache-control', PRERENDER_PATHS.has(path) ? 'private, no-cache' : 'private, no-store');
    }
    return new Response(response.body, { status: response.status, headers });
  },
};
