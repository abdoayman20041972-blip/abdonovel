-- ترقية قاعدة شغالة بالفعل: إعدادات القراءة وموضع القراءة على الحساب.
-- التشغيل مرة واحدة: npx wrangler d1 execute abdonovel-comments --remote --file=worker/schema-settings.sql
-- آمن على البيانات الموجودة: مفيش جدول بيتشال ولا صف بيتغيّر.

-- حجم الخط والوضع والمحاذاة لكل حساب (صف واحد لكل مستخدم)
CREATE TABLE IF NOT EXISTS user_settings (
  user_id    TEXT PRIMARY KEY,          -- 'pw' لصاحب كلمة السر، أو رقم صف المستخدم كنص
  font_size  INTEGER,                   -- 14–30
  theme      TEXT,                      -- white | wood | warm | dark | system
  align      TEXT,                      -- start | center | justify | end
  font       TEXT,                      -- naskh | kufi | brand
  line_height REAL,                     -- 1.6–2.4
  para_gap   REAL,                      -- 0.2–2.4
  indent     REAL,                      -- 0–2
  brightness INTEGER,                   -- 55–100
  scroll_speed REAL,                    -- 0.3–3
  page_width TEXT,                      -- narrow | normal | wide
  page_pad   TEXT,                      -- tight | normal | wide
  updated_at TEXT NOT NULL
);

-- آخر موضع قراءة جوه الفصل لكل (حساب، رواية) — عشان يترجع على أي جهاز
CREATE TABLE IF NOT EXISTS reading_positions (
  user_id      TEXT NOT NULL,
  novel_slug   TEXT NOT NULL,
  chapter_slug TEXT NOT NULL,
  percent      INTEGER,                 -- نسبة التقدّم في الفصل 0–100
  para         INTEGER,                 -- رقم الفقرة اللي في أول الشاشة
  updated_at   TEXT NOT NULL,
  PRIMARY KEY (user_id, novel_slug)
);
