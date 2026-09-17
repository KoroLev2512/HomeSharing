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
