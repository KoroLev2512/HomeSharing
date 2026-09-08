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
