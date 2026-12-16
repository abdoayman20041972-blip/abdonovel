// تعليقات FoxNov — Cloudflare Worker + D1
// ============================================================
// كل الطلبات بتيجي من الموقع (Pages) عن طريق /api/* — البروكسي اللي في public/_worker.js.
// مفيش أي وصول مباشر من المتصفح: هيدر X-Site-Key بمفتاح مشترك هو اللي بيفتح الباب،
// ولو المفتاح مش مظبوط الطلب بيترفض قبل أي قراءة أو كتابة.
//
// القاعدة الأساسية: الـWorker مبيرجّعش HTML خالص، بيرجّع JSON بس،
// والواجهة بترسم بـ textContent. فالـXSS مقفول من الطرفين: مفيش وسم HTML بيتفسّر هنا ولا هناك.
//
// المسارات:
//   GET  /api/comments?novel=<slug>&chapter=<n>   قايمة تعليقات فصل
//   GET  /api/comments/counts?novel=<slug>        عدّاد تعليقات كل فصل في رواية
//   POST /api/comments                            تعليق جديد {novel, chapter, name, body, parent_id?}
//   POST /api/comments/report                     إبلاغ عن تعليق {id}

const LIMITS = {
  nameMin: 2,
  nameMax: 24,
  bodyMin: 2,
  bodyMax: 800,
  gapSeconds: 15,   // أقصر مسافة بين تعليقين من نفس الجهاز
  perHour: 8,
  perDay: 30,
  reportGapSeconds: 3,
  reportsPerHour: 20,
  listLimit: 300,
  maxBodyBytes: 4096,
  hideAfterReports: 5,   // عدد أجهزة مختلفة تبلّغ عن نفس التعليق قبل ما يتخفي من العرض العام
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CHAPTER = /^[0-9]{1,5}$/;

/* ---------- أدوات ---------- */

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

function fail(status, code, message) {
  return json({ ok: false, error: code, message }, status);
}

function timingSafeEqual(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// بصمة الجهاز: IP + ملح سري. الـIP الخام عمره ما بيتخزن ولا بيترجع.
// الملح إجباري ومفيش قيمة افتراضية: لو وقع على مفتاح معروف (أو نص ثابت في الكود) أي حد يقدر
// يعمل قاموس IP → بصمة ويوصل لنفس البصمات، وده بيكسر الغرض من التخزين المجزّأ.
function saltOf(env) {
  const salt = typeof env.IP_SALT === 'string' ? env.IP_SALT.trim() : '';
  if (salt.length < 16) return '';
  // الطول لوحده مش دليل: «aaaaaaaaaaaaaaaa» ملح ضعيف. لازم تنوّع حروف معقول.
  // التوليد الصح: openssl rand -hex 32
  const distinct = new Set(salt).size;
  return distinct >= 8 ? salt : '';
}

async function fingerprint(request, env) {
  const ip = request.headers.get('X-Client-IP') || request.headers.get('CF-Connecting-IP') || '';
  return sha256(`${saltOf(env)}:${ip}`);
}

// تنظيف النص: نشيل محارف التحكم، نوحّد السطور، نطوي المسافات، ونقصّ الأطراف.
// مبنشيلش ولا بنبدّل أي حرف من كلام المستخدم — التهريب بيحصل وقت العرض (textContent).
function cleanText(value, max) {
  let text = String(value ?? '');
  text = text.replace(/\r\n?/g, '\n');
  text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  text = text.replace(/[ \t\u00A0]+/g, ' ');
  text = text.replace(/ *\n */g, '\n');
  text = text.replace(/\n{3,}/g, '\n\n');
  text = text.trim();
  return text.length > max ? text.slice(0, max) : text;
}

function normalizeSlug(value) {
  const slug = String(value ?? '').trim().toLowerCase();
  return SLUG.test(slug) ? slug : '';
}

function normalizeChapter(value) {
  const chapter = String(value ?? '').trim();
  return CHAPTER.test(chapter) ? chapter : '';
}

function nowIso() {
  return new Date().toISOString();
}

function secondsAgoIso(seconds) {
  return new Date(Date.now() - seconds * 1000).toISOString();
}

// أقصى عدد روابط في التعليق — السبام غالبًا روابط
function countLinks(text) {
  return (text.match(/https?:\/\//gi) || []).length;
}

/* ---------- قراءة الطلبات ---------- */

async function readJsonBody(request) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > LIMITS.maxBodyBytes) return { error: 'too_large' };
  let raw;
  try {
    raw = await request.text();
  } catch (error) {
    return { error: 'bad_body' };
  }
  if (raw.length > LIMITS.maxBodyBytes) return { error: 'too_large' };
  try {
    const parsed = JSON.parse(raw || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { error: 'bad_body' };
    return { data: parsed };
  } catch (error) {
    return { error: 'bad_body' };
  }
}

/* ---------- المسارات ---------- */

async function listComments(env, url) {
  const novel = normalizeSlug(url.searchParams.get('novel'));
  const chapter = normalizeChapter(url.searchParams.get('chapter'));
  if (!novel || !chapter) return fail(400, 'bad_query', 'محتاجين اسم الرواية ورقم الفصل.');

  const rows = await env.DB.prepare(
    `SELECT id, parent_id, author_name, body, created_at
       FROM comments
      WHERE novel_slug = ?1 AND chapter_slug = ?2 AND status = 'published'
      ORDER BY created_at DESC, id DESC
      LIMIT ?3`,
  ).bind(novel, chapter, LIMITS.listLimit).all();

  const all = (rows.results || []).map((row) => ({
    id: row.id,
    parent_id: row.parent_id ?? null,
    name: row.author_name,
    body: row.body,
    created_at: row.created_at,
  }));

  // التعليقات الرئيسية الأحدث الأول، والردود تحت كل تعليق بالترتيب الزمني
  const byId = new Map(all.map((item) => [item.id, { ...item, replies: [] }]));
  const roots = [];
  for (const item of all) {
    const node = byId.get(item.id);
    if (item.parent_id && byId.has(item.parent_id)) {
      byId.get(item.parent_id).replies.push(node);
    } else if (!item.parent_id) {
      roots.push(node);
    }
    // رد أبوه مخفي أو مش موجود بيتساب بره — أحسن من رد معلّق في الهوا
  }
  for (const root of roots) root.replies.reverse();

  return json({ ok: true, comments: roots, total: all.length });
}

async function chapterCounts(env, url) {
  const novel = normalizeSlug(url.searchParams.get('novel'));
  if (!novel) return fail(400, 'bad_query', 'محتاجين اسم الرواية.');

  const rows = await env.DB.prepare(
    `SELECT chapter_slug, COUNT(*) AS n
       FROM comments
      WHERE novel_slug = ?1 AND status = 'published'
      GROUP BY chapter_slug`,
  ).bind(novel).all();

  const counts = {};
  for (const row of rows.results || []) counts[row.chapter_slug] = Number(row.n) || 0;
  return json({ ok: true, counts });
}

async function createComment(request, env) {
  const body = await readJsonBody(request);
  if (body.error === 'too_large') return fail(413, 'too_large', 'النص أطول من المسموح.');
  if (body.error) return fail(400, 'bad_body', 'الطلب مش مفهوم.');

  const novel = normalizeSlug(body.data.novel);
  const chapter = normalizeChapter(body.data.chapter);
  if (!novel || !chapter) return fail(400, 'bad_query', 'محتاجين اسم الرواية ورقم الفصل.');

  const name = cleanText(body.data.name, LIMITS.nameMax + 1);
  const text = cleanText(body.data.body, LIMITS.bodyMax + 1);
  if (name.length < LIMITS.nameMin) return fail(400, 'name_short', 'الاسم قصير أوي (حرفين على الأقل).');
  if (name.length > LIMITS.nameMax) return fail(400, 'name_long', `الاسم أطول من ${LIMITS.nameMax} حرف.`);
  if (text.length < LIMITS.bodyMin) return fail(400, 'body_short', 'اكتب تعليق أطول من كده.');
  if (text.length > LIMITS.bodyMax) return fail(400, 'body_long', `التعليق أطول من ${LIMITS.bodyMax} حرف.`);
  if (countLinks(text) > 2) return fail(400, 'too_many_links', 'التعليق فيه روابط كتير.');

  let parentId = null;
  if (body.data.parent_id !== undefined && body.data.parent_id !== null && body.data.parent_id !== '') {
    const raw = Number(body.data.parent_id);
    if (!Number.isInteger(raw) || raw <= 0) return fail(400, 'bad_parent', 'التعليق اللي بترد عليه مش موجود.');
    const parent = await env.DB.prepare(
      `SELECT id, parent_id, novel_slug, chapter_slug, status FROM comments WHERE id = ?1`,
    ).bind(raw).first();
    if (!parent || parent.novel_slug !== novel || parent.chapter_slug !== chapter || parent.status !== 'published') {
      return fail(400, 'bad_parent', 'التعليق اللي بترد عليه مش موجود.');
    }
    // مستوى واحد بس: مفيش رد على رد
    if (parent.parent_id) return fail(400, 'bad_parent', 'الرد على رد مش مسموح — رد على التعليق الأصلي.');
    parentId = parent.id;
  }

  const ipHash = await fingerprint(request, env);

  // الفحوصات التلاتة في استعلام واحد: رحلة شبكة واحدة للـD1 بدل تلات
  const limits = await env.DB.prepare(
    `SELECT
       (SELECT created_at FROM comments WHERE ip_hash = ?1 ORDER BY id DESC LIMIT 1) AS last_at,
       (SELECT COUNT(*) FROM comments WHERE ip_hash = ?1 AND created_at >= ?2) AS hour_n,
       (SELECT COUNT(*) FROM comments WHERE ip_hash = ?1 AND created_at >= ?3) AS day_n`,
  ).bind(ipHash, secondsAgoIso(3600), secondsAgoIso(86400)).first();
  if (limits?.last_at && Date.parse(limits.last_at) > Date.now() - LIMITS.gapSeconds * 1000) {
    return fail(429, 'too_fast', `استنى ${LIMITS.gapSeconds} ثانية بين تعليق وتعليق.`);
  }
  if (Number(limits?.hour_n || 0) >= LIMITS.perHour) {
    return fail(429, 'rate_hour', 'عدد تعليقاتك في الساعة الأخيرة وصل الحد. جرّب بعد شوية.');
  }
  if (Number(limits?.day_n || 0) >= LIMITS.perDay) {
    return fail(429, 'rate_day', 'عدد تعليقاتك في اليوم وصل الحد. جرّب بكرة.');
  }

  const created = nowIso();
  const inserted = await env.DB.prepare(
    `INSERT INTO comments (novel_slug, chapter_slug, parent_id, author_name, body, created_at, status, ip_hash)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'published', ?7)
     RETURNING id, created_at`,
  ).bind(novel, chapter, parentId, name, text, created, ipHash).first();

  return json({
    ok: true,
    comment: {
      id: inserted?.id ?? null,
      parent_id: parentId,
      name,
      body: text,
      created_at: inserted?.created_at || created,
    },
  }, 201);
}

async function reportComment(request, env) {
  const body = await readJsonBody(request);
  if (body.error === 'too_large') return fail(413, 'too_large', 'الطلب كبير.');
  if (body.error) return fail(400, 'bad_body', 'الطلب مش مفهوم.');

  const id = Number(body.data.id);
  if (!Number.isInteger(id) || id <= 0) return fail(400, 'bad_id', 'التعليق مش موجود.');

  const comment = await env.DB.prepare(`SELECT id, status FROM comments WHERE id = ?1`).bind(id).first();
  if (!comment) return fail(404, 'not_found', 'التعليق مش موجود.');
  // بلاغ على تعليق متخفي أو مرفوض: مفيش خطأ، بنرد 200 بهدوء
  if (comment.status !== 'published') return json({ ok: true, reported: true });

  const ipHash = await fingerprint(request, env);

  // نفس الجهاز مبيبلّغش عن نفس التعليق مرتين — الطلب التاني بيرجع نجاح من غير ما يزود العدّاد
  const already = await env.DB.prepare(
    `SELECT id FROM comment_reports WHERE comment_id = ?1 AND ip_hash = ?2 LIMIT 1`,
  ).bind(id, ipHash).first();
  if (already) return json({ ok: true, reported: true });

  const last = await env.DB.prepare(
    `SELECT created_at FROM comment_reports WHERE ip_hash = ?1 ORDER BY id DESC LIMIT 1`,
  ).bind(ipHash).first();
  if (last && Date.parse(last.created_at) > Date.now() - LIMITS.reportGapSeconds * 1000) {
    return fail(429, 'too_fast', 'استنى لحظة قبل إبلاغ تاني.');
  }
  const hour = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM comment_reports WHERE ip_hash = ?1 AND created_at >= ?2`,
  ).bind(ipHash, secondsAgoIso(3600)).first();
  if (Number(hour?.n || 0) >= LIMITS.reportsPerHour) {
    return fail(429, 'rate_hour', 'عدد الإبلاغات كتير. جرّب بعد شوية.');
  }

  // الإدخال والتحديث في دفعة واحدة (رحلة واحدة)، وRETURNING بيرجّع العدّاد الجديد للإخفاء التلقائي
  const results = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO comment_reports (comment_id, ip_hash, created_at) VALUES (?1, ?2, ?3)`,
    ).bind(id, ipHash, nowIso()),
    env.DB.prepare(`UPDATE comments SET reports = reports + 1 WHERE id = ?1 RETURNING reports`).bind(id),
  ]);
  const counted = (results && results[1] && results[1].results && results[1].results[0]) || null;

  // الإخفاء التلقائي: بيتشال من العرض العام (status) لكنه بيفضل في الداتابيز للرجوع
  let hidden = false;
  if (Number(counted?.reports || 0) >= LIMITS.hideAfterReports) {
    await env.DB.prepare(
      `UPDATE comments SET status = 'hidden' WHERE id = ?1 AND status = 'published'`,
    ).bind(id).run();
    hidden = true;
  }

  return json({ ok: true, reported: true, hidden });
}


