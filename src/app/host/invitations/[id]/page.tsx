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

    // Модальное окно отзыва приглашения (UC-15.1, UC-15.2)
    const [showCancelConfirm, setShowCancelConfirm] = useState<boolean>(false);

    // Режим редактирования приглашения (UC-16.1 - UC-16.4)
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [editError, setEditError] = useState<string | null>(null);
    const [editForm, setEditForm] = useState<{
        tenantName: string;
        startDate: string;
        endDate: string;
        price: string;
        deposit: string;
        prepayment: string;
        comment: string;
    }>({
        tenantName: '',
        startDate: '',
        endDate: '',
        price: '',
        deposit: '',
        prepayment: '',
        comment: '',
    });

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
            setSuccessMessage('Приглашение отправлено повторно');
            setTimeout(() => setSuccessMessage(null), 4000);
            await loadData();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось отправить приглашение повторно');
        } finally {
            setActionLoading(false);
        }
    };

    // UC-15.1 & UC-15.2: Отзыв приглашения с подтверждением
    const handleCancelConfirmed = async () => {
        if (!invitation) return;

        setActionLoading(true);
        setError(null);
        try {
            await InvitationsService.cancel(invitation.id);
            setSuccessMessage('Приглашение успешно отозвано');
            setTimeout(() => setSuccessMessage(null), 4000);
            await loadData();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось отозвать приглашение');
        } finally {
            setActionLoading(false);
        }
    };

    // UC-16.1: Переход в режим редактирования
    const handleStartEdit = () => {
        if (!invitation) return;
        setEditForm({
            tenantName: invitation.tenantName || '',
            startDate: invitation.startDate || '',
            endDate: invitation.endDate || '',
            price: invitation.price != null ? String(invitation.price) : '',
            deposit: invitation.deposit != null ? String(invitation.deposit) : '',
            prepayment: invitation.prepayment != null ? String(invitation.prepayment) : '',
            comment: invitation.comment || '',
        });
        setEditError(null);
        setIsEditing(true);
    };

    const handleCancelEdit = () => {
        setIsEditing(false);
        setEditError(null);
    };

    // Сохранение изменений приглашения
    const handleSaveEdit = async () => {
        if (!invitation) return;
        setEditError(null);

        // Валидация дат
        if (editForm.startDate && editForm.endDate) {
            if (new Date(editForm.endDate) < new Date(editForm.startDate)) {
                setEditError('Дата выезда не может быть раньше даты заезда');
                return;
            }
        }

        // Валидация числовых полей
        const numPrice = editForm.price !== '' ? Number(editForm.price) : null;
        const numDeposit = editForm.deposit !== '' ? Number(editForm.deposit) : null;
        const numPrepayment = editForm.prepayment !== '' ? Number(editForm.prepayment) : null;

        if (numPrice !== null && (isNaN(numPrice) || numPrice < 0)) {
            setEditError('Стоимость проживания должна быть неотрицательным числом');
            return;
        }
        if (numDeposit !== null && (isNaN(numDeposit) || numDeposit < 0)) {
            setEditError('Размер залога должен быть неотрицательным числом');
            return;
        }
        if (numPrepayment !== null && (isNaN(numPrepayment) || numPrepayment < 0)) {
            setEditError('Размер предоплаты должен быть неотрицательным числом');
            return;
        }

        setActionLoading(true);
        try {
            const updated = await InvitationsService.update(invitation.id, {
                tenantName: editForm.tenantName,
                startDate: editForm.startDate || null,
                endDate: editForm.endDate || null,
                price: numPrice,
                deposit: numDeposit,
                prepayment: numPrepayment,
                comment: editForm.comment,
            });
            setInvitation(updated);
            setIsEditing(false);
            setSuccessMessage('Условия приглашения обновлены. Гостю отправлено уведомление.');
            setTimeout(() => setSuccessMessage(null), 5000);
            await loadData();
        } catch (err) {
            setEditError(err instanceof Error ? err.message : 'Не удалось сохранить изменения');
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

    const priceText = invitation.price != null
        ? `${invitation.price.toLocaleString('ru-RU')} ₽ / месяц`
        : '—';

    const depositText = invitation.deposit != null && invitation.deposit > 0
        ? `${invitation.deposit.toLocaleString('ru-RU')} ₽`
        : 'Без залога';

    const prepaymentText = invitation.prepayment != null && invitation.prepayment > 0
        ? `${invitation.prepayment.toLocaleString('ru-RU')} ₽`
        : 'Без предоплаты';

    const isActionableStatus = invitation.status === 'pending' || invitation.status === 'opened';
    const canCancel = isActionableStatus && !invitation.contractSigned;
    const canEdit = isActionableStatus && !invitation.contractSigned;
    const wasUpdated = Boolean(invitation.updatedAt && invitation.updatedAt !== invitation.createdAt);

    return (
        <div className={styles.container}>
            <Link href="/host/invitations" className={styles.backLink}>
                ← К списку приглашений
            </Link>

            <header className={styles.header}>
                <div className={styles.headerTitleRow}>
                    <h1 className={styles.title}>
                        Приглашение #{invitation.id.slice(0, 8)}
                    </h1>
                    <span className={getBadgeClass(invitation.status)}>
                        {INVITATION_STATUS_LABELS[invitation.status] || invitation.status}
                    </span>
                </div>
                {wasUpdated && (
                    <div className={styles.updatedBadge}>
                        Обновлено: {new Date(invitation.updatedAt).toLocaleString('ru-RU')} (Владелец)
                    </div>
                )}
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

            {editError && <div className={styles.error}>{editError}</div>}

            <div className={styles.sections}>
                {/* 1. Данные арендатора */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Арендатор</h2>
                    <div className={styles.grid2}>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Имя арендатора</span>
                            {isEditing ? (
                                <input
                                    type="text"
                                    value={editForm.tenantName}
                                    onChange={(e) => setEditForm({ ...editForm, tenantName: e.target.value })}
                                    placeholder="Имя арендатора"
                                    className={styles.input}
                                />
                            ) : (
                                <span className={styles.fieldValue}>{invitation.tenantName || 'Не указано'}</span>
                            )}
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Email арендатора</span>
                            <span className={styles.fieldValue}>{invitation.tenantEmail}</span>
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Роль</span>
                            <span className={styles.fieldValue}>
                                {invitation.role === 'guest' ? 'Гость' : 'Арендатор'}
                            </span>
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Статус аккаунта</span>
                            <span className={styles.fieldValue}>
                                {invitation.tenantUserId ? 'Привязан к аккаунту' : 'Не зарегистрирован'}
                            </span>
                        </div>
                    </div>
                </section>

                {/* 2. Данные помещения */}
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

                {/* 3. Условия проживания */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Условия проживания</h2>
                    <div className={styles.grid4}>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Даты проживания</span>
                            {isEditing ? (
                                <div className={styles.dateInputs}>
                                    <input
                                        type="date"
                                        value={editForm.startDate}
                                        onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })}
                                        className={styles.input}
                                        title="Дата заезда"
                                    />
                                    <span style={{ alignSelf: 'center', color: '#94a3b8' }}>—</span>
                                    <input
                                        type="date"
                                        value={editForm.endDate}
                                        onChange={(e) => setEditForm({ ...editForm, endDate: e.target.value })}
                                        className={styles.input}
                                        title="Дата выезда"
                                    />
                                </div>
                            ) : (
                                <span className={styles.fieldValue}>{datesText}</span>
                            )}
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Стоимость проживания (₽/мес)</span>
                            {isEditing ? (
                                <input
                                    type="number"
                                    min="0"
                                    value={editForm.price}
                                    onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                                    placeholder="Стоимость"
                                    className={styles.input}
                                />
                            ) : (
                                <span className={styles.fieldValue}>{priceText}</span>
                            )}
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Залог (₽)</span>
                            {isEditing ? (
                                <input
                                    type="number"
                                    min="0"
                                    value={editForm.deposit}
                                    onChange={(e) => setEditForm({ ...editForm, deposit: e.target.value })}
                                    placeholder="Залог"
                                    className={styles.input}
                                />
                            ) : (
                                <span className={styles.fieldValue}>{depositText}</span>
                            )}
                        </div>
                        <div className={styles.fieldItem}>
                            <span className={styles.fieldLabel}>Предоплата (₽)</span>
                            {isEditing ? (
                                <input
                                    type="number"
                                    min="0"
                                    value={editForm.prepayment}
                                    onChange={(e) => setEditForm({ ...editForm, prepayment: e.target.value })}
                                    placeholder="Предоплата"
                                    className={styles.input}
                                />
                            ) : (
                                <span className={styles.fieldValue}>{prepaymentText}</span>
                            )}
                        </div>
                    </div>
                </section>

                {/* 4. Сообщение / комментарий */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Комментарий к приглашению</h2>
                    {isEditing ? (
                        <textarea
                            value={editForm.comment}
                            onChange={(e) => setEditForm({ ...editForm, comment: e.target.value })}
                            placeholder="Комментарий для арендатора..."
                            className={styles.textarea}
                            rows={3}
                        />
                    ) : invitation.comment ? (
                        <div className={styles.commentBox}>
                            «{invitation.comment}»
                        </div>
                    ) : (
                        <div style={{ color: '#64748b', fontSize: '0.875rem' }}>
                            Комментарий отсутствует
                        </div>
                    )}
                </section>

                {/* 5. История изменений статусов */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>История изменений</h2>
                    {invitation.history && invitation.history.length > 0 ? (
                        <div className={styles.timeline}>
                            {invitation.history.map((h) => (
                                <div key={h.id} className={styles.timelineItem}>
                                    <div className={styles.timelineHead}>
                                        <span className={styles.timelineTitle}>{h.title}</span>
                                        <span className={styles.timelineDate}>
                                            {new Date(h.occurredAt).toLocaleString('ru-RU')}
                                        </span>
                                    </div>
                                    {h.description && (
                                        <div className={styles.timelineDesc}>{h.description}</div>
                                    )}
                                    {h.actorUserId && (
                                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                                            Автор изменения: {h.actorUserId === invitation.hostUserId ? 'Владелец' : h.actorUserId}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div style={{ color: '#64748b', fontSize: '0.875rem' }}>
                            История статусов пока пуста
                        </div>
                    )}
                </section>

                {/* 6. Ссылка для приглашаемого */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Ссылка для арендатора</h2>
                    {invitation.status === 'cancelled' ? (
                        <div className={styles.contractNotice}>
                            Приглашение отозвано. Ссылка заблокирована и недоступна для арендатора.
                        </div>
                    ) : (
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
                    )}
                </section>

                {/* 7. Управление приглашением */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>Действия</h2>

                    {invitation.contractSigned && (
                        <div className={styles.contractNotice}>
                            Действия недоступны: договор аренды подписан.
                        </div>
                    )}

                    {!invitation.contractSigned && invitation.status === 'accepted' && (
                        <div className={styles.contractNotice}>
                            Приглашение принято арендатором! Теперь вы можете перейти к заполнению параметров и оформлению договора найма.
                        </div>
                    )}

                    {!invitation.contractSigned && invitation.status === 'cancelled' && (
                        <div className={styles.contractNotice}>
                            Редактирование условий недоступно: приглашение отозвано.
                        </div>
                    )}

                    {!invitation.contractSigned && invitation.status === 'declined' && (
                        <div className={styles.contractNotice}>
                            Редактирование условий недоступно: гость отклонил приглашение.
                        </div>
                    )}

                    {!invitation.contractSigned && invitation.status === 'expired' && (
                        <div className={styles.contractNotice}>
                            Редактирование условий недоступно: срок действия приглашения истёк.
                        </div>
                    )}

                    <div className={styles.actions}>
                        {isEditing ? (
                            <>
                                <button
                                    type="button"
                                    onClick={handleSaveEdit}
                                    disabled={actionLoading}
                                    className={styles.primaryBtn}
                                >
                                    {actionLoading ? 'Сохранение...' : 'Сохранить изменения'}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleCancelEdit}
                                    disabled={actionLoading}
                                    className={styles.secondaryBtn}
                                >
                                    Отмена
                                </button>
                            </>
                        ) : (
                            <>
                                {!invitation.contractSigned && invitation.status === 'accepted' && (
                                    <Link
                                        href={`/host/contracts/new?invitationId=${invitation.id}`}
                                        className={styles.primaryBtn}
                                    >
                                        Оформить договор найма →
                                    </Link>
                                )}

                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={handleStartEdit}
                                        disabled={actionLoading}
                                        className={styles.secondaryBtn}
                                    >
                                        Редактировать условия
                                    </button>
                                )}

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

                                {canCancel && (
                                    <button
                                        type="button"
                                        onClick={() => setShowCancelConfirm(true)}
                                        disabled={actionLoading}
                                        className={styles.dangerBtn}
                                    >
                                        Отозвать приглашение
                                    </button>
                                )}

                                <Link href="/host/invitations" className={styles.secondaryBtn}>
                                    Вернуться к списку
                                </Link>
                            </>
                        )}
                    </div>
                </section>
            </div>

            {/* Модальное окно подтверждения отзыва приглашения (UC-15.1, UC-15.2) */}
            {showCancelConfirm && (
                <div
                    className={styles.modalOverlay}
                    onClick={() => !actionLoading && setShowCancelConfirm(false)}
                >
                    <div
                        className={styles.modalCard}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 className={styles.modalTitle}>Отозвать приглашение?</h3>
                        <p className={styles.modalText}>
                            Приглашение станет недействительным, а арендатор больше не сможет принять его. Ссылка будет заблокирована.
                        </p>
                        <div className={styles.modalActions}>
                            <button
                                type="button"
                                className={styles.modalSecondaryBtn}
                                onClick={() => setShowCancelConfirm(false)}
                                disabled={actionLoading}
                            >
                                Не отзывать
                            </button>
                            <button
                                type="button"
                                className={styles.modalDangerBtn}
                                onClick={async () => {
                                    await handleCancelConfirmed();
                                    setShowCancelConfirm(false);
                                }}
                                disabled={actionLoading}
                            >
                                {actionLoading ? 'Отзыв...' : 'Да, отозвать'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
