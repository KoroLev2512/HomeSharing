-- Epic 3 (Часть 1): Двухролевая модель пользователя и сохранение активного контекста
-- Позволяет одному аккаунту совмещать роли Владельца и Гостя с возможностью бесшовного переключения

-- 1. Добавляем колонку активной роли в таблицу User
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS active_role TEXT DEFAULT 'guest';

-- 2. Индекс для быстрого чтения активной роли пользователя
CREATE INDEX IF NOT EXISTS idx_user_active_role ON "User"(active_role);

COMMENT ON COLUMN "User".active_role IS 'Текущая активная роль пользователя: guest | host';
