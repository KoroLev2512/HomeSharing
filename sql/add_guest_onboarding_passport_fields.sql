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
