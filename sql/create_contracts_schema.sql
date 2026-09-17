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
