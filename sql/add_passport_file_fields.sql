-- Epic 3 (Часть 2): Прикрепление документов паспорта пользователя
-- Добавление полей для хранения ссылки и оригинального имени файла паспорта

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS passport_file_url TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS passport_file_name TEXT;

COMMENT ON COLUMN "User".passport_file_url IS 'URL загруженного файла паспорта в хранилище Supabase';
COMMENT ON COLUMN "User".passport_file_name IS 'Оригинальное имя загруженного файла документа';
