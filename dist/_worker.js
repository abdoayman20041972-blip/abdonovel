// قفل الموقع بكلمة سر (HTTP Basic Auth) على Cloudflare Pages.
// المستخدم وكلمة السر بيتقرأوا من متغيرات البيئة SITE_USER و SITE_PASS — مش من الكود.

function timingSafeEqual(a, b) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}

function page(title, text, status) {
  const html = `<!doctype html><html lang="ar-EG" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f7f1e6;color:#221e19;
font-family:system-ui,"Noto Kufi Arabic",sans-serif;text-align:center;padding:2rem}
h1{font-size:1.3rem;margin:0 0 .6rem}p{margin:0;color:#5d5446;font-size:.95rem}</style></head>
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

function unauthorized() {
  return new Response('محتاج كلمة سر.', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="salma", charset="UTF-8"',
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export default {
  async fetch(request, env) {
    const user = env.SITE_USER;
    const pass = env.SITE_PASS;

    if (!user || !pass) {
      return page('الموقع مقفول', 'ناقص ضبط اسم المستخدم وكلمة السر في إعدادات المشروع.', 500);
    }

    const header = request.headers.get('Authorization') || '';
    if (!header.startsWith('Basic ')) return unauthorized();

    let decoded = '';
    try {
      const bytes = Uint8Array.from(atob(header.slice(6).trim()), (c) => c.charCodeAt(0));
      decoded = new TextDecoder().decode(bytes);
    } catch (error) {
      return unauthorized();
    }

    const split = decoded.indexOf(':');
    if (split < 0) return unauthorized();

    const givenUser = decoded.slice(0, split);
    const givenPass = decoded.slice(split + 1);
    const okUser = timingSafeEqual(givenUser, user);
    const okPass = timingSafeEqual(givenPass, pass);
    if (!okUser || !okPass) return unauthorized();

    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set('x-robots-tag', 'noindex, nofollow, noarchive, nosnippet');
    return new Response(response.body, { status: response.status, headers });
  },
};
