-- Сводная миграция: все схемы приложения из sql/ (+ scripts/sql/add_listing_lat_lng.sql) в порядке зависимостей.
-- Все операции идемпотентны (IF NOT EXISTS), файл можно запускать повторно.
-- Не включает scripts/migrations/002_highload_schema.sql (hs_* таблицы highload-стенда) и
-- sql/add_rental_process_status.sql (он относится к hs_bookings из highload-схемы).

BEGIN;

-- ============================================================
-- sql/add_active_role.sql
-- ============================================================
-- Epic 3 (Часть 1): Двухролевая модель пользователя и сохранение активного контекста
-- Позволяет одному аккаунту совмещать роли Владельца и Гостя с возможностью бесшовного переключения

-- 1. Добавляем колонку активной роли в таблицу User
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS active_role TEXT DEFAULT 'guest';

-- 2. Индекс для быстрого чтения активной роли пользователя
CREATE INDEX IF NOT EXISTS idx_user_active_role ON "User"(active_role);

COMMENT ON COLUMN "User".active_role IS 'Текущая активная роль пользователя: guest | host';


-- ============================================================
-- sql/add_esia_fields.sql
-- ============================================================
-- Блок 5: Поля верификации ЕСИА (§4.1 диплома)

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS esia_sub TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS esia_verified_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_esia_sub ON "User" (esia_sub) WHERE esia_sub IS NOT NULL;

COMMENT ON COLUMN "User".esia_sub IS
    'Внешний идентификатор пользователя в ЕСИА (subject). §4.1 диплома.';
COMMENT ON COLUMN "User".esia_verified_at IS
    'Время подтверждения цифровой личности через ЕСИА. §4.1 диплома.';


-- ============================================================
-- sql/create_invitations_and_mvp_extensions.sql
-- ============================================================
-- Блок MVP: Расширения профиля, статусов помещений и системы приглашений

-- 1. Персональные данные профиля пользователя
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS first_name TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS last_name TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS middle_name TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS passport TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS inn_ip TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS kpp_ooo TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS inn_ooo TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS legal_mode TEXT DEFAULT 'ip';

-- 2. Статусы жизненного цикла объявлений/помещений
-- 'active' | 'occupied' | 'maintenance' | 'archived' | 'draft'
ALTER TABLE listings ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active';

CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
CREATE INDEX IF NOT EXISTS idx_listings_user_status ON listings(user_id, status);

