// قفل الموقع: صفحة دخول بتصميم الموقع + كوكي HttpOnly موقّع بـ HMAC.
// كلمة السر بتتقرأ من متغير البيئة SITE_PASS — مش في الكود.
// (SITE_USER لسه متسجل في إعدادات المشروع بس مش مستخدم: الدخول بكلمة سر واحدة.)

// بادئة __Host- بتخلي المتصفح يرفض أي كوكي بنفس الاسم جاي من دومين فرعي أو من غير Secure —
// يعني مفيش حد يقدر يزرع كوكي جلسة من subdomain أو من http. شرطها: Secure + Path=/ + مفيش Domain.
const COOKIE = '__Host-abdonovel_session';
const SESSION_SECONDS = 60 * 60 * 24 * 30; // 30 يوم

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

// معرّف الحساب: الموقع بكلمة سر واحدة، فالحساب هو صاحب الكلمة.
// المعرّف مشتق من كلمة السر (SHA-256 مختصر) فبيبقى نفسه على كل الأجهزة،
// ولو كلمة السر اتغيرت بيتغير معاها — أول ما يبقى في حسابات حقيقية، ده بيتبدّل بـid الحساب.
async function accountId(password) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode('foxnov-account:' + String(password)));
  return 'u_' + toBase64Url(digest).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 22);
}

