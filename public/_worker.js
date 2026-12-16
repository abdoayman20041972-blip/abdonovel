// قفل الموقع: صفحة دخول بتصميم الموقع + كوكي HttpOnly موقّع بـ HMAC.
// كلمة السر بتتقرأ من متغير البيئة SITE_PASS — مش في الكود.
// (SITE_USER لسه متسجل في إعدادات المشروع بس مش مستخدم: الدخول بكلمة سر واحدة.)

const COOKIE = 'abdonovel_session';
const SESSION_SECONDS = 60 * 60 * 24 * 30; // 30 يوم

const enc = new TextEncoder();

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

function cookieHeader(value, maxAge, secure) {
  return [
    `${COOKIE}=${value}`,
    'Path=/',
    'HttpOnly',
    secure ? 'Secure' : '',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ].filter(Boolean).join('; ');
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
  return raw;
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

async function loginPage(env, { error = '', next = '/' } = {}) {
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
<title>دخول — Abdo Novel</title>
<link rel="icon" href="${icon}">
<style>${css}</style>
</head>
<body>
<main class="card">
  <a class="brand" href="/login">Abdo Novel</a>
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
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow, noarchive',
      'x-frame-options': 'DENY',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': `default-src 'none'; style-src ${hash}; font-src data:; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    },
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
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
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
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex, nofollow',
    },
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

/* ---------- فحص جاهزية مفتاح GitHub (مسار إداري، بيتطلب جلسة زي أي /api) ---------- */
// بيرد بحالة بس: ok / missing / denied / unreachable — مفيش أي قيمة سرية في الرد.

function healthJson(payload) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

async function githubHealth(env) {
  const token = String(env.GITHUB_TOKEN || '');
  const repo = String(env.GITHUB_REPO || '');
  const branch = String(env.GITHUB_BRANCH || '');
  const out = {
    ok: true,
    github: 'missing',
    token: token ? 'set' : 'missing',
    repo: repo || null,
    branch: branch || null,
  };

  if (!token || !repo) return healthJson(out);

  const headers = {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'user-agent': 'abdonovel-health',
  };

  let repoRes;
  try {
    repoRes = await fetch(`https://api.github.com/repos/${repo}`, { headers });
  } catch (error) {
    out.github = 'unreachable';
    return healthJson(out);
  }

  if (repoRes.status !== 200) {
    out.github = 'denied';
    out.status = repoRes.status;
    return healthJson(out);
  }

  out.github = 'ok';

  if (branch) {
    try {
      const branchRes = await fetch(`https://api.github.com/repos/${repo}/branches/${encodeURIComponent(branch)}`, { headers });
      out.branch_ok = branchRes.status === 200;
    } catch (error) {
      out.branch_ok = false;
    }
  }

  return healthJson(out);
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
    const secure = url.protocol === 'https:';

    if (path === '/logout') {
      return new Response(null, {
        status: 302,
        headers: { Location: '/login', 'Set-Cookie': cookieHeader('', 0, secure), 'cache-control': 'no-store' },
      });
    }

    if (path === '/login') {
      if (request.method === 'POST') {
        let form;
        try {
          form = await request.formData();
        } catch (error) {
          return loginPage(env, { error: 'الطلب مش مفهوم. جرّب تاني.' });
        }
        const given = String(form.get('password') || '');
        const next = safeNext(String(form.get('next') || '/'));

        if (timingSafeEqual(given, password)) {
          const exp = Date.now() + SESSION_SECONDS * 1000;
          const token = `${exp}.${await sign(password, String(exp))}`;
          return new Response(null, {
            status: 302,
            headers: {
              Location: next,
              'Set-Cookie': cookieHeader(token, SESSION_SECONDS, secure),
              'cache-control': 'no-store',
            },
          });
        }
        return loginPage(env, { error: 'كلمة السر غلط. جرّب تاني.', next });
      }

      if (await readSession(request, password)) {
        return new Response(null, { status: 302, headers: { Location: safeNext(url.searchParams.get('next')), 'cache-control': 'no-store' } });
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
        headers: { Location: `/login?next=${encodeURIComponent(target)}`, 'cache-control': 'no-store' },
      });
    }

    // فحص جاهزية مفتاح GitHub: بيرد بحالة بس (ok / missing / denied) من غير أي قيمة سرية
    if (path === '/api/admin/github') {
      return await githubHealth(env);
    }

    // التعليقات بتمشي على بروكسي للـWorker — مفيش أي طلب من الصفحة لسيرفر تاني
    if (/^\/api\/(comments|health)/.test(path)) {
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