-- 3. Таблица приглашений жильцов/гостей
CREATE TABLE IF NOT EXISTS invitations (
    id TEXT PRIMARY KEY,
    host_user_id TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    tenant_email TEXT NOT NULL,
    tenant_name TEXT,
    tenant_user_id TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    role TEXT NOT NULL DEFAULT 'tenant', -- 'tenant' | 'guest'
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired'
    token TEXT NOT NULL UNIQUE,
    start_date DATE,
    end_date DATE,
    comment TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invitations_token ON invitations(token);
CREATE INDEX IF NOT EXISTS idx_invitations_host_user_id ON invitations(host_user_id);
CREATE INDEX IF NOT EXISTS idx_invitations_tenant_email ON invitations(tenant_email);
CREATE INDEX IF NOT EXISTS idx_invitations_listing_id ON invitations(listing_id);
CREATE INDEX IF NOT EXISTS idx_invitations_status ON invitations(status);

COMMENT ON TABLE invitations IS 'Приглашения жильцов и арендаторов в помещения от владельца';


-- ============================================================
-- sql/add_guest_onboarding_passport_fields.sql
-- ============================================================
-- Epic 4: Онбординг гостя и подтверждение личности
-- Поля для паспортных данных, адреса регистрации и дополнительных документов

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS birth_date DATE;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS passport_series TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS passport_number TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS passport_issued_by TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS passport_department_code TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS passport_issued_date DATE;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS registration_address TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS additional_document_url TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS additional_document_name TEXT;

COMMENT ON COLUMN "User".birth_date IS 'Дата рождения гостя';
COMMENT ON COLUMN "User".passport_series IS 'Серия паспорта (4 цифры)';
COMMENT ON COLUMN "User".passport_number IS 'Номер паспорта (6 цифр)';
COMMENT ON COLUMN "User".passport_issued_by IS 'Кем выдан паспорт';
COMMENT ON COLUMN "User".passport_department_code IS 'Код подразделения (формат 999-999)';
COMMENT ON COLUMN "User".passport_issued_date IS 'Дата выдачи паспорта';
COMMENT ON COLUMN "User".registration_address IS 'Адрес регистрации по паспорту';
COMMENT ON COLUMN "User".additional_document_url IS 'URL дополнительного документа (страница регистрации и др.)';
COMMENT ON COLUMN "User".additional_document_name IS 'Оригинальное имя файла дополнительного документа';


-- ============================================================
-- sql/add_passport_file_fields.sql
-- ============================================================
-- Epic 3 (Часть 2): Прикрепление документов паспорта пользователя
-- Добавление полей для хранения ссылки и оригинального имени файла паспорта

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS passport_file_url TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS passport_file_name TEXT;

COMMENT ON COLUMN "User".passport_file_url IS 'URL загруженного файла паспорта в хранилище Supabase';
COMMENT ON COLUMN "User".passport_file_name IS 'Оригинальное имя загруженного файла документа';


-- ============================================================
-- sql/add_invitation_financial_and_contract_fields.sql
-- ============================================================
-- Миграция: Добавление финансовых полей и флага подписания договора для приглашений (Epic 5, Этап 2)

ALTER TABLE IF EXISTS invitations
    ADD COLUMN IF NOT EXISTS price NUMERIC,
    ADD COLUMN IF NOT EXISTS deposit NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS prepayment NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS contract_signed BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN invitations.price IS 'Индивидуальная стоимость проживания в месяц или за период';
COMMENT ON COLUMN invitations.deposit IS 'Размер обеспечительного платежа (залога)';
COMMENT ON COLUMN invitations.prepayment IS 'Размер предоплаты (аванса)';
COMMENT ON COLUMN invitations.contract_signed IS 'Флаг подписания договора аренды. После подписания отзыв приглашения блокируется';


-- ============================================================
-- sql/add_rosreestr_fields.sql
-- ============================================================
-- Добавляет поля для верификации через Росреестр
-- Выполнить в Supabase → SQL Editor

ALTER TABLE listings ADD COLUMN IF NOT EXISTS cadastral_number      TEXT;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS rosreestr_status       TEXT    DEFAULT 'pending';
ALTER TABLE listings ADD COLUMN IF NOT EXISTS rosreestr_checked_at   TIMESTAMPTZ;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS rosreestr_data         JSONB;

-- Допустимые значения rosreestr_status: 'pending' | 'found' | 'not_found' | 'error'


-- ============================================================
-- scripts/sql/add_listing_lat_lng.sql
-- ============================================================
-- Выполните в SQL Editor Supabase (или через миграцию), если колонок ещё нет.
alter table public.listings
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

comment on column public.listings.latitude is 'Широта точки на карте (WGS84), необязательно';
comment on column public.listings.longitude is 'Долгота точки на карте (WGS84), необязательно';


-- ============================================================
-- sql/create_rental_event_log.sql
-- ============================================================
-- Блок 1: Аудит-журнал событий аренды (§3.4 диплома)
-- Таблица фиксирует ключевые доменные переходы в рамках процесса аренды.
-- Атрибуты соответствуют Таблице 4 диплома.

CREATE TABLE IF NOT EXISTS rental_event_log (
    id                    TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::text,

    -- Идентификация события
    event_type            TEXT        NOT NULL,          -- 'booking.created' | 'booking.confirmed' | ...
    aggregate_type        TEXT        NOT NULL,          -- 'booking' | 'listing' | 'user' | 'access'
    aggregate_id          TEXT        NOT NULL,          -- id связанного агрегата

    -- Трассировка (§3.4: trace_id, correlation_id)
    correlation_id        TEXT        NOT NULL,
    trace_id              TEXT,

    -- Участники процесса
    actor_user_id         TEXT,                          -- кто инициировал
    subject_user_id       TEXT,                          -- в отношении кого

    -- Полезная нагрузка
    payload               JSONB       NOT NULL DEFAULT '{}',

    -- Верификационные атрибуты (§3.4, Таблица 4)
    verification_id       TEXT,                          -- если событие связано с проверкой права
    cadastral_number      TEXT,                          -- кадастровый номер объекта
    normalization_status  TEXT,                          -- 'ok' | 'invalid_format' | 'ambiguous'
    interpretation_status TEXT,                          -- 'verified' | 'not_verified' | 'inconclusive' | 'technical_failure' | 'manual_review_required'
    interpretation_reason TEXT,
    requires_manual_review BOOLEAN    DEFAULT FALSE,
    policy_version        TEXT,                          -- версия политики интерпретации

    -- IoT атрибуты (§4.3)
    device_id             TEXT,
    access_scope          TEXT,                          -- 'guest' | 'host' | 'service'

    -- Техническая метаинформация
    source_service        TEXT        NOT NULL DEFAULT 'web-bff',
    occurred_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Индексы для быстрой выборки в UI
CREATE INDEX IF NOT EXISTS idx_rel_event_log_aggregate
    ON rental_event_log (aggregate_type, aggregate_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_rel_event_log_actor
    ON rental_event_log (actor_user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_rel_event_log_correlation
    ON rental_event_log (correlation_id);

CREATE INDEX IF NOT EXISTS idx_rel_event_log_type
    ON rental_event_log (event_type, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_rel_event_log_verification
    ON rental_event_log (verification_id)
    WHERE verification_id IS NOT NULL;

COMMENT ON TABLE rental_event_log IS
    'Аудит-журнал доменных событий аренды. §3.4 диплома Королёва Ю.А.';


-- ============================================================
-- sql/create_messages_notifications.sql
-- ============================================================
-- Блок 6: Сообщения и уведомления (§3.2 диплома)

-- Таблица сообщений (чат между арендатором и арендодателем)
CREATE TABLE IF NOT EXISTS messages (
    id            TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::text,
    -- Участники диалога
    sender_id     TEXT        NOT NULL,
    receiver_id   TEXT        NOT NULL,
    -- Привязка к бронированию/объявлению (опционально)
    booking_id    TEXT,
    listing_id    TEXT,
    -- Содержимое
    text          TEXT        NOT NULL CHECK (char_length(text) > 0 AND char_length(text) <= 2000),
    is_read       BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_receiver ON messages (receiver_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_dialogue  ON messages (LEAST(sender_id, receiver_id), GREATEST(sender_id, receiver_id), created_at);
CREATE INDEX IF NOT EXISTS idx_messages_booking   ON messages (booking_id) WHERE booking_id IS NOT NULL;

-- Таблица уведомлений
CREATE TABLE IF NOT EXISTS notifications (
    id            TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id       TEXT        NOT NULL,
    type          TEXT        NOT NULL,   -- 'booking_confirmed' | 'booking_cancelled' | 'new_message' | 'access_granted' | 'verification_done'
    title         TEXT        NOT NULL,
    body          TEXT,
    link          TEXT,                   -- ссылка на связанный ресурс
    is_read       BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, is_read, created_at DESC);

COMMENT ON TABLE messages IS 'Сообщения между участниками аренды. §3.2 диплома.';
COMMENT ON TABLE notifications IS 'Уведомления платформы. §3.2 диплома.';


-- ============================================================
-- sql/create_iot_access.sql
-- ============================================================
-- Блок 4: IoT — цифровой доступ (§4.3 диплома)

-- Device Registry (реестр устройств)
CREATE TABLE IF NOT EXISTS iot_device (
    id             TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::text,
    listing_id     TEXT        NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    owner_user_id  TEXT        NOT NULL,
    name           TEXT        NOT NULL,          -- e.g. "Входная дверь", "Калитка"
    device_type    TEXT        NOT NULL DEFAULT 'smart_lock', -- smart_lock | sensor | gate
    vendor         TEXT,                           -- производитель
    external_id    TEXT,                           -- id устройства у вендора
    is_active      BOOLEAN     NOT NULL DEFAULT TRUE,
    last_seen_at   TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Access Policy (полисы доступа)
CREATE TABLE IF NOT EXISTS access_policy (
    id             TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::text,
    booking_id     TEXT        NOT NULL,
    listing_id     TEXT        NOT NULL REFERENCES listings(id),
    device_id      TEXT        REFERENCES iot_device(id),
    guest_user_id  TEXT        NOT NULL,
    access_code          TEXT        NOT NULL,           -- одноразовый/временный код (mock QR)
    pin_code             TEXT,                           -- цифровой PIN-код замка/кейбокса
    early_access_granted BOOLEAN     NOT NULL DEFAULT FALSE, -- разрешение на досрочный заезд
    valid_from           TIMESTAMPTZ NOT NULL,
    valid_until          TIMESTAMPTZ NOT NULL,
    scope                TEXT        NOT NULL DEFAULT 'guest', -- guest | host | service
    status               TEXT        NOT NULL DEFAULT 'active', -- active | revoked | expired
    granted_by           TEXT        NOT NULL,           -- userId того, кто выдал
    revoked_at           TIMESTAMPTZ,
    revoke_reason        TEXT,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Access Event (события доступа — IoT телеметрия)
CREATE TABLE IF NOT EXISTS access_event (
    id             TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::text,
    policy_id      TEXT        REFERENCES access_policy(id),
    device_id      TEXT        REFERENCES iot_device(id),
    event_type     TEXT        NOT NULL,           -- 'access_attempt' | 'access_granted' | 'access_denied' | 'revoked'
    actor_user_id  TEXT,
    result         TEXT,                           -- 'success' | 'failure'
    failure_reason TEXT,
    payload        JSONB       DEFAULT '{}',
    occurred_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_iot_device_listing ON iot_device(listing_id);
CREATE INDEX IF NOT EXISTS idx_access_policy_booking ON access_policy(booking_id);
CREATE INDEX IF NOT EXISTS idx_access_policy_guest ON access_policy(guest_user_id, status);
CREATE INDEX IF NOT EXISTS idx_access_event_policy ON access_event(policy_id, occurred_at DESC);

COMMENT ON TABLE iot_device IS 'Device Registry — реестр IoT-устройств. §4.3 диплома.';
COMMENT ON TABLE access_policy IS 'Access Policy — политики цифрового доступа. §4.3 диплома.';
COMMENT ON TABLE access_event IS 'Access Event — события IoT-доступа. §4.3 диплома.';


-- ============================================================
-- sql/create_checkin_guides_schema.sql
-- ============================================================
-- Таблица инструкций по заселению и памяток для гостя (§3.1, §4.3 диплома)
-- Хранит параметры дистанционного заселения, маршрут, коды доступа и бытовую памятку.

CREATE TABLE IF NOT EXISTS listing_checkin_guides (
    id                          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    listing_id                  TEXT NOT NULL UNIQUE REFERENCES listings(id) ON DELETE CASCADE,
    host_user_id                TEXT NOT NULL,

    -- 1. Маршрут и прибытие
    address_details             TEXT,
    route_description           TEXT,
    parking_info                TEXT,
    intercom_code               TEXT,

    -- 2. Бесконтактный доступ (Self Check-in)
    access_type                 TEXT NOT NULL DEFAULT 'keybox', -- smart_lock | keybox | concierge | custom
    keybox_code                 TEXT,
    keybox_location             TEXT,
    smart_lock_instructions     TEXT,
    concierge_instructions      TEXT,
    custom_access_instructions  TEXT,

    -- 3. Памятка для гостя и быт
    wifi_ssid                   TEXT,
    wifi_password               TEXT,
    house_rules                 TEXT,
    appliances_guide            TEXT,
    waste_disposal              TEXT,
    emergency_contacts          JSONB DEFAULT '[]'::jsonb,

    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_checkin_guides_listing_id ON listing_checkin_guides(listing_id);
CREATE INDEX IF NOT EXISTS idx_checkin_guides_host_user ON listing_checkin_guides(host_user_id);

COMMENT ON TABLE listing_checkin_guides IS 'Инструкции дистанционного заселения и памятка гостя (§3.1, §4.3).';


-- ============================================================
-- sql/create_contracts_schema.sql
-- ============================================================
-- Epic 6: Управление договором аренды
-- Таблица договоров аренды жилого помещения

CREATE TABLE IF NOT EXISTS contracts (
    id TEXT PRIMARY KEY,
    contract_number TEXT UNIQUE NOT NULL,
    invitation_id TEXT REFERENCES invitations(id) ON DELETE SET NULL,
    listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    host_user_id TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    tenant_user_id TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    tenant_email TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    -- Статусы договора:
    -- 'draft'               — черновик параметров, редактируется наймодателем
    -- 'generated'           — договор сформирован, ожидает подписания
    -- 'pending_signatures'  — отправлен сторонам на подписание
    -- 'signed_by_host'      — подписан наймодателем
    -- 'signed_by_tenant'    — подписан нанимателем
    -- 'fully_signed'        — подписан обеими сторонами
    -- 'declined'            — отказ от подписания
    -- 'cancelled'           — отменено / расторгнуто

    -- Данные сторон в формате JSONB
    host_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    tenant_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    property_data JSONB NOT NULL DEFAULT '{}'::jsonb,

    -- Сроки найма
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    check_in_time TEXT NOT NULL DEFAULT '14:00',
    check_out_time TEXT NOT NULL DEFAULT '12:00',

    -- Финансовые условия
    price NUMERIC NOT NULL,
    deposit NUMERIC NOT NULL DEFAULT 0,
    prepayment NUMERIC NOT NULL DEFAULT 0,
    payment_day INTEGER NOT NULL DEFAULT 5,
    deposit_return_days INTEGER NOT NULL DEFAULT 3,
    utilities_policy TEXT NOT NULL DEFAULT 'included', -- 'included' | 'meters' | 'fixed'
    utilities_fixed_amount NUMERIC DEFAULT 0,

    -- Правила проживания и особые условия
    max_guests INTEGER NOT NULL DEFAULT 1,
    pets_policy TEXT NOT NULL DEFAULT 'not_allowed', -- 'allowed' | 'not_allowed' | 'by_agreement'
    smoking_policy TEXT NOT NULL DEFAULT 'strictly_forbidden', -- 'strictly_forbidden' | 'allowed_balcony'
    special_conditions TEXT,
    inventory_items TEXT,

    -- Подписи сторон
    host_signature JSONB,
    tenant_signature JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contracts_host_user_id ON contracts(host_user_id);
CREATE INDEX IF NOT EXISTS idx_contracts_tenant_user_id ON contracts(tenant_user_id);
CREATE INDEX IF NOT EXISTS idx_contracts_invitation_id ON contracts(invitation_id);
CREATE INDEX IF NOT EXISTS idx_contracts_listing_id ON contracts(listing_id);
CREATE INDEX IF NOT EXISTS idx_contracts_status ON contracts(status);
CREATE INDEX IF NOT EXISTS idx_contracts_number ON contracts(contract_number);

COMMENT ON TABLE contracts IS 'Договоры аренды жилого помещения и их цифровые параметры (Epic 6)';

-- ============================================================
-- sql/add_contracts_invitation_unique.sql
-- ============================================================
-- Один договор на одно приглашение: защищает от дублей черновика при параллельных запросах
-- (двойной клик, повторный вызов эффекта). ContractsRepo при конфликте (23505) возвращает существующий черновик.

CREATE UNIQUE INDEX IF NOT EXISTS uq_contracts_invitation_id
    ON contracts(invitation_id)
    WHERE invitation_id IS NOT NULL;

-- ============================================================
-- sql/add_contract_lifecycle_data_fields.sql
-- ============================================================
-- Данные этапов жизненного цикла договора (Epic 6–7): расторжение, отмена, завершение,
-- прибытие гостя, фотофиксация при заезде и акт выезда.
-- Без этих колонок ContractsRepo не может сохранить этапы в БД и молча пишет их в память процесса.

ALTER TABLE contracts
    ADD COLUMN IF NOT EXISTS termination_data  JSONB,
    ADD COLUMN IF NOT EXISTS cancellation_data JSONB,
    ADD COLUMN IF NOT EXISTS completion_data   JSONB,
    ADD COLUMN IF NOT EXISTS arrival_data      JSONB,
    ADD COLUMN IF NOT EXISTS inspection_data   JSONB,
    ADD COLUMN IF NOT EXISTS checkout_data     JSONB;

COMMIT;
