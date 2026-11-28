-- Один договор на одно приглашение: защищает от дублей черновика при параллельных запросах
-- (двойной клик, повторный вызов эффекта). ContractsRepo при конфликте (23505) возвращает существующий черновик.

CREATE UNIQUE INDEX IF NOT EXISTS uq_contracts_invitation_id
    ON contracts(invitation_id)
    WHERE invitation_id IS NOT NULL;
