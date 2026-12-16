-- ترقية تانية: باقي إعدادات القارئ على الحساب (الخط، المسافات، السطوع، السرعة، العرض، الهوامش).
-- التشغيل مرة واحدة: npx wrangler d1 execute abdonovel-comments --remote --file=worker/schema-settings-2.sql
-- آمن على البيانات الموجودة: كلها أعمدة جديدة فاضية، مفيش صف بيتغيّر.

ALTER TABLE user_settings ADD COLUMN font TEXT;
ALTER TABLE user_settings ADD COLUMN line_height REAL;
ALTER TABLE user_settings ADD COLUMN para_gap REAL;
ALTER TABLE user_settings ADD COLUMN indent REAL;
ALTER TABLE user_settings ADD COLUMN brightness INTEGER;
ALTER TABLE user_settings ADD COLUMN scroll_speed REAL;
ALTER TABLE user_settings ADD COLUMN page_width TEXT;
ALTER TABLE user_settings ADD COLUMN page_pad TEXT;