function cookieHeader(value, maxAge) {
  // Secure دايمًا: بادئة __Host- بترفض الكوكي من غيرها، والموقع https أصلاً (http بيتحوّل 301)
  return [
    `${COOKIE}=${value}`,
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

async function readSession(request, secret) {
  const raw = readCookie(request.headers.get('Cookie') || '')[COOKIE];
  if (!raw) return false;
  const [exp, signature] = raw.split('.');
  if (!exp || !signature || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < Date.now()) return false;
  return timingSafeEqual(signature, await sign(secret, exp));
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

async function fontDataUri(env, path) {
  if (fontCache.has(path)) return fontCache.get(path);
  const response = await env.ASSETS.fetch(new Request(`https://assets.internal${path}`));
  if (!response.ok) return '';
  const uri = `data:font/woff2;base64,${toBase64(await response.arrayBuffer())}`;
  fontCache.set(path, uri);
  return uri;
}

/* ---------- صفحة الدخول ---------- */

function loginCss(kufi, latin) {
  return `
@font-face{font-family:"Kufi";src:url(${kufi}) format("woff2");font-weight:400 700;font-display:swap}
@font-face{font-family:"Brand";src:url(${latin}) format("woff2");font-weight:400 700;font-display:swap;unicode-range:U+0020-007E}
:root{color-scheme:light;--paper:#f7f1e6;--surface:#fffdf8;--ink:#221e19;--ink-2:#5d5446;--ink-3:#8b8171;--line:#e3d8c5;--accent:#8d4b2c;--accent-ink:#fff;--danger:#a3361f;--danger-wash:#f7e4de}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--paper:#131110;--surface:#1d1916;--ink:#e9e1d3;--ink-2:#b3a794;--ink-3:#8a8071;--line:#302923;--accent:#d69a70;--accent-ink:#1a1210;--danger:#f0a08a;--danger-wash:#2b1a15;--input:#241f1b}}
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
`.trim();
}

async function loginPage(env, { error = '', next = '/', status = 200, retryAfter = 0 } = {}) {
  const [kufi, latin] = await Promise.all([
    fontDataUri(env, '/assets/fonts/kufi-regular.woff2'),
    fontDataUri(env, '/assets/fonts/latin.woff2'),
  ]);
  const css = loginCss(kufi, latin);
  const hash = `'sha256-${toBase64(await crypto.subtle.digest('SHA-256', enc.encode(css)))}'`;
  const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23241d19'/%3E%3Cpath d='M32 14l9 18-9 18-9-18z' fill='%23e7d6b8'/%3E%3C/svg%3E";

  const html = `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<title>دخول — FoxNov</title>
<link rel="icon" href="${icon}">
<style>${css}</style>
</head>
<body>
<main class="card">
  <a class="brand" href="/login">FoxNov</a>
  <h1>الموقع مقفول</h1>
  <p class="sub">اكتب كلمة السر عشان تفتح المكتبة.</p>
  ${error ? `<p class="error" role="alert">${error}</p>` : ''}
  <form method="post" action="/login">
    <input type="hidden" name="next" value="${next.replace(/"/g, '&quot;')}">
    <label for="password">كلمة السر</label>
    <input id="password" name="password" type="password" required autofocus autocomplete="current-password" spellcheck="false" dir="ltr">
    <button type="submit">دخول</button>
  </form>
  <p class="hint">مش معاك كلمة السر؟ اطلبها من صاحب الموقع.</p>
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

async function proxyComments(request, env) {
  const base = String(env.COMMENTS_API || '').replace(/\/+$/, '');
  if (!base || !env.COMMENTS_KEY) {
    return apiJson(503, 'التعليقات مش متظبطة على السيرفر لسه.');
  }
  if (request.method !== 'GET' && request.method !== 'POST') {
    return apiJson(405, 'الطلب ده مش مسموح.');
  }

  let body;
  if (request.method === 'POST') {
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
  // تقدّم القراءة مربوط بالحساب: معرّف الحساب بيتحسب هنا بعد التحقق من الـsession،
  // ومش بييجي من المتصفح عشان محدش يقدر يكتب في سجل حساب تاني.
  if (url.pathname.indexOf('/api/progress') === 0) {
    headers.set('x-user-id', await accountId(env.SITE_PASS));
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

/* ---------- المسار الرئيسي ---------- */

export default {
  async fetch(request, env) {
    const password = env.SITE_PASS;
    if (!password) {
      return noticePage('الموقع مقفول', 'ناقص ضبط كلمة السر في إعدادات المشروع.', 500);
    }

    const url = new URL(request.url);
    const path = url.pathname;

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
        // مقارنة ببصمة ثابتة الطول: طول كلمة السر الصح مبيتسرّبش من زمن الرد
        const sha256b64 = async (v) => toBase64(await crypto.subtle.digest('SHA-256', enc.encode(v)));
        const correct = timingSafeEqual(await sha256b64(given), await sha256b64(password));

        // الحجب بيتطبق على المحاولات الغلط بس: صاحب الموقع بكلمة السر الصح بيدخل دايمًا،
        // حتى لو حد تاني كان بيخمّن من نفس الشبكة أو من شبكات كتير (مفيش قفل على الحساب).
        if (!correct) {
          const blockedFor = loginBlocked(attemptKeyValue) || globalBlocked();
          if (blockedFor) {
            return loginPage(env, {
              error: `محاولات دخول كتير من الشبكة دي. جرّب تاني بعد ${Math.ceil(blockedFor / 60)} دقيقة.`,
              next,
              status: 429,
              retryAfter: blockedFor,
            });
          }
        }

        if (correct) {
          loginFails.delete(attemptKeyValue);
          const exp = Date.now() + SESSION_SECONDS * 1000;
          const token = `${exp}.${await sign(password, String(exp))}`;
          return new Response(null, {
            status: 302,
            headers: withSecurity({
              Location: next,
              'Set-Cookie': cookieHeader(token, SESSION_SECONDS),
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
      return loginPage(env, { next: safeNext(url.searchParams.get('next')) });
    }

    if (!(await readSession(request, password))) {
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

    // التعليقات بتمشي على بروكسي للـWorker — مفيش أي طلب من الصفحة لسيرفر تاني
    if (/^\/api\/(comments|health|progress)/.test(path)) {
      if (request.method !== 'GET' && !isSameOriginWrite(request, url)) {
        return apiJson(403, 'الطلب ده مش جاي من صفحات الموقع.');
      }
      return await proxyComments(request, env);
    }

    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set('x-robots-tag', 'noindex, nofollow, noarchive, nosnippet');
    if (!path.startsWith('/assets/')) {
      headers.set('cache-control', 'private, no-store');
    }
    return new Response(response.body, { status: response.status, headers });
  },
};