/* ---------- آخر فصل مقروء ---------- */

// معرّف الحساب جاي من صفحة الموقع (هيدر x-user-id بعد التحقق من الـsession).
// مفيش معرّف = زائر: مالوش صف على السيرفر، تقدّمه محلي في متصفحه بس.
function userIdOf(request) {
  const value = String(request.headers.get('x-user-id') || '');
  return /^u_[A-Za-z0-9_-]{8,40}$/.test(value) ? value : null;
}

async function readProgress(request, env, url) {
  const userId = userIdOf(request);
  if (!userId) return fail(401, 'guest', 'مفيش حساب مسجّل دخول.');
  const novel = normalizeSlug(url.searchParams.get('novel'));
  if (!novel) return fail(400, 'bad_query', 'محتاجين اسم الرواية.');
  try {
    const row = await env.DB.prepare(
      `SELECT chapter_slug, updated_at FROM reading_progress WHERE user_id = ?1 AND novel_slug = ?2`,
    ).bind(userId, novel).first();
    return json({ ok: true, progress: row ? { chapter: row.chapter_slug, updated_at: row.updated_at } : null });
  } catch (error) {
    // الجدول لسه مااتعملش: بنرجع «مفيش تقدم» بدل ما نكسر الصفحة
    return json({ ok: true, progress: null });
  }
}

