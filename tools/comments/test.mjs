// اختبارات الـAPI بتاعة التعليقات — من غير أي مكتبات.
// بيشغّل كود الـWorker الحقيقي (worker/src/index.js) على D1 محلي عن طريق node:sqlite.
// التشغيل من جذر الريبو:  node tools/comments/test.mjs
// (لو ظهر تحذير node:sqlite التجريبي، ده عادي: node --no-warnings tools/comments/test.mjs)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.removeAllListeners('warning'); // تحذير node:sqlite التجريبي مش مهم هنا

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const { DatabaseSync } = await import('node:sqlite');
const { default: worker } = await import(path.join(root, 'worker', 'src', 'index.js'));

/* ---------- غلاف D1 فوق node:sqlite ---------- */

class Statement {
  constructor(db, sql, args = []) {
    this.db = db;
    this.sql = sql;
    this.args = args;
  }

  bind(...args) { return new Statement(this.db, this.sql, args); }
  async first() {
    const row = this.db.prepare(this.sql).get(...this.args);
    return row === undefined ? null : row;
  }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args), success: true }; }
  async run() { return { success: true, meta: this.db.prepare(this.sql).run(...this.args) }; }
}

const raw = new DatabaseSync(':memory:');
raw.exec(fs.readFileSync(path.join(root, 'worker', 'schema.sql'), 'utf8'));
// عدّاد رحلات القاعدة: بنقيس بيه الأداء (كل prepare + كل batch = رحلة)
const dbStats = { prepares: 0, batches: 0 };
function resetDbStats() { dbStats.prepares = 0; dbStats.batches = 0; }

// غلاف D1: batch بيرجّع مصفوفة نتايج، والـRETURNING بيرجّع صفوفه في results (زي D1 الحقيقي)
const db = {
  raw,
  prepare: (sql) => { dbStats.prepares += 1; return new Statement(raw, sql); },
  batch: async (statements) => {
    dbStats.batches += 1;
    return Promise.all(statements.map((st) => (/returning/i.test(st.sql)
      ? st.all()
      : st.run().then(() => ({ results: [] })))));
  },
};

const KEY = 'test-site-key';
// الملح لازم 16 حرف وفيه تنوّع (شرط فرعه الأمان) — 'test-salt' القديم بقى مرفوض والـWorker بيرد 500
const env = { DB: db, SITE_KEY: KEY, IP_SALT: 'test-salt-0123456789abcdef' };

/* ---------- أدوات ---------- */

let passed = 0;
const failures = [];

function check(name, ok, extra) {
  if (ok) { passed += 1; return; }
  failures.push(name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 300)));
}

const { createHmac } = await import('node:crypto');

// هوية موقّعة زي ما بروكسي الموقع بيبعتها
function identity({ id = 7, name = 'قارئ', role = 'reader', sig } = {}) {
  const stamp = String(Date.now());
  const signature = sig || createHmac('sha256', KEY).update(`${id}|${name}|${role}|${stamp}`).digest('base64url');
  return {
    'X-User-Id': String(id),
    'X-User-Name': encodeURIComponent(name),
    'X-User-Role': role,
    'X-User-Ts': stamp,
    'X-User-Sig': signature,
  };
}

async function call(url, { method = 'GET', body, ip = '10.0.0.1', key = KEY, user = 'default' } = {}) {
  const headers = {};
  if (key !== null) headers['X-Site-Key'] = key;
  if (ip) headers['X-Client-IP'] = ip;
  if (user === 'default') Object.assign(headers, identity());
  else if (user) Object.assign(headers, user);
  const init = { method, headers };
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
    headers['content-type'] = 'application/json';
  }
  const response = await worker.fetch(new Request('https://comments.local' + url, init), env);
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch (error) { data = { raw: text }; }
  return { status: response.status, data, headers: response.headers };
}

const post = (body, ip) => call('/api/comments', { method: 'POST', body, ip });

/* ---------- الاختبارات ---------- */

