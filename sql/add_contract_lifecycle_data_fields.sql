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
