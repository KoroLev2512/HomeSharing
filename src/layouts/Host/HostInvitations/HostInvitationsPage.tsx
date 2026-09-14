"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { InvitationsService } from '@/shared/lib/invitationsService';
import { HostListingsService } from '@/shared/lib/hostListingsService';
import { INVITATION_STATUS_LABELS, type IInvitation, type InvitationStatus } from '@/shared/types/invitation';
import type { IListing } from '@/shared/types/listing';
import styles from './invitations.module.scss';

const TAB_FILTERS = [
    { key: 'all', label: 'Все' },
    { key: 'draft', label: 'Черновики' },
    { key: 'pending', label: 'Отправленные' },
    { key: 'opened', label: 'Открытые' },
    { key: 'accepted', label: 'Принятые' },
    { key: 'declined', label: 'Отклонённые' },
    { key: 'cancelled', label: 'Отозванные' },
    { key: 'expired', label: 'Истёкшие' },
];

export const HostInvitationsPage: React.FC = () => {
    const [invitations, setInvitations] = useState<IInvitation[] | null>(null);
    const [listings, setListings] = useState<IListing[]>([]);
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [pendingId, setPendingId] = useState<string | null>(null);

    // Custom modal confirmation for revocation (UC-15)
    const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
    const [cancelLoading, setCancelLoading] = useState<boolean>(false);

    // Modal state for create invitation
    const [modalOpen, setModalOpen] = useState(false);
    const [createLoading, setCreateLoading] = useState(false);
    const [form, setForm] = useState({
        listingId: '',
        tenantEmail: '',
        tenantName: '',
        role: 'tenant' as 'tenant' | 'guest',
        startDate: '',
        endDate: '',
        price: '',
        deposit: '',
        prepayment: '',
        comment: '',
    });

    const loadData = useCallback(async (filter = statusFilter) => {
        setLoading(true);
        setError(null);
        try {
            const [invData, listData] = await Promise.all([
                InvitationsService.listHost(filter),
                HostListingsService.list(),
            ]);
            setInvitations(invData);
            setListings(listData);
            if (listData.length > 0 && !form.listingId) {
                const first = listData[0];
                setForm((prev) => ({
                    ...prev,
                    listingId: first.id,
                    price: first.price ? String(first.price) : prev.price,
                }));
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить приглашения');
        } finally {
            setLoading(false);
        }
    }, [form.listingId, statusFilter]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const handleFilterChange = (filter: string) => {
        setStatusFilter(filter);
        void loadData(filter);
    };

    const handleListingSelect = (listingId: string) => {
        const found = listings.find((l) => l.id === listingId);
        setForm((prev) => ({
            ...prev,
            listingId,
            price: found?.price ? String(found.price) : prev.price,
        }));
    };

    const handleCreateSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.listingId) {
            setError('Выберите объект недвижимости');
            return;
        }
        if (!form.tenantEmail) {
            setError('Укажите email жильца');
            return;
        }

        setCreateLoading(true);
        setError(null);
        try {
            await InvitationsService.create({
                listingId: form.listingId,
                tenantEmail: form.tenantEmail,
                tenantName: form.tenantName || undefined,
                role: form.role,
                startDate: form.startDate || null,
                endDate: form.endDate || null,
                price: form.price ? Number(form.price) : undefined,
                deposit: form.deposit ? Number(form.deposit) : undefined,
                prepayment: form.prepayment ? Number(form.prepayment) : undefined,
                comment: form.comment || null,
            });
            setModalOpen(false);
            const first = listings[0];
            setForm({
                listingId: first?.id || '',
                tenantEmail: '',
                tenantName: '',
                role: 'tenant',
                startDate: '',
                endDate: '',
                price: first?.price ? String(first.price) : '',
                deposit: '',
                prepayment: '',
                comment: '',
            });
            setSuccessMessage('Приглашение успешно создано и отправлено на email жильца');
            setTimeout(() => setSuccessMessage(null), 5000);
            await loadData();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось создать приглашение');
        } finally {
            setCreateLoading(false);
        }
    };

    const handleResend = async (id: string) => {
        setPendingId(id);
        setError(null);
        try {
            await InvitationsService.resend(id);
            setSuccessMessage('Приглашение отправлено повторно');
            setTimeout(() => setSuccessMessage(null), 4000);
            await loadData();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось отправить приглашение');
        } finally {
            setPendingId(null);
        }
    };

    const handleCancelConfirmed = async () => {
        if (!cancelTargetId) return;
        setCancelLoading(true);
        setError(null);
        try {
            await InvitationsService.cancel(cancelTargetId);
            setSuccessMessage('Приглашение успешно отозвано');
            setTimeout(() => setSuccessMessage(null), 4000);
            setCancelTargetId(null);
            await loadData();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось отозвать приглашение');
        } finally {
            setCancelLoading(false);
        }
    };

    const handleCopyLink = async (token: string) => {
        const link = `${window.location.origin}/invitations/${token}`;
        try {
            await navigator.clipboard.writeText(link);
            setSuccessMessage('Ссылка на приглашение скопирована в буфер обмена');
            setTimeout(() => setSuccessMessage(null), 3500);
        } catch {
            prompt('Скопируйте ссылку вручную:', link);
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

    const currentTabLabel = TAB_FILTERS.find((f) => f.key === statusFilter)?.label || statusFilter;

    return (
        <div className={styles.root}>
            <div className={styles.toolbar}>
                <div>
                    <p className={styles.subtitle}>
                        {invitations === null
                            ? 'Загрузка...'
                            : `Всего приглашений: ${invitations.length}`}
                    </p>
                </div>
                <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => setModalOpen(true)}
                >
                    + Пригласить жильца
                </button>
            </div>

            <div className={styles.tabs}>
                {TAB_FILTERS.map((f) => (
                    <button
                        key={f.key}
                        type="button"
                        className={`${styles.tab} ${statusFilter === f.key ? styles.tabActive : ''}`}
                        onClick={() => handleFilterChange(f.key)}
                    >
                        {f.label}
                    </button>
                ))}
            </div>

            {error && (
                <div className={styles.error}>
                    <span>{error}</span>
                    <button type="button" className={styles.retryBtn} onClick={() => void loadData()}>
                        Повторить попытку
                    </button>
                </div>
            )}

            {successMessage && <div className={styles.success}>{successMessage}</div>}

            {loading && (
                <div className={styles.list}>
                    <div className={styles.loading}>
                        Загрузка списка приглашений...
                    </div>
                    {[1, 2, 3].map((idx) => (
                        <div key={idx} className={styles.skeletonCard}>
                            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                                <div style={{ width: '4rem', height: '4rem', borderRadius: '0.5rem', background: '#f1f5f9' }} />
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                                    <div className={styles.skeletonLine} style={{ width: '40%' }} />
                                    <div className={styles.skeletonLine} style={{ width: '25%' }} />
                                </div>
                            </div>
                            <div className={styles.skeletonLine} style={{ width: '100%', height: '2.5rem' }} />
                        </div>
                    ))}
                </div>
            )}

            {!loading && invitations && invitations.length === 0 && (
                <div className={styles.empty}>
                    <h3>{statusFilter === 'all' ? 'Пока нет приглашений' : 'В этой категории пока нет приглашений'}</h3>
                    <p>
                        {statusFilter === 'all'
                            ? 'Отправьте приглашение арендатору или гостю по email, чтобы запустить процесс заселения.'
                            : `Приглашений со статусом «${currentTabLabel}» не найдено.`}
                    </p>
                    {statusFilter === 'all' ? (
                        <button
                            type="button"
                            className={styles.primaryBtn}
                            onClick={() => setModalOpen(true)}
                        >
                            Создать первое приглашение
                        </button>
                    ) : (
                        <button
                            type="button"
                            className={styles.secondaryActionBtn}
                            onClick={() => handleFilterChange('all')}
                        >
                            Показать все приглашения
                        </button>
                    )}
                </div>
            )}

            {!loading && invitations && invitations.length > 0 && (
                <div className={styles.list}>
                    {invitations.map((inv) => {
                        const cover = inv.listing?.images?.[0] || '/rooms/room.png';
                        const datesText = inv.startDate && inv.endDate
                            ? `${inv.startDate} — ${inv.endDate}`
                            : inv.startDate
                            ? `с ${inv.startDate}`
                            : 'Без точных дат';
                        const isActionable = (inv.status === 'pending' || inv.status === 'opened') && !inv.contractSigned;

                        return (
                            <article key={inv.id} className={styles.card}>
                                <div className={styles.cardTop}>
                                    <div className={styles.propInfo}>
                                        <Link
                                            href={`/listings/${inv.listingId}`}
                                            className={styles.propCover}
                                            title="Перейти к помещению"
                                        >
                                            <Image
                                                src={cover}
                                                alt={inv.listing?.title || 'Объект'}
                                                fill
                                                style={{ objectFit: 'cover' }}
                                                sizes="4rem"
                                            />
                                        </Link>
                                        <div className={styles.propMeta}>
                                            <Link href={`/listings/${inv.listingId}`} className={styles.propTitle}>
                                                {inv.listing?.title || 'Помещение'}
                                            </Link>
                                            <div className={styles.propAddress}>
                                                {inv.listing?.city ? `${inv.listing.city}, ` : ''}{inv.listing?.address || 'Адрес не указан'}
                                            </div>
                                        </div>
                                    </div>

                                    <div className={styles.badges}>
                                        <span className={getBadgeClass(inv.status)}>
                                            {INVITATION_STATUS_LABELS[inv.status] || inv.status}
                                        </span>
                                    </div>
                                </div>

                                <div className={styles.tenantRow}>
                                    <div className={styles.fieldItem}>
                                        <span className={styles.fieldLabel}>Арендатор</span>
                                        <span className={styles.fieldValue}>{inv.tenantName || 'Не указано'}</span>
                                    </div>
                                    <div className={styles.fieldItem}>
                                        <span className={styles.fieldLabel}>Email</span>
                                        <span className={styles.fieldValue}>{inv.tenantEmail}</span>
                                    </div>
                                    <div className={styles.fieldItem}>
                                        <span className={styles.fieldLabel}>Помещение</span>
                                        <Link href={`/listings/${inv.listingId}`} className={styles.linkInline}>
                                            {inv.listing?.title || 'Помещение'}
                                        </Link>
                                    </div>
                                    <div className={styles.fieldItem}>
                                        <span className={styles.fieldLabel}>Даты</span>
                                        <span className={styles.fieldValue}>{datesText}</span>
                                    </div>
                                    {inv.price != null && (
                                        <div className={styles.fieldItem}>
                                            <span className={styles.fieldLabel}>Стоимость</span>
                                            <span className={styles.fieldValue}>{inv.price.toLocaleString('ru-RU')} ₽ / мес</span>
                                        </div>
                                    )}
                                    {inv.deposit != null && inv.deposit > 0 && (
                                        <div className={styles.fieldItem}>
                                            <span className={styles.fieldLabel}>Залог</span>
                                            <span className={styles.fieldValue}>{inv.deposit.toLocaleString('ru-RU')} ₽</span>
                                        </div>
                                    )}
                                    {inv.prepayment != null && inv.prepayment > 0 && (
                                        <div className={styles.fieldItem}>
                                            <span className={styles.fieldLabel}>Предоплата</span>
                                            <span className={styles.fieldValue}>{inv.prepayment.toLocaleString('ru-RU')} ₽</span>
                                        </div>
                                    )}
                                </div>

                                {inv.comment && (
                                    <div className={styles.commentBox}>
                                        «{inv.comment}»
                                    </div>
                                )}

                                <div className={styles.cardBottom}>
                                    <div className={styles.dateInfo}>
                                        Создано: {new Date(inv.createdAt).toLocaleDateString('ru-RU')}
                                        {(inv.status === 'pending' || inv.status === 'opened') && (
                                            <span> · Действительно до: {new Date(inv.expiresAt).toLocaleDateString('ru-RU')}</span>
                                        )}
                                        {inv.contractSigned && (
                                            <span className={styles.signedTag}> · Договор подписан</span>
                                        )}
                                    </div>

                                    <div className={styles.actions}>
                                        <Link href={`/host/invitations/${inv.id}`} className={styles.detailsBtn}>
                                            Открыть карточку
                                        </Link>

                                        {inv.status !== 'cancelled' && (
                                            <button
                                                type="button"
                                                onClick={() => handleCopyLink(inv.token)}
                                                className={styles.actionBtn}
                                                title="Скопировать ссылку для жильца"
                                            >
                                                Копировать ссылку
                                            </button>
                                        )}

                                        {(inv.status === 'pending' || inv.status === 'opened' || inv.status === 'expired') && !inv.contractSigned && (
                                            <button
                                                type="button"
                                                onClick={() => handleResend(inv.id)}
                                                disabled={pendingId === inv.id}
                                                className={styles.actionBtn}
                                            >
                                                {pendingId === inv.id ? 'Отправка...' : 'Отправить повторно'}
                                            </button>
                                        )}

                                        {isActionable && (
                                            <button
                                                type="button"
                                                onClick={() => setCancelTargetId(inv.id)}
                                                disabled={pendingId === inv.id}
                                                className={styles.dangerActionBtn}
                                            >
                                                Отозвать
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            {/* Модальное окно подтверждения отзыва приглашения (UC-15) */}
            {cancelTargetId && (
                <div
                    className={styles.modalBackdrop}
                    onClick={() => !cancelLoading && setCancelTargetId(null)}
                >
                    <div
                        className={styles.modalCard}
                        style={{ maxWidth: '28rem' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className={styles.modalHead}>
                            <h2>Отозвать приглашение?</h2>
                            <button
                                type="button"
                                className={styles.closeBtn}
                                onClick={() => setCancelTargetId(null)}
                                disabled={cancelLoading}
                            >
                                ×
                            </button>
                        </div>
                        <p style={{ color: '#475569', fontSize: '0.875rem', lineHeight: 1.5, margin: 0 }}>
                            Приглашение станет недействительным, а арендатор больше не сможет принять его. Ссылка будет заблокирована.
                        </p>
                        <div className={styles.modalFooter}>
                            <button
                                type="button"
                                className={styles.cancelBtn}
                                onClick={() => setCancelTargetId(null)}
                                disabled={cancelLoading}
                            >
                                Не отзывать
                            </button>
                            <button
                                type="button"
                                className={styles.dangerActionBtn}
                                style={{ height: '2.5rem', padding: '0 1.25rem' }}
                                onClick={handleCancelConfirmed}
                                disabled={cancelLoading}
                            >
                                {cancelLoading ? 'Отзыв...' : 'Да, отозвать'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal создания приглашения */}
            {modalOpen && (
                <div className={styles.modalBackdrop} onClick={() => setModalOpen(false)}>
                    <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.modalHead}>
                            <h2>Создать приглашение</h2>
                            <button
                                type="button"
                                className={styles.closeBtn}
                                onClick={() => setModalOpen(false)}
                            >
                                ×
                            </button>
                        </div>

                        <form onSubmit={handleCreateSubmit} className={styles.form}>
                            <div className={styles.field}>
                                <label>Объект недвижимости *</label>
                                <select
                                    className={styles.select}
                                    value={form.listingId}
                                    onChange={(e) => handleListingSelect(e.target.value)}
                                    required
                                >
                                    {listings.length === 0 ? (
                                        <option value="">Нет доступных помещений</option>
                                    ) : (
                                        listings.map((l) => (
                                            <option key={l.id} value={l.id}>
                                                {l.title} ({l.city}, {l.address})
                                            </option>
                                        ))
                                    )}
                                </select>
                            </div>

                            <div className={styles.field}>
                                <label>Email приглашаемого *</label>
                                <input
                                    type="email"
                                    className={styles.input}
                                    placeholder="tenant@example.com"
                                    value={form.tenantEmail}
                                    onChange={(e) => setForm({ ...form, tenantEmail: e.target.value })}
                                    required
                                />
                            </div>

                            <div className={styles.grid2}>
                                <div className={styles.field}>
                                    <label>Имя жильца (необязательно)</label>
                                    <input
                                        type="text"
                                        className={styles.input}
                                        placeholder="Иван Иванов"
                                        value={form.tenantName}
                                        onChange={(e) => setForm({ ...form, tenantName: e.target.value })}
                                    />
                                </div>

                                <div className={styles.field}>
                                    <label>Роль</label>
                                    <select
                                        className={styles.select}
                                        value={form.role}
                                        onChange={(e) => setForm({ ...form, role: e.target.value as 'tenant' | 'guest' })}
                                    >
                                        <option value="tenant">Арендатор</option>
                                        <option value="guest">Гость</option>
                                    </select>
                                </div>
                            </div>

                            <div className={styles.grid2}>
                                <div className={styles.field}>
                                    <label>Дата начала</label>
                                    <input
                                        type="date"
                                        className={styles.input}
                                        value={form.startDate}
                                        onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                                    />
                                </div>

                                <div className={styles.field}>
                                    <label>Дата окончания</label>
                                    <input
                                        type="date"
                                        className={styles.input}
                                        value={form.endDate}
                                        onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className={styles.grid3}>
                                <div className={styles.field}>
                                    <label>Стоимость (₽/мес)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        className={styles.input}
                                        placeholder="50 000"
                                        value={form.price}
                                        onChange={(e) => setForm({ ...form, price: e.target.value })}
                                    />
                                </div>

                                <div className={styles.field}>
                                    <label>Залог (₽)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        className={styles.input}
                                        placeholder="25 000"
                                        value={form.deposit}
                                        onChange={(e) => setForm({ ...form, deposit: e.target.value })}
                                    />
                                </div>

                                <div className={styles.field}>
                                    <label>Предоплата (₽)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        className={styles.input}
                                        placeholder="0"
                                        value={form.prepayment}
                                        onChange={(e) => setForm({ ...form, prepayment: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className={styles.field}>
                                <label>Сообщение для жильца</label>
                                <textarea
                                    className={styles.textarea}
                                    placeholder="Например: Ждем вас на заселение! Ключи можно забрать в локбоксе."
                                    value={form.comment}
                                    onChange={(e) => setForm({ ...form, comment: e.target.value })}
                                />
                            </div>

                            <div className={styles.modalFooter}>
                                <button
                                    type="button"
                                    className={styles.cancelBtn}
                                    onClick={() => setModalOpen(false)}
                                    disabled={createLoading}
                                >
                                    Отмена
                                </button>
                                <button
                                    type="submit"
                                    className={styles.primaryBtn}
                                    disabled={createLoading || listings.length === 0}
                                >
                                    {createLoading ? 'Отправка...' : 'Отправить приглашение'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
