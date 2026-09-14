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