// 0) التعليق محتاج هوية صالحة
{
  const noUser = await call('/api/comments', { method: 'POST', user: null, body: { novel: 'demo', chapter: 11, name: 'مجهول', body: 'بدون هوية' } });
  check('من غير هوية = 401', noUser.status === 401, noUser.status);
  const badUser = await call('/api/comments', { method: 'POST', user: identity({ sig: 'x'.repeat(43) }), body: { novel: 'demo', chapter: 11, name: 'مزور', body: 'توقيع غلط' } });
  check('توقيع غلط = 401', badUser.status === 401, badUser.status);
  const rows = raw.prepare('SELECT COUNT(*) AS n FROM comments').get().n;
  check('مفيش صف اتكتب من الطلبين', rows === 0, rows);
}

// 1) الحماية
check('بدون مفتاح = 403', (await call('/api/comments?novel=x&chapter=1', { key: null })).status === 403);
check('مفتاح غلط = 403', (await call('/api/comments?novel=x&chapter=1', { key: 'nope' })).status === 403);

// 2) القراءة
{
  const empty = await call('/api/comments?novel=demo&chapter=12');
  check('قايمة فاضية', empty.status === 200 && empty.data.comments.length === 0, empty.data);
  check('رد JSON من غير كاش', /application\/json/.test(empty.headers.get('content-type')) && empty.headers.get('cache-control') === 'no-store');
  check('slug غلط = 400', (await call('/api/comments?novel=..%2F..&chapter=1')).status === 400);
  check('رقم فصل غلط = 400', (await call('/api/comments?novel=demo&chapter=abc')).status === 400);
}

// 3) نشر + قراءة
{
  const created = await post({ novel: 'demo', chapter: 12, name: 'قارئ', body: 'فصل جامد' }, '10.0.1.1');
  check('نشر = 201', created.status === 201 && Number.isInteger(created.data.comment.id), created.data);
  const list = await call('/api/comments?novel=demo&chapter=12');
  check('التعليق ظاهر بالاسم والنص', list.data.comments.length === 1 && list.data.comments[0].name === 'قارئ' && list.data.comments[0].body === 'فصل جامد', list.data);
  check('مفيش IP في الرد', !JSON.stringify(list.data).includes('10.0.1.1'));
}

// 4) نص خبيث بيتخزن ويتعرض كنص
{
  const payload = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
  const created = await post({ novel: 'demo', chapter: 13, name: '<b>اسم</b>', body: payload }, '10.0.2.1');
  check('النص الخبيث رجع زي ما هو', created.data.comment.body === payload, created.data);
  const list = await call('/api/comments?novel=demo&chapter=13');
  check('وبيرجع كنص JSON', list.data.comments[0].body === payload);
}

// 5) الحدود
check('نص أطول من 800 = 400', (await post({ novel: 'demo', chapter: 14, name: 'قارئ', body: 'ا'.repeat(801) }, '10.0.3.1')).data.error === 'body_long');
check('اسم حرف واحد = 400', (await post({ novel: 'demo', chapter: 14, name: 'ا', body: 'تعليق' }, '10.0.3.2')).data.error === 'name_short');
check('اسم أطول من 24 = 400', (await post({ novel: 'demo', chapter: 14, name: 'ا'.repeat(25), body: 'تعليق' }, '10.0.3.3')).data.error === 'name_long');
check('نص فاضي = 400', (await post({ novel: 'demo', chapter: 14, name: 'قارئ', body: '   ' }, '10.0.3.4')).status === 400);
check('روابط كتير = 400', (await post({ novel: 'demo', chapter: 14, name: 'قارئ', body: 'http://a.com http://b.com http://c.com' }, '10.0.3.5')).data.error === 'too_many_links');
check('JSON غلط = 400', (await post('not json', '10.0.3.6')).status === 400);

// 6) حدود المعدّل
{
  check('أول تعليق عدى', (await post({ novel: 'demo', chapter: 15, name: 'سريع', body: 'أول' }, '10.0.4.1')).status === 201);
  const second = await post({ novel: 'demo', chapter: 15, name: 'سريع', body: 'تاني على طول' }, '10.0.4.1');
  check('التاني على طول = 429', second.status === 429 && second.data.error === 'too_fast', second.data);

  const seed = await post({ novel: 'demo', chapter: 15, name: 'مكرر', body: 'بداية' }, '10.0.4.2');
  const hash = raw.prepare('SELECT ip_hash FROM comments WHERE id = ?').get(seed.data.comment.id).ip_hash;
  const insert = raw.prepare("INSERT INTO comments (novel_slug, chapter_slug, parent_id, author_name, body, created_at, status, ip_hash) VALUES ('demo', '15', NULL, 'مكرر', 'قديم', ?, 'published', ?)");
  for (let i = 0; i < 7; i += 1) insert.run(new Date(Date.now() - 120000).toISOString(), hash);
  const blocked = await post({ novel: 'demo', chapter: 15, name: 'مكرر', body: 'زيادة' }, '10.0.4.2');
  check('حد الساعة = 429', blocked.status === 429 && blocked.data.error === 'rate_hour', blocked.data);
}

