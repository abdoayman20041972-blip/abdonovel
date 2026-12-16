-- قاعدة D1: الحسابات والمفضلة والتعليقات (SQLite)
-- التشغيل مرة واحدة على قاعدة جديدة: npx wrangler d1 execute abdonovel-comments --remote --file=schema.sql
-- قاعدة شغالة بالفعل: شغّل schema-accounts.sql بدلها (بيضيف الحسابات والمفضلة لغير مساس بالبيانات).

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  google_sub    TEXT    NOT NULL UNIQUE,               -- المعرّف الثابت من جوجل (sub)
  email         TEXT    NOT NULL,                      -- البريد بحروف صغيرة
  name          TEXT,                                  -- الاسم زي ما جوجل بتبعته
  picture       TEXT,                                  -- رابط الصورة (https بس)
  role          TEXT    NOT NULL DEFAULT 'reader',     -- reader | admin
  created_at    TEXT    NOT NULL,
  last_login_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (email);

-- المفضلة على السيرفر. owner: 'pw' لجلسة صاحب الموقع بكلمة السر، أو رقم صف المستخدم كنص.
CREATE TABLE IF NOT EXISTS favorites (
  owner      TEXT NOT NULL,
  novel_slug TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (owner, novel_slug)
);

CREATE TABLE IF NOT EXISTS comments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  novel_slug   TEXT    NOT NULL,                       -- اسم الرواية في الرابط (esm-el-rewaya)
  chapter_slug TEXT    NOT NULL,                       -- رقم الفصل زي ما هو في الرابط (1، 12، 1333)
  parent_id    INTEGER REFERENCES comments(id),        -- رد على تعليق: مستوى واحد بس
  author_name  TEXT    NOT NULL,                       -- اسم مستعار، مفيش حسابات
  body         TEXT    NOT NULL,                       -- النص زي ما اتكتب (بيتعرض بـ textContent)
  created_at   TEXT    NOT NULL,                       -- ISO 8601 بتوقيت UTC
  status       TEXT    NOT NULL DEFAULT 'published',   -- published | hidden
  reports      INTEGER NOT NULL DEFAULT 0,             -- عدد الإبلاغات (للمراجعة اليدوية)
  ip_hash      TEXT,                                   -- بصمة الجهاز الموقّعة بالملح — مش الـIP
  user_id      INTEGER                                 -- صاحب التعليق لو داخل بحساب جوجل (وإلا NULL) — مفيش FK عن قصد
);

CREATE INDEX IF NOT EXISTS idx_comments_chapter
  ON comments (novel_slug, chapter_slug, status, created_at);

CREATE INDEX IF NOT EXISTS idx_comments_parent
  ON comments (parent_id);

CREATE INDEX IF NOT EXISTS idx_comments_rate
  ON comments (ip_hash, created_at);

-- الإبلاغات: سطر لكل إبلاغ، عشان نمنع نفس الجهاز يبلّغ مرتين عن نفس التعليق
CREATE TABLE IF NOT EXISTS comment_reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  comment_id INTEGER NOT NULL REFERENCES comments(id),
  ip_hash    TEXT,
  created_at TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reports_comment ON comment_reports (comment_id);
CREATE INDEX IF NOT EXISTS idx_reports_rate ON comment_reports (ip_hash, created_at);

-- آخر فصل وقف عنده كل حساب في كل رواية — صف واحد لكل (حساب، رواية)
CREATE TABLE IF NOT EXISTS reading_progress (
  user_id      TEXT NOT NULL,   -- معرّف الحساب (من الـsession؛ الزائر مالوش صف هنا)
  novel_slug   TEXT NOT NULL,
  chapter_slug TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  PRIMARY KEY (user_id, novel_slug)
);

-- إعدادات القراءة على الحساب (حجم الخط · الوضع · المحاذاة)
CREATE TABLE IF NOT EXISTS user_settings (
  user_id    TEXT PRIMARY KEY,
  font_size  INTEGER,
  theme      TEXT,
  align      TEXT,
  updated_at TEXT NOT NULL
);

-- آخر موضع قراءة جوه الفصل لكل (حساب، رواية)
CREATE TABLE IF NOT EXISTS reading_positions (
  user_id      TEXT NOT NULL,
  novel_slug   TEXT NOT NULL,
  chapter_slug TEXT NOT NULL,
  percent      INTEGER,
  para         INTEGER,
  updated_at   TEXT NOT NULL,
  PRIMARY KEY (user_id, novel_slug)
);
