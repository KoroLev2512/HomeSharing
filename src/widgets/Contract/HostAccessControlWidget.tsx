'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { IContract } from '@/shared/types/contract';
import type { IAccessEvaluationResult } from '@/shared/types/access';
import styles from './HostAccessControlWidget.module.scss';

interface HostAccessControlWidgetProps {
    contract: IContract;
    onUpdate?: () => void;
}

export function HostAccessControlWidget({ contract, onUpdate }: HostAccessControlWidgetProps) {
    const [evaluation, setEvaluation] = useState<IAccessEvaluationResult | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [actionLoading, setActionLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [isRevokeModalOpen, setIsRevokeModalOpen] = useState<boolean>(false);
    const [revokeReason, setRevokeReason] = useState<string>('');
    const [copied, setCopied] = useState<boolean>(false);

    const loadEvaluation = useCallback(async () => {
        try {
            setLoading(true);
            setLoadError(null);
            const res = await fetch(`/api/access/evaluate?contractId=${encodeURIComponent(contract.id)}`);
            if (res.ok) {
                const data: IAccessEvaluationResult = await res.json();
                setEvaluation(data);
            } else {
                const errData = await res.json().catch(() => ({}));
                setLoadError((errData as { error?: string }).error || 'Не удалось загрузить статус доступа');
            }
        } catch {
            setLoadError('Ошибка при загрузке статуса доступа');
        } finally {
            setLoading(false);
        }
    }, [contract.id]);

    useEffect(() => {
        void loadEvaluation();
    }, [loadEvaluation]);

    const handleGrantEarly = async () => {
        const confirmed = window.confirm(
            'Предоставить гостю досрочный доступ к объекту сейчас? Секретные PIN-коды замка и инструкции входа станут видны гостю немедленно.'
        );
        if (!confirmed) return;

        setActionLoading(true);
        setError(null);
        setSuccessMessage(null);

        try {
            const res = await fetch('/api/access/grant-early', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contractId: contract.id,
                    note: 'Ранний заезд разрешен владельцем объекта через личный кабинет',
                }),
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error((errData as { error?: string }).error || 'Не удалось открыть ранний доступ');
            }

            const updatedEval: IAccessEvaluationResult = await res.json();
            setEvaluation(updatedEval);
            setSuccessMessage('Ранний заезд успешно открыт! Гость получил уведомление и доступ к кодам замка.');
            onUpdate?.();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Ошибка при открытии раннего доступа');
        } finally {
            setActionLoading(false);
        }
    };

    const handleRevokeSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const reason = revokeReason.trim() || 'Доступ отозван арендодателем';

        setActionLoading(true);
        setError(null);
        setSuccessMessage(null);

        try {
            const policyId = evaluation?.policy?.id;
            const res = await fetch(`/api/access/${policyId || contract.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reason }),
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error((errData as { error?: string }).error || 'Не удалось отозвать доступ');
            }

            setIsRevokeModalOpen(false);
            setRevokeReason('');
            setSuccessMessage(`Доступ к объекту успешно отозван. Причина: «${reason}».`);
            void loadEvaluation();
            onUpdate?.();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Ошибка при отзыве доступа');
        } finally {
            setActionLoading(false);
        }
    };

    const handleCopyGuestLink = () => {
        const url = `${window.location.origin}/bookings/${contract.id}/access`;
        try {
            void navigator.clipboard.writeText(url);
        } catch {
            // clipboard may be unavailable (non-HTTPS or permissions denied)
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    if (loading && !evaluation) {
        return null;
    }

    if (!loading && loadError && !evaluation) {
        return (
            <div className={styles.widgetCard}>
                <div className={styles.alertError}>
                    ⚠️ {loadError}
                </div>
            </div>
        );
    }

    const isGranted = evaluation?.isAccessGranted;
    const isEarly = evaluation?.requirements?.earlyAccessAllowed;
    const status = evaluation?.status || 'blocked';

    // «Отозвать доступ» показываем только когда доступ реально открыт (granted) ИЛИ
    // ещё только предстоит (blocked/waiting) — на expired/completed смысла нет.
    const canRevoke =
        status !== 'revoked' &&
        status !== 'expired' &&
        // при completed договор уже завершён — ключи аннулированы автоматически
        contract.status !== 'completed';

    return (
        <div className={styles.widgetCard}>
            <div className={styles.widgetHeader}>
                <div className={styles.headerLeft}>
                    <div className={styles.iconTitle}>
                        <span className={styles.iconBadge}>🔐</span>
                        <h3 className={styles.widgetTitle}>Управление цифровым доступом (IoT)</h3>
                    </div>
                    <p className={styles.widgetSubtitle}>
                        Безопасная выдача ключей, контроль временного окна и раннего заезда (§4.3 диплома)
                    </p>
                </div>

                <div className={styles.headerRight}>
                    <span
                        className={`${styles.statusBadge} ${
                            isGranted
                                ? styles.statusSuccess
                                : status === 'revoked'
                                ? styles.statusDanger
                                : status === 'expired'
                                ? styles.statusMuted
                                : styles.statusWarning
                        }`}
                    >
                        {isGranted
                            ? isEarly
                                ? '● Доступ открыт (Ранний заезд)'
                                : '● Доступ открыт'
                            : status === 'revoked'
                            ? '● Отозван'
                            : status === 'expired'
                            ? '● Истёк'
                            : '⏳ Ожидает заезда'}
                    </span>
                </div>
            </div>

            {/* Сводка параметров доступа */}
            <div className={styles.infoGrid}>
                <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Заезд по договору</span>
                    <strong className={styles.infoVal}>
                        {contract.startDate} с {contract.checkInTime || '14:00'}
                    </strong>
                </div>

                <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Выезд по договору</span>
                    <strong className={styles.infoVal}>
                        {contract.endDate} до {contract.checkOutTime || '12:00'}
                    </strong>
                </div>

                <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>PIN-код гостя</span>
                    <strong className={styles.infoValMono}>
                        {evaluation?.policy?.pinCode || evaluation?.accessCodes?.pinCode || '••••••'}
                    </strong>
                </div>

                <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Устройство</span>
                    <strong className={styles.infoVal}>
                        {evaluation?.policy?.device?.name || 'LockBox Smart Lock (IoT)'}
                    </strong>
                </div>
            </div>

            {/* Сообщения об успехе / ошибке */}
            {successMessage && <div className={styles.alertSuccess}>{successMessage}</div>}
            {error && <div className={styles.alertError}>{error}</div>}

            {/* Панель действий хоста */}
            <div className={styles.actionsBar}>
                {/* Кнопка 1: Разрешить ранний заезд — только если доступ ещё не открыт и не отозван/истёк */}
                {!isGranted && !isEarly && status !== 'revoked' && status !== 'expired' && (
                    <button
                        type="button"
                        onClick={handleGrantEarly}
                        disabled={actionLoading}
                        className={styles.earlyBtn}
                    >
                        ⚡ Разрешить ранний заезд гостю
                    </button>
                )}

                {/* Кнопка 2: Экстренный отзыв — только когда ещё имеет смысл */}
                {canRevoke && (
                    <button
                        type="button"
                        onClick={() => setIsRevokeModalOpen(true)}
                        disabled={actionLoading}
                        className={styles.revokeBtn}
                    >
                        ⛔ Отозвать доступ
                    </button>
                )}

                {/* Кнопка 3: Копировать ссылку для гостя */}
                <button
                    type="button"
                    onClick={handleCopyGuestLink}
                    className={styles.copyLinkBtn}
                >
                    {copied ? '✓ Ссылка скопирована' : '🔗 Ссылка на ключи для гостя'}
                </button>
            </div>

            {/* Модальное окно отзыва доступа */}
            {isRevokeModalOpen && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modalContent}>
                        <h4 className={styles.modalTitle}>Экстренный отзыв доступа</h4>
                        <p className={styles.modalDesc}>
                            Цифровые ключи и коды доступа гостя будут немедленно аннулированы. Пожалуйста,
                            укажите причину отзыва для фиксации в аудит-журнале.
                        </p>

                        <form onSubmit={handleRevokeSubmit} className={styles.modalForm}>
                            <textarea
                                value={revokeReason}
                                onChange={(e) => setRevokeReason(e.target.value)}
                                placeholder="Например: нарушение правил дома, шум после 23:00, отмена бронирования..."
                                className={styles.modalTextarea}
                                rows={3}
                                required
                            />

                            <div className={styles.modalBtns}>
                                <button
                                    type="button"
                                    onClick={() => setIsRevokeModalOpen(false)}
                                    className={styles.cancelBtn}
                                    disabled={actionLoading}
                                >
                                    Отмена
                                </button>
                                <button
                                    type="submit"
                                    className={styles.confirmRevokeBtn}
                                    disabled={actionLoading}
                                >
                                    {actionLoading ? 'Отзыв…' : 'Подтвердить отзыв доступа'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