async function saveProgress(request, env) {
  const userId = userIdOf(request);
  if (!userId) return fail(401, 'guest', 'مفيش حساب مسجّل دخول.');
  const body = await readJsonBody(request);
  if (body.error) return fail(400, 'bad_body', 'الطلب مش مفهوم.');
  const novel = normalizeSlug(body.data.novel);
  const chapter = normalizeSlug(body.data.chapter);
  if (!novel || !chapter) return fail(400, 'bad_query', 'محتاجين اسم الرواية ورقم الفصل.');
  try {
    await env.DB.prepare(
      `INSERT INTO reading_progress (user_id, novel_slug, chapter_slug, updated_at) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(user_id, novel_slug) DO UPDATE SET chapter_slug = ?3, updated_at = ?4`,
    ).bind(userId, novel, chapter, nowIso()).run();
    return json({ ok: true });
  } catch (error) {
    return json({ ok: false, stored: false });
  }
}

/* ---------- الدخول ---------- */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (!env.SITE_KEY) {
      return fail(500, 'not_configured', 'المفتاح المشترك مش متظبط على الـWorker.');
    }
    // مفيش ملح = مفيش تخزين بصمات: بنرفض الطلب بدل ما نخزّن بصمة قابلة للتخمين
    if (!saltOf(env)) {
      return fail(500, 'not_configured', 'ملح بصمة الجهاز (IP_SALT) مش متظبط أو أقصر من 16 حرف.');
    }
    if (!timingSafeEqual(request.headers.get('X-Site-Key'), env.SITE_KEY)) {
      return fail(403, 'forbidden', 'الطلب مش من الموقع.');
    }

    try {
      if (path === '/api/comments' && request.method === 'GET') return await listComments(env, url);
      if (path === '/api/comments' && request.method === 'POST') return await createComment(request, env);
      if (path === '/api/comments/counts' && request.method === 'GET') return await chapterCounts(env, url);
      if (path === '/api/comments/report' && request.method === 'POST') return await reportComment(request, env);
      if (path === '/api/progress' && request.method === 'GET') return await readProgress(request, env, url);
      if (path === '/api/progress' && request.method === 'POST') return await saveProgress(request, env);
      if (path === '/api/health' && request.method === 'GET') return json({ ok: true });
      return fail(404, 'not_found', 'المسار مش موجود.');
    } catch (error) {
      // التفاصيل بتتكتب في لوج الـWorker بس — المتصفح بياخد رسالة عامة
      console.error('comments worker:', error && error.stack ? error.stack : error);
      return fail(500, 'server_error', 'حصل خطأ عندنا. جرّب تاني بعد شوية.');
    }
  },
};
