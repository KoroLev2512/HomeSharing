'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { InvitationsService } from '@/shared/lib/invitationsService';
import { INVITATION_STATUS_LABELS, type IInvitation, type InvitationStatus } from '@/shared/types/invitation';
import styles from './styles.module.scss';

export default function HostInvitationDetailPage(props: {
    params: Promise<{ id: string }>;
}) {
    const params = use(props.params);
    const id = params.id;

    const [invitation, setInvitation] = useState<IInvitation | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [actionLoading, setActionLoading] = useState<boolean>(false);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await InvitationsService.getHostInvitationById(id);
            setInvitation(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить данные приглашения');
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const handleCopyLink = async () => {
        if (!invitation) return;
        const link = `${window.location.origin}/invitations/${invitation.token}`;
        try {
            await navigator.clipboard.writeText(link);
            setSuccessMessage('Ссылка скопирована в буфер обмена');
            setTimeout(() => setSuccessMessage(null), 3500);
        } catch {
            prompt('Скопируйте ссылку вручную:', link);
        }
    };

    const handleResend = async () => {
        if (!invitation) return;
        setActionLoading(true);
        setError(null);
        try {
            const updated = await InvitationsService.resend(invitation.id);
            setInvitation(updated);
            setSuccessMessage('Приглашение отправлено повторно');
            setTimeout(() => setSuccessMessage(null), 4000);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось отправить приглашение повторно');
        } finally {
            setActionLoading(false);
        }
    };

    const handleCancel = async () => {
        if (!invitation) return;
        if (!window.confirm('Отозвать это приглашение? Ссылка станет недействительной.')) return;
        setActionLoading(true);
        setError(null);
        try {
            const updated = await InvitationsService.cancel(invitation.id);
            setInvitation(updated);
            setSuccessMessage('Приглашение отозвано');
            setTimeout(() => setSuccessMessage(null), 4000);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось отозвать приглашение');
        } finally {
            setActionLoading(false);
        }
    };

    const getBadgeClass = (status: InvitationStatus) => {
        switch (status) {
            case 'draft': return `${styles.badge} ${styles.badgeDraft}`;
            case 'opened': return `${styles.badge} ${styles.badgeOpened}`;
            case 'accepted': return `${styles.badge} ${styles.badgeAccepted}`;
            case 'declined': return `${styles.badge} ${styles.badgeDeclined}`;
            case 'cancelled': return `${styles.badge} ${styles.badgeCancelled}`;
            case 'expired': return `${styles.badge} ${styles.badgeExpired}`;
            case 'pending':
            default:
                return `${styles.badge} ${styles.badgePending}`;
        }
    };

    if (loading) {
        return (
            <div className={styles.container}>
                <Link href="/host/invitations" className={styles.backLink}>
                    ← К списку приглашений
                </Link>
                <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748b' }}>
                    Загрузка данных приглашения...
                </div>
            </div>
        );
    }

    if (error && !invitation) {
        return (
            <div className={styles.container}>
                <Link href="/host/invitations" className={styles.backLink}>
                    ← К списку приглашений
                </Link>
                <div className={styles.error}>
                    <span>{error}</span>
                    <button type="button" className={styles.retryBtn} onClick={() => void loadData()}>
                        Повторить попытку
                    </button>
                </div>
            </div>
        );
    }

    if (!invitation) {
        return (
            <div className={styles.container}>
                <Link href="/host/invitations" className={styles.backLink}>
                    ← К списку приглашений
                </Link>
                <div style={{ padding: '2rem 0', color: '#64748b' }}>
                    Приглашение не найдено или у вас нет прав для его просмотра.
                </div>
            </div>
        );
    }

    const inviteLink = typeof window !== 'undefined'
        ? `${window.location.origin}/invitations/${invitation.token}`
        : `/invitations/${invitation.token}`;

    const datesText = invitation.startDate && invitation.endDate
        ? `${invitation.startDate} — ${invitation.endDate}`
        : invitation.startDate
        ? `с ${invitation.startDate}`
        : 'Без точных дат';

    return (
        <div className={styles.container}>
            <Link href="/host/invitations" className={styles.backLink}>
                ← К списку приглашений
            </Link>

            <header className={styles.header}>
                <h1 className={styles.title}>
                    Приглашение #{invitation.id.slice(0, 8)}
                </h1>
                <span className={getBadgeClass(invitation.status)}>
                    {INVITATION_STATUS_LABELS[invitation.status] || invitation.status}
                </span>
            </header>

            {error && (
                <div className={styles.error}>
                    <span>{error}</span>
                    <button type="button" className={styles.retryBtn} onClick={() => void loadData()}>
                        Повторить попытку
                    </button>
                </div>
            )}

            {successMessage && <div className={styles.success}>{successMessage}</div>}

            <div className={styles.sections}>
                {/* Арендатор */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Арендатор</h2>
                    <div className={styles.grid2}>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Имя</span>
                            <span className={styles.fieldValue}>{invitation.tenantName || 'Не указано'}</span>
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Email</span>
                            <span className={styles.fieldValue}>{invitation.tenantEmail}</span>
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Роль</span>
                            <span className={styles.fieldValue}>
                                {invitation.role === 'guest' ? 'Гость' : 'Арендатор'}
                            </span>
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Статус регистрации</span>
                            <span className={styles.fieldValue}>
                                {invitation.tenantUserId ? 'Привязан к аккаунту' : 'Ожидает регистрации / авторизации'}
                            </span>
                        </div>
                    </div>
                </section>

                {/* Помещение */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Помещение</h2>
                    <div className={styles.grid2}>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Название</span>
                            <span className={styles.fieldValue}>{invitation.listing?.title || 'Помещение'}</span>
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Адрес</span>
                            <span className={styles.fieldValue}>
                                {invitation.listing?.city ? `${invitation.listing.city}, ` : ''}
                                {invitation.listing?.address || 'Адрес не указан'}
                            </span>
                        </div>
                    </div>
                    {invitation.listingId && (
                        <Link href={`/listings/${invitation.listingId}`} className={styles.link}>
                            Перейти к странице помещения →
                        </Link>
                    )}
                </section>

                {/* Сроки и условия */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Сроки и условия</h2>
                    <div className={styles.grid3}>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Даты проживания</span>
                            <span className={styles.fieldValue}>{datesText}</span>
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Создано</span>
                            <span className={styles.fieldValue}>
                                {new Date(invitation.createdAt).toLocaleDateString('ru-RU')}
                            </span>
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Действительно до</span>
                            <span className={styles.fieldValue}>
                                {new Date(invitation.expiresAt).toLocaleDateString('ru-RU')}
                            </span>
                        </div>
                    </div>

                    {invitation.comment && (
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Сообщение от владельца</span>
                            <div className={styles.comment}>{invitation.comment}</div>
                        </div>
                    )}
                </section>

                {/* Ссылка для приглашаемого */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Ссылка для арендатора</h2>
                    <div className={styles.linkBox}>
                        <input
                            type="text"
                            readOnly
                            value={inviteLink}
                            className={styles.linkInput}
                            onClick={(e) => (e.target as HTMLInputElement).select()}
                        />
                        <button
                            type="button"
                            onClick={handleCopyLink}
                            className={styles.secondaryBtn}
                        >
                            Копировать ссылку
                        </button>
                    </div>
                </section>

                {/* Управление приглашением */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Действия</h2>
                    <div className={styles.actions}>
                        {(invitation.status === 'pending' || invitation.status === 'opened' || invitation.status === 'expired') && (
                            <button
                                type="button"
                                onClick={handleResend}
                                disabled={actionLoading}
                                className={styles.secondaryBtn}
                            >
                                {actionLoading ? 'Отправка...' : 'Отправить повторно'}
                            </button>
                        )}

                        {(invitation.status === 'pending' || invitation.status === 'opened') && (
                            <button
                                type="button"
                                onClick={handleCancel}
                                disabled={actionLoading}
                                className={styles.dangerBtn}
                            >
                                {actionLoading ? 'Отмена...' : 'Отозвать приглашение'}
                            </button>
                        )}

                        <Link href="/host/invitations" className={styles.secondaryBtn}>
                            Вернуться к списку
                        </Link>
                    </div>
                </section>
            </div>
        </div>
    );
}
