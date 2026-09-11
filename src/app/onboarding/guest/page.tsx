'use client';

import React, { useEffect, useState, useTransition, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MeService, type UserProfileData } from '@/shared/lib/meService';
import { InvitationsService } from '@/shared/lib/invitationsService';
import type { IInvitation } from '@/shared/types/invitation';
import styles from './styles.module.scss';

interface FormState {
    lastName: string;
    firstName: string;
    middleName: string;
    birthDate: string;
    passportSeries: string;
    passportNumber: string;
    passportIssuedBy: string;
    passportDepartmentCode: string;
    passportIssuedDate: string;
    registrationAddress: string;
    phone: string;
}

interface FormErrors {
    [key: string]: string | undefined;
}

function OnboardingGuestContent() {
    const searchParams = useSearchParams();
    const invitationToken = searchParams.get('invitationToken');
    const returnUrl = searchParams.get('returnUrl');

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [serverError, setServerError] = useState<string | null>(null);
    const [completed, setCompleted] = useState(false);

    // Context from invitation if token provided
    const [invitation, setInvitation] = useState<IInvitation | null>(null);

    // Form values
    const [formData, setFormData] = useState<FormState>({
        lastName: '',
        firstName: '',
        middleName: '',
        birthDate: '',
        passportSeries: '',
        passportNumber: '',
        passportIssuedBy: '',
        passportDepartmentCode: '',
        passportIssuedDate: '',
        registrationAddress: '',
        phone: '',
    });

    const [errors, setErrors] = useState<FormErrors>({});

    // Uploaded files state
    const [passportFileName, setPassportFileName] = useState<string | null>(null);
    const [passportFileUrl, setPassportFileUrl] = useState<string | null>(null);
    const [uploadingPassport, setUploadingPassport] = useState(false);

    const [additionalDocName, setAdditionalDocName] = useState<string | null>(null);
    const [additionalDocUrl, setAdditionalDocUrl] = useState<string | null>(null);
    const [uploadingAdditional, setUploadingAdditional] = useState(false);

    // Initial fetch of profile and invitation (if present)
    useEffect(() => {
        let isCancelled = false;

        async function init() {
            try {
                const profile = await MeService.getProfile();
                if (isCancelled) return;

                if (profile) {
                    // Extract split names if present or fallback to name
                    let fName = profile.firstName || '';
                    let lName = profile.lastName || '';
                    let mName = profile.middleName || '';

                    if (!fName && !lName && profile.name) {
                        const parts = profile.name.trim().split(/\s+/);
                        if (parts.length >= 2) {
                            lName = parts[0];
                            fName = parts[1];
                            mName = parts.slice(2).join(' ');
                        } else {
                            fName = parts[0] || '';
                        }
                    }

                    setFormData({
                        lastName: lName,
                        firstName: fName,
                        middleName: mName,
                        birthDate: profile.birthDate || '',
                        passportSeries: profile.passportSeries || '',
                        passportNumber: profile.passportNumber || '',
                        passportIssuedBy: profile.passportIssuedBy || '',
                        passportDepartmentCode: profile.passportDepartmentCode || '',
                        passportIssuedDate: profile.passportIssuedDate || '',
                        registrationAddress: profile.registrationAddress || '',
                        phone: profile.phone || '',
                    });

                    if (profile.passportFileName) {
                        setPassportFileName(profile.passportFileName);
                        setPassportFileUrl(profile.passportFileUrl || null);
                    }
                    if (profile.additionalDocumentName) {
                        setAdditionalDocName(profile.additionalDocumentName);
                        setAdditionalDocUrl(profile.additionalDocumentUrl || null);
                    }
                }

                if (invitationToken) {
                    try {
                        const inv = await InvitationsService.getByToken(invitationToken);
                        if (!isCancelled) setInvitation(inv);
                    } catch {
                        // invitation optional for context display
                    }
                }
            } catch (err) {
                if (!isCancelled) {
                    setServerError(err instanceof Error ? err.message : 'Не удалось загрузить данные профиля');
                }
            } finally {
                if (!isCancelled) setLoading(false);
            }
        }

        init();

        return () => {
            isCancelled = true;
        };
    }, [invitationToken]);

    // Field change handlers with formatting
    const handleFieldChange = (field: keyof FormState, value: string) => {
        let cleanValue = value;

        if (field === 'passportSeries') {
            // Only digits, max 4
            cleanValue = value.replace(/\D/g, '').slice(0, 4);
        } else if (field === 'passportNumber') {
            // Only digits, max 6
            cleanValue = value.replace(/\D/g, '').slice(0, 6);
        } else if (field === 'passportDepartmentCode') {
            // Digits and optional hyphen: format XXX-XXX
            const digits = value.replace(/\D/g, '').slice(0, 6);
            if (digits.length > 3) {
                cleanValue = `${digits.slice(0, 3)}-${digits.slice(3)}`;
            } else {
                cleanValue = digits;
            }
        }

        setFormData((prev) => ({ ...prev, [field]: cleanValue }));

        // Clear error on change
        if (errors[field]) {
            setErrors((prev) => {
                const next = { ...prev };
                delete next[field];
                return next;
            });
        }
    };

    // Validation
    const validate = (): boolean => {
        const nextErrors: FormErrors = {};

        if (!formData.lastName.trim()) {
            nextErrors.lastName = 'Укажите фамилию';
        }
        if (!formData.firstName.trim()) {
            nextErrors.firstName = 'Укажите имя';
        }
        if (!formData.birthDate) {
            nextErrors.birthDate = 'Укажите дату рождения';
        }

        // Passport series: exactly 4 digits
        if (!formData.passportSeries.trim()) {
            nextErrors.passportSeries = 'Укажите серию паспорта';
        } else if (!/^\d{4}$/.test(formData.passportSeries.trim())) {
            nextErrors.passportSeries = 'Серия должна состоять из 4 цифр';
        }

        // Passport number: exactly 6 digits
        if (!formData.passportNumber.trim()) {
            nextErrors.passportNumber = 'Укажите номер паспорта';
        } else if (!/^\d{6}$/.test(formData.passportNumber.trim())) {
            nextErrors.passportNumber = 'Номер должен состоять из 6 цифр';
        }

        if (!formData.passportIssuedBy.trim()) {
            nextErrors.passportIssuedBy = 'Укажите, кем выдан паспорт';
        }

        // Department code: format 000-000
        if (!formData.passportDepartmentCode.trim()) {
            nextErrors.passportDepartmentCode = 'Укажите код подразделения';
        } else if (!/^\d{3}-\d{3}$/.test(formData.passportDepartmentCode.trim())) {
            nextErrors.passportDepartmentCode = 'Формат кода подразделения: 000-000';
        }

        if (!formData.passportIssuedDate) {
            nextErrors.passportIssuedDate = 'Укажите дату выдачи паспорта';
        }

        if (!formData.registrationAddress.trim()) {
            nextErrors.registrationAddress = 'Укажите адрес постоянной регистрации';
        }

        if (!formData.phone.trim()) {
            nextErrors.phone = 'Укажите контактный номер телефона';
        }

        setErrors(nextErrors);
        return Object.keys(nextErrors).length === 0;
    };

    // Document uploads
    const handlePassportFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploadingPassport(true);
        setServerError(null);
        try {
            const res = await MeService.uploadPassportDocument(file);
            setPassportFileName(res.passportFileName);
            setPassportFileUrl(res.passportFileUrl);
        } catch (err) {
            setServerError(err instanceof Error ? err.message : 'Не удалось загрузить фото паспорта');
        } finally {
            setUploadingPassport(false);
            e.target.value = '';
        }
    };

    const handleRemovePassportFile = async () => {
        setUploadingPassport(true);
        setServerError(null);
        try {
            await MeService.removePassportDocument();
            setPassportFileName(null);
            setPassportFileUrl(null);
        } catch (err) {
            setServerError(err instanceof Error ? err.message : 'Не удалось удалить файл паспорта');
        } finally {
            setUploadingPassport(false);
        }
    };

    const handleAdditionalFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploadingAdditional(true);
        setServerError(null);
        try {
            const res = await MeService.uploadAdditionalDocument(file);
            setAdditionalDocName(res.additionalDocumentName);
            setAdditionalDocUrl(res.additionalDocumentUrl);
        } catch (err) {
            setServerError(err instanceof Error ? err.message : 'Не удалось загрузить дополнительный документ');
        } finally {
            setUploadingAdditional(false);
            e.target.value = '';
        }
    };

    const handleRemoveAdditionalFile = async () => {
        setUploadingAdditional(true);
        setServerError(null);
        try {
            await MeService.removeAdditionalDocument();
            setAdditionalDocName(null);
            setAdditionalDocUrl(null);
        } catch (err) {
            setServerError(err instanceof Error ? err.message : 'Не удалось удалить документ');
        } finally {
            setUploadingAdditional(false);
        }
    };

    // Submit handler
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setServerError(null);

        if (!validate()) {
            // Scroll to the first error
            const firstErrorEl = document.querySelector(`.${styles.inputError}`);
            if (firstErrorEl) {
                firstErrorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            return;
        }

        setSubmitting(true);
        try {
            await MeService.updateProfile({
                lastName: formData.lastName.trim(),
                firstName: formData.firstName.trim(),
                middleName: formData.middleName.trim(),
                birthDate: formData.birthDate,
                passportSeries: formData.passportSeries.trim(),
                passportNumber: formData.passportNumber.trim(),
                passportIssuedBy: formData.passportIssuedBy.trim(),
                passportDepartmentCode: formData.passportDepartmentCode.trim(),
                passportIssuedDate: formData.passportIssuedDate,
                registrationAddress: formData.registrationAddress.trim(),
                phone: formData.phone.trim(),
                additionalDocumentName: additionalDocName,
                additionalDocumentUrl: additionalDocUrl,
            });

            setCompleted(true);
        } catch (err) {
            setServerError(err instanceof Error ? err.message : 'Ошибка сохранения данных');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className={styles.container}>
                <div style={{ color: 'var(--Grey-600, #545454)', padding: '2rem 0' }}>
                    Загрузка формы...
                </div>
            </div>
        );
    }

    if (completed) {
        return (
            <div className={styles.container}>
                <div className={styles.successContainer}>
                    <h1 className={styles.successTitle}>Паспортные данные сохранены</h1>
                    <p className={styles.successText}>
                        Данные успешно внесены в ваш профиль и будут использованы для автоматического формирования договора аренды.
                    </p>
                    <div className={styles.successActions}>
                        {returnUrl ? (
                            <Link href={returnUrl} className={styles.primaryBtn}>
                                Продолжить
                            </Link>
                        ) : invitationToken ? (
                            <Link href={`/invitations/${invitationToken}`} className={styles.primaryBtn}>
                                Вернуться к приглашению
                            </Link>
                        ) : (
                            <Link href="/bookings" className={styles.primaryBtn}>
                                Перейти в мои бронирования
                            </Link>
                        )}
                        <Link href="/" className={styles.secondaryLink}>
                            На главную
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <span className={styles.stepIndicator}>Шаг 1 из 1 · Подтверждение личности</span>
                <h1 className={styles.title}>Паспортные данные</h1>
                <p className={styles.subtitle}>
                    Заполните данные для составления договора аренды и подтверждения личности арендатора. Поля, отмеченные звёздочкой (*), обязательны для заполнения.
                </p>
                <div className={styles.divider} />
            </header>

            {invitation && (
                <div className={styles.contextBanner}>
                    Оформление договора для помещения: <strong>{invitation.listing?.title || 'Жильё'}</strong>
                    {invitation.listing?.address ? `, ${invitation.listing.address}` : ''}
                    {invitation.host?.name ? ` · Владелец: ${invitation.host.name}` : ''}
                </div>
            )}

            {serverError && (
                <div className={styles.errorSummary} style={{ marginBottom: '1.5rem' }}>
                    {serverError}
                </div>
            )}

            <form onSubmit={handleSubmit} className={styles.form} noValidate>
                {/* 1. Персональные данные */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Персональные данные</h2>

                    <div className={styles.grid3}>
                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="lastName">
                                Фамилия<span className={styles.requiredAsterisk}>*</span>
                            </label>
                            <input
                                id="lastName"
                                type="text"
                                className={`${styles.input} ${errors.lastName ? styles.inputError : ''}`}
                                value={formData.lastName}
                                onChange={(e) => handleFieldChange('lastName', e.target.value)}
                                placeholder="Иванов"
                                autoComplete="family-name"
                            />
                            {errors.lastName && <p className={styles.errorText}>{errors.lastName}</p>}
                        </div>

                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="firstName">
                                Имя<span className={styles.requiredAsterisk}>*</span>
                            </label>
                            <input
                                id="firstName"
                                type="text"
                                className={`${styles.input} ${errors.firstName ? styles.inputError : ''}`}
                                value={formData.firstName}
                                onChange={(e) => handleFieldChange('firstName', e.target.value)}
                                placeholder="Иван"
                                autoComplete="given-name"
                            />
                            {errors.firstName && <p className={styles.errorText}>{errors.firstName}</p>}
                        </div>

                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="middleName">
                                Отчество
                            </label>
                            <input
                                id="middleName"
                                type="text"
                                className={styles.input}
                                value={formData.middleName}
                                onChange={(e) => handleFieldChange('middleName', e.target.value)}
                                placeholder="Иванович"
                                autoComplete="additional-name"
                            />
                        </div>
                    </div>

                    <div className={styles.grid2}>
                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="birthDate">
                                Дата рождения<span className={styles.requiredAsterisk}>*</span>
                            </label>
                            <input
                                id="birthDate"
                                type="date"
                                className={`${styles.input} ${errors.birthDate ? styles.inputError : ''}`}
                                value={formData.birthDate}
                                onChange={(e) => handleFieldChange('birthDate', e.target.value)}
                                max={new Date().toISOString().split('T')[0]}
                            />
                            {errors.birthDate && <p className={styles.errorText}>{errors.birthDate}</p>}
                        </div>

                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="phone">
                                Номер телефона<span className={styles.requiredAsterisk}>*</span>
                            </label>
                            <input
                                id="phone"
                                type="tel"
                                className={`${styles.input} ${errors.phone ? styles.inputError : ''}`}
                                value={formData.phone}
                                onChange={(e) => handleFieldChange('phone', e.target.value)}
                                placeholder="+7 (999) 000-00-00"
                                autoComplete="tel"
                            />
                            {errors.phone && <p className={styles.errorText}>{errors.phone}</p>}
                        </div>
                    </div>
                </section>

                <div className={styles.divider} />

                {/* 2. Паспортные данные РФ */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Паспорт гражданина РФ</h2>

                    <div className={styles.grid3}>
                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="passportSeries">
                                Серия<span className={styles.requiredAsterisk}>*</span>
                            </label>
                            <input
                                id="passportSeries"
                                type="text"
                                inputMode="numeric"
                                maxLength={4}
                                className={`${styles.input} ${errors.passportSeries ? styles.inputError : ''}`}
                                value={formData.passportSeries}
                                onChange={(e) => handleFieldChange('passportSeries', e.target.value)}
                                placeholder="4 цифры"
                            />
                            {errors.passportSeries && <p className={styles.errorText}>{errors.passportSeries}</p>}
                        </div>

                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="passportNumber">
                                Номер<span className={styles.requiredAsterisk}>*</span>
                            </label>
                            <input
                                id="passportNumber"
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                className={`${styles.input} ${errors.passportNumber ? styles.inputError : ''}`}
                                value={formData.passportNumber}
                                onChange={(e) => handleFieldChange('passportNumber', e.target.value)}
                                placeholder="6 цифр"
                            />
                            {errors.passportNumber && <p className={styles.errorText}>{errors.passportNumber}</p>}
                        </div>

                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="passportDepartmentCode">
                                Код подразделения<span className={styles.requiredAsterisk}>*</span>
                            </label>
                            <input
                                id="passportDepartmentCode"
                                type="text"
                                inputMode="numeric"
                                maxLength={7}
                                className={`${styles.input} ${errors.passportDepartmentCode ? styles.inputError : ''}`}
                                value={formData.passportDepartmentCode}
                                onChange={(e) => handleFieldChange('passportDepartmentCode', e.target.value)}
                                placeholder="000-000"
                            />
                            {errors.passportDepartmentCode && (
                                <p className={styles.errorText}>{errors.passportDepartmentCode}</p>
                            )}
                        </div>
                    </div>

                    <div className={styles.grid2}>
                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="passportIssuedDate">
                                Дата выдачи<span className={styles.requiredAsterisk}>*</span>
                            </label>
                            <input
                                id="passportIssuedDate"
                                type="date"
                                className={`${styles.input} ${errors.passportIssuedDate ? styles.inputError : ''}`}
                                value={formData.passportIssuedDate}
                                onChange={(e) => handleFieldChange('passportIssuedDate', e.target.value)}
                                max={new Date().toISOString().split('T')[0]}
                            />
                            {errors.passportIssuedDate && (
                                <p className={styles.errorText}>{errors.passportIssuedDate}</p>
                            )}
                        </div>

                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="passportIssuedBy">
                                Кем выдан<span className={styles.requiredAsterisk}>*</span>
                            </label>
                            <input
                                id="passportIssuedBy"
                                type="text"
                                className={`${styles.input} ${errors.passportIssuedBy ? styles.inputError : ''}`}
                                value={formData.passportIssuedBy}
                                onChange={(e) => handleFieldChange('passportIssuedBy', e.target.value)}
                                placeholder="Отделом УФМС..."
                            />
                            {errors.passportIssuedBy && (
                                <p className={styles.errorText}>{errors.passportIssuedBy}</p>
                            )}
                        </div>
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="registrationAddress">
                            Адрес регистрации<span className={styles.requiredAsterisk}>*</span>
                        </label>
                        <input
                            id="registrationAddress"
                            type="text"
                            className={`${styles.input} ${errors.registrationAddress ? styles.inputError : ''}`}
                            value={formData.registrationAddress}
                            onChange={(e) => handleFieldChange('registrationAddress', e.target.value)}
                            placeholder="г. Москва, ул. Ленина, д. 10, кв. 25"
                        />
                        {errors.registrationAddress && (
                            <p className={styles.errorText}>{errors.registrationAddress}</p>
                        )}
                    </div>
                </section>

                <div className={styles.divider} />

                {/* 3. Документы (необязательно) */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Документы</h2>
                    <p className={styles.sectionNotice}>
                        Загрузка документов не является обязательной для сохранения данных, но ускоряет проверку перед заселением.
                    </p>

                    {/* Фото паспорта */}
                    <div className={styles.docRow}>
                        <div className={styles.docRowHeader}>
                            <span className={styles.docTitle}>Фото разворота паспорта с фото</span>
                            <span className={styles.docOptionalBadge}>Необязательно</span>
                        </div>
                        <p className={styles.docDesc}>
                            Чёткая фотография или скан 2-й и 3-й страниц паспорта (разворот с фотографией).
                        </p>

                        {passportFileName ? (
                            <div className={styles.attachedFileBox}>
                                <span className={styles.attachedFileName}>
                                    {passportFileName}
                                </span>
                                <button
                                    type="button"
                                    onClick={handleRemovePassportFile}
                                    disabled={uploadingPassport}
                                    className={styles.removeFileBtn}
                                >
                                    {uploadingPassport ? 'Удаление...' : 'Удалить'}
                                </button>
                            </div>
                        ) : (
                            <div className={styles.uploadZone}>
                                <label className={styles.uploadBtn}>
                                    {uploadingPassport ? 'Загрузка...' : 'Выбрать файл'}
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp,application/pdf"
                                        className={styles.fileInputHidden}
                                        onChange={handlePassportFileSelect}
                                        disabled={uploadingPassport}
                                    />
                                </label>
                            </div>
                        )}
                    </div>

                    {/* Дополнительный документ */}
                    <div className={styles.docRow}>
                        <div className={styles.docRowHeader}>
                            <span className={styles.docTitle}>Дополнительный документ</span>
                            <span className={styles.docOptionalBadge}>Необязательно</span>
                        </div>
                        <p className={styles.docDesc}>
                            Страница регистрации, СНИЛС, водительское удостоверение или доверенность при необходимости.
                        </p>

                        {additionalDocName ? (
                            <div className={styles.attachedFileBox}>
                                <span className={styles.attachedFileName}>
                                    {additionalDocName}
                                </span>
                                <button
                                    type="button"
                                    onClick={handleRemoveAdditionalFile}
                                    disabled={uploadingAdditional}
                                    className={styles.removeFileBtn}
                                >
                                    {uploadingAdditional ? 'Удаление...' : 'Удалить'}
                                </button>
                            </div>
                        ) : (
                            <div className={styles.uploadZone}>
                                <label className={styles.uploadBtn}>
                                    {uploadingAdditional ? 'Загрузка...' : 'Выбрать файл'}
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp,application/pdf"
                                        className={styles.fileInputHidden}
                                        onChange={handleAdditionalFileSelect}
                                        disabled={uploadingAdditional}
                                    />
                                </label>
                            </div>
                        )}
                    </div>
                </section>

                {/* Действия */}
                <div className={styles.actions}>
                    <button
                        type="submit"
                        disabled={submitting || uploadingPassport || uploadingAdditional}
                        className={styles.primaryBtn}
                    >
                        {submitting ? 'Сохранение...' : 'Продолжить'}
                    </button>
                    {invitationToken ? (
                        <Link href={`/invitations/${invitationToken}`} className={styles.secondaryLink}>
                            Отложить
                        </Link>
                    ) : (
                        <Link href="/bookings" className={styles.secondaryLink}>
                            Отложить
                        </Link>
                    )}
                </div>
            </form>
        </div>
    );
}

export default function OnboardingGuestPage() {
    return (
        <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center' }}>Загрузка...</div>}>
            <OnboardingGuestContent />
        </Suspense>
    );
}