// 7) الردود: مستوى واحد بس
{
  const parent = await post({ novel: 'demo', chapter: 20, name: 'أب', body: 'تعليق أب' }, '10.0.5.1');
  const parentId = parent.data.comment.id;
  const reply = await post({ novel: 'demo', chapter: 20, name: 'ابن', body: 'رد', parent_id: parentId }, '10.0.5.2');
  check('الرد اتنشر', reply.status === 201 && reply.data.comment.parent_id === parentId, reply.data);
  check('رد على رد = 400', (await post({ novel: 'demo', chapter: 20, name: 'حفيد', body: 'رد على رد', parent_id: reply.data.comment.id }, '10.0.5.3')).data.error === 'bad_parent');
  check('رد على تعليق فصل تاني = 400', (await post({ novel: 'demo', chapter: 21, name: 'غريب', body: 'رد', parent_id: parentId }, '10.0.5.4')).status === 400);
  const list = await call('/api/comments?novel=demo&chapter=20');
  const root = list.data.comments.find((item) => item.id === parentId);
  check('الرد جوه التعليق الأب', root && root.replies.length === 1, root);
}

// 8) الترتيب والعدّاد
{
  for (let i = 0; i < 3; i += 1) {
    await post({ novel: 'order', chapter: 3, name: 'ن' + i, body: 'تعليق ' + i }, '10.0.6.' + i);
    raw.exec("UPDATE comments SET created_at = datetime('now', '-1 hour') WHERE id = (SELECT MAX(id) FROM comments)");
  }
  const list = await call('/api/comments?novel=order&chapter=3');
  const bodies = list.data.comments.map((item) => item.body);
  check('الأحدث الأول', bodies[0] === 'تعليق 2' && bodies[2] === 'تعليق 0', bodies);
  const counts = await call('/api/comments/counts?novel=demo');
  check('العدّاد بيعد الردود', counts.data.counts['12'] === 1 && counts.data.counts['20'] === 2, counts.data);
}

// 9) الإبلاغ والإخفاء
{
  const created = await post({ novel: 'report', chapter: 1, name: 'مبلَّغ', body: 'كلام مش مناسب' }, '10.0.7.1');
  const id = created.data.comment.id;
  check('الإبلاغ نجح', (await call('/api/comments/report', { method: 'POST', body: { id }, ip: '10.0.7.2' })).data.ok === true);
  check('نفس الجهاز مبيبلّغش مرتين', (await call('/api/comments/report', { method: 'POST', body: { id }, ip: '10.0.7.2' })).data.ok === true);
  check('العدّاد اتزاد مرة واحدة', raw.prepare('SELECT reports FROM comments WHERE id = ?').get(id).reports === 1);
  check('إبلاغ عن تعليق مش موجود = 404', (await call('/api/comments/report', { method: 'POST', body: { id: 999999 }, ip: '10.0.7.3' })).status === 404);

  raw.exec("UPDATE comments SET status = 'hidden' WHERE id = " + id);
  check('المخفي مش بيظهر', (await call('/api/comments?novel=report&chapter=1')).data.comments.length === 0);
  check('المخفي مش في العدّاد', !(await call('/api/comments/counts?novel=report')).data.counts['1']);
}

// 10) البصمة مش الـIP
{
  const row = raw.prepare('SELECT ip_hash FROM comments LIMIT 1').get();
  check('ip_hash بصمة مش IP', row.ip_hash.length === 64 && !/^\d+\.\d+\.\d+\.\d+$/.test(row.ip_hash), row);
}

// 11) تنضيف محارف التحكم
{
  const created = await post({ novel: 'clean', chapter: 1, name: 'نضيف', body: 'سطر\n\n\n\nسطر تاني\u0000\u0007' }, '10.0.8.1');
  check('محارف التحكم اتشالت', created.data.comment.body === 'سطر\n\nسطر تاني', created.data.comment);
}

