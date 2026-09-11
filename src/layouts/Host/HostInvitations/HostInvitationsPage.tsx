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
    { key: 'pending', label: 'Отправленные' },
    { key: 'opened', label: 'Открытые' },
    { key: 'accepted', label: 'Принятые' },
    { key: 'draft', label: 'Черновики' },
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

    // Modal state
    const [modalOpen, setModalOpen] = useState(false);
    const [createLoading, setCreateLoading] = useState(false);
    const [form, setForm] = useState({
        listingId: '',
        tenantEmail: '',
        tenantName: '',
        role: 'tenant' as 'tenant' | 'guest',
        startDate: '',
        endDate: '',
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
                setForm((prev) => ({ ...prev, listingId: listData[0].id }));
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
                tenantName: form.tenantName,
                role: form.role,
                startDate: form.startDate || null,
                endDate: form.endDate || null,
                comment: form.comment || null,
            });
            setModalOpen(false);
            setForm({
                listingId: listings[0]?.id || '',
                tenantEmail: '',
                tenantName: '',
                role: 'tenant',
                startDate: '',
                endDate: '',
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

    const handleCancel = async (id: string) => {
        if (!window.confirm('Отозвать это приглашение? Ссылка станет недействительной.')) return;
        setPendingId(id);
        setError(null);
        try {
            await InvitationsService.cancel(id);
            setSuccessMessage('Приглашение отозвано');
            setTimeout(() => setSuccessMessage(null), 4000);
            await loadData();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось отозвать приглашение');
        } finally {
            setPendingId(null);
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
                <div className={styles.loading}>
                    Загрузка списка приглашений...
                </div>
            )}

            {!loading && invitations && invitations.length === 0 && (
                <div className={styles.empty}>
                    <h3>{statusFilter === 'all' ? 'Пока нет приглашений' : 'В этой категории ничего не найдено'}</h3>
                    <p>
                        Отправьте приглашение арендатору или гостю по email, чтобы он мог принять условия и быстро заселиться.
                    </p>
                    {statusFilter === 'all' && (
                        <button
                            type="button"
                            className={styles.primaryBtn}
                            onClick={() => setModalOpen(true)}
                        >
                            Создать первое приглашение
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

                        return (
                            <article key={inv.id} className={styles.card}>
                                <div className={styles.cardTop}>
                                    <div className={styles.propInfo}>
                                        <div className={styles.propCover}>
                                            <Image
                                                src={cover}
                                                alt={inv.listing?.title || 'Объект'}
                                                fill
                                                style={{ objectFit: 'cover' }}
                                                sizes="4rem"
                                            />
                                        </div>
                                        <div className={styles.propMeta}>
                                            <Link href={`/listings/${inv.listingId}`} className={styles.propTitle}>
                                                {inv.listing?.title || 'Помещение'}
                                            </Link>
                                            <div className={styles.propAddress}>
                                                {inv.listing?.city ? `${inv.listing.city}, ` : ''}{inv.listing?.address}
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
                                    <div>
                                        <strong>Арендатор:</strong> {inv.tenantName || 'Не указано'}
                                    </div>
                                    <div>
                                        <strong>Email:</strong> {inv.tenantEmail}
                                    </div>
                                    <div>
                                        <strong>Помещение:</strong>{' '}
                                        <Link href={`/listings/${inv.listingId}`} style={{ color: 'inherit', textDecoration: 'underline' }}>
                                            {inv.listing?.title || 'Помещение'}
                                        </Link>
                                    </div>
                                    <div>
                                        <strong>Даты:</strong> {datesText}
                                    </div>
                                    <div>
                                        <strong>Роль:</strong> {inv.role === 'guest' ? 'Гость' : 'Арендатор'}
                                    </div>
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
                                    </div>

                                    <div className={styles.actions}>
                                        <Link href={`/host/invitations/${inv.id}`} className={styles.detailsBtn}>
                                            Открыть карточку
                                        </Link>

                                        <button
                                            type="button"
                                            onClick={() => handleCopyLink(inv.token)}
                                            className={styles.actionBtn}
                                            title="Скопировать ссылку для жильца"
                                        >
                                            Копировать ссылку
                                        </button>

                                        {(inv.status === 'pending' || inv.status === 'opened' || inv.status === 'expired') && (
                                            <button
                                                type="button"
                                                onClick={() => handleResend(inv.id)}
                                                disabled={pendingId === inv.id}
                                                className={styles.actionBtn}
                                            >
                                                {pendingId === inv.id ? 'Отправка...' : 'Отправить повторно'}
                                            </button>
                                        )}

                                        {(inv.status === 'pending' || inv.status === 'opened') && (
                                            <button
                                                type="button"
                                                onClick={() => handleCancel(inv.id)}
                                                disabled={pendingId === inv.id}
                                                className={styles.dangerActionBtn}
                                            >
                                                {pendingId === inv.id ? 'Отмена...' : 'Отозвать'}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </article>
                        );
                    })}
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
                                    onChange={(e) => setForm({ ...form, listingId: e.target.value })}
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
                                        onChange={(e) => setForm({ ...form, role: e.target.value as any })}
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
