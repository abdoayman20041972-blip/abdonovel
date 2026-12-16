-- ترقية قاعدة شغالة بالفعل: بتضيف الحسابات والمفضلة وعمود صاحب التعليق.
-- التشغيل مرة واحدة: npx wrangler d1 execute abdonovel-comments --remote --file=schema-accounts.sql
-- آمن على البيانات الموجودة: مفيش جدول بيتشال ولا صف بيتغيّر، والتعليقات القديمة بتفضل زي ما هي.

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

CREATE TABLE IF NOT EXISTS favorites (
  owner      TEXT NOT NULL,                            -- 'pw' أو رقم صف المستخدم كنص
  novel_slug TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (owner, novel_slug)
);

-- التعليقات القديمة بتفضل user_id = NULL (يعني «مش مربوطة بحساب»)، ومحدش بيقدر «يستولي» عليها.
-- مفيش FOREIGN KEY عن قصد: الحسابات والتعليقات بيتكتبوا من Worker‑ين مختلفين،
-- وقيد FK هنا كان بيحوّل أي حساب متمسوح لخطأ 500 وقت التعليق.
ALTER TABLE comments ADD COLUMN user_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_comments_user ON comments (user_id);