// 13) آخر فصل مقروء — مربوط بالحساب
{
  const A = identity({ id: 41, name: 'قارئ أ' });
  const B = identity({ id: 42, name: 'قارئ ب' });
  const empty = await call('/api/progress?novel=demo', { user: A });
  check('تقدم فاضي في الأول', empty.status === 200 && empty.data.progress === null, empty.data);
  check('زائر (من غير هوية) = 401', (await call('/api/progress?novel=demo', { user: null })).status === 401);
  check('حفظ زائر = 401', (await call('/api/progress', { method: 'POST', body: { novel: 'demo', chapter: 5 }, user: null })).status === 401);
  check('هوية بتوقيع غلط = 401', (await call('/api/progress?novel=demo', { user: identity({ id: 41, sig: 'x'.repeat(43) }) })).status === 401);
  check('حفظ تقدم = 200', (await call('/api/progress', { method: 'POST', body: { novel: 'demo', chapter: 5 }, user: A })).status === 200);
  const after = await call('/api/progress?novel=demo', { user: A });
  check('التقدم اتحفظ للحساب', after.data.progress && after.data.progress.chapter === '5', after.data);
  await call('/api/progress', { method: 'POST', body: { novel: 'demo', chapter: 9 }, user: A });
  const updated = await call('/api/progress?novel=demo', { user: A });
  check('التقدم بيتحدّث مش بيتكرر', updated.data.progress.chapter === '9', updated.data);
  check('صف واحد لكل (حساب، رواية)', raw.prepare("SELECT count(*) AS n FROM reading_progress WHERE user_id='41' AND novel_slug='demo'").get().n === 1);
  check('حساب تاني مش شايف تقدم الأول', (await call('/api/progress?novel=demo', { user: B })).data.progress === null);
  await call('/api/progress', { method: 'POST', body: { novel: 'demo', chapter: 3 }, user: B });
  check('الحسابين منفصلين', (await call('/api/progress?novel=demo', { user: A })).data.progress.chapter === '9' && (await call('/api/progress?novel=demo', { user: B })).data.progress.chapter === '3');
  check('رواية تانية مستقلة', (await call('/api/progress?novel=other', { user: A })).data.progress === null);
  check('تقدم من غير رواية = 400', (await call('/api/progress', { user: A })).status === 400);
  check('حفظ من غير فصل = 400', (await call('/api/progress', { method: 'POST', body: { novel: 'demo' }, user: A })).status === 400);
}

// 11.5) رحلات القاعدة: حدود التعليق في استعلام واحد
{
  resetDbStats();
  const created = await post({ novel: 'perf', chapter: 1, name: 'قارئ', body: 'قياس' }, '10.0.9.1');
  check('تعليق واحد = استعلامين بس (حدود + إدراج)', created.status === 201 && dbStats.prepares === 2, dbStats);
}

// 11.6) الإبلاغ: إدخال + تحديث العدّاد في دفعة واحدة
{
  const created = await post({ novel: 'perf2', chapter: 1, name: 'قارئ', body: 'قياس إبلاغ' }, '10.0.9.2');
  const id = created.data.comment.id;
  resetDbStats();
  const report = await call('/api/comments/report', { method: 'POST', body: { id }, ip: '10.0.9.3' });
  check('الإبلاغ في دفعة واحدة (batch=1)', report.status === 200 && dbStats.batches === 1, dbStats);
  check('العدّاد اتزاد في نفس الدفعة', raw.prepare('SELECT reports FROM comments WHERE id = ?').get(id).reports === 1);
}

// 12) مسارات غلط
check('مسار مجهول = 404', (await call('/api/whatever')).status === 404);
// DELETE مسار حقيقي (حذف التعليق) — من غير id بيرفض بـ400، مش 404
check('DELETE من غير id = 400', (await call('/api/comments', { method: 'DELETE' })).status === 400);
check('health ok', (await call('/api/health')).data.ok === true);

/* ---------- النتيجة ---------- */

console.log('نجح: ' + passed);
if (failures.length) {
  console.log('فشل: ' + failures.length);
  failures.forEach((item) => console.log('  ✗ ' + item));
  process.exit(1);
}
console.log('كل اختبارات الـAPI عدت');
