"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { HostListingsService } from '@/shared/lib/hostListingsService';
import type { IListing, ListingStatus } from '@/shared/types/listing';
import { dealLabel, formatPrice } from '@/shared/lib/formatListing';
import { HostListingsSkeletonList, HostListingsToolbarSkeleton } from '@/layouts/Host/HostCabinetSkeletons';
import styles from './listings.module.scss';

const STATUS_LABELS: Record<string, string> = {
    active: 'Активно',
    occupied: 'Занято',
    maintenance: 'Обслуживание',
    archived: 'В архиве',
    draft: 'Черновик',
};

const STATUS_FILTERS: { key: string; label: string }[] = [
    { key: 'all', label: 'Все объекты' },
    { key: 'active', label: 'Активные' },
    { key: 'occupied', label: 'Занятые' },
    { key: 'maintenance', label: 'На обслуживании' },
    { key: 'archived', label: 'В архиве' },
];

export const HostListingsBoard: React.FC = () => {
    const [listings, setListings] = useState<IListing[] | null>(null);
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [error, setError] = useState<string | null>(null);
    const [pendingId, setPendingId] = useState<string | null>(null);

    const load = useCallback(async (filter = statusFilter) => {
        try {
            setError(null);
            const data = await HostListingsService.list(filter);
            setListings(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить объявления');
        }
    }, [statusFilter]);

    useEffect(() => {
        void load();
    }, [load]);

    const handleFilterChange = (newFilter: string) => {
        setStatusFilter(newFilter);
        setListings(null);
        void load(newFilter);
    };

    const handleStatusChange = async (id: string, newStatus: string) => {
        setPendingId(id);
        try {
            await HostListingsService.setStatus(id, newStatus);
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось обновить статус');
        } finally {
            setPendingId(null);
        }
    };

    const handleToggleArchive = async (id: string, currentStatus?: string) => {
        setPendingId(id);
        try {
            if (currentStatus === 'archived') {
                await HostListingsService.unarchive(id);
            } else {
                await HostListingsService.archive(id);
            }
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось изменить архивный статус');
        } finally {
            setPendingId(null);
        }
    };

    const handleDelete = useCallback(
        async (id: string) => {
            if (!window.confirm('Удалить объект недвижимости? Это действие нельзя отменить.')) return;
            setPendingId(id);
            try {
                await HostListingsService.remove(id);
                await load();
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Не удалось удалить объявление');
            } finally {
                setPendingId(null);
            }
        },
        [load],
    );

    const getBadgeClass = (status?: string) => {
        switch (status) {
            case 'occupied': return `${styles.statusBadge} ${styles.statusOccupied}`;
            case 'maintenance': return `${styles.statusBadge} ${styles.statusMaintenance}`;
            case 'archived': return `${styles.statusBadge} ${styles.statusArchived}`;
            case 'active':
            default:
                return `${styles.statusBadge} ${styles.statusActive}`;
        }
    };

    return (
        <div className={styles.root}>
            <div className={styles.toolbar}>
                {listings === null ? (
                    <HostListingsToolbarSkeleton />
                ) : (
                    <p className={styles.subtitle}>
                        {listings.length === 0
                            ? 'Помещений не найдено'
                            : `Всего в списке: ${listings.length}`}
                    </p>
                )}
                <Link href="/host/listings/new" className={styles.primaryBtn}>
                    + Добавить помещение
                </Link>
            </div>

            <div className={styles.statusTabs}>
                {STATUS_FILTERS.map((f) => (
                    <button
                        key={f.key}
                        type="button"
                        className={`${styles.statusTab} ${statusFilter === f.key ? styles.statusTabActive : ''}`}
                        onClick={() => handleFilterChange(f.key)}
                    >
                        {f.label}
                    </button>
                ))}
            </div>

            {error && <div className={styles.error}>{error}</div>}

            {listings === null ? <HostListingsSkeletonList count={3} /> : null}

            {listings && listings.length === 0 ? (
                <div className={styles.empty}>
                    <h3>{statusFilter === 'all' ? 'Разместите первое помещение' : 'Нет объектов в этой категории'}</h3>
                    <p>
                        {statusFilter === 'all'
                            ? 'Заполните карточку объекта. Гости смогут забронировать его или заселиться по приглашению.'
                            : 'В данном статусе сейчас нет ни одного помещения.'}
                    </p>
                    {statusFilter === 'all' && (
                        <Link href="/host/listings/new" className={styles.primaryBtn}>
                            Создать объявление
                        </Link>
                    )}
                </div>
            ) : null}

            {listings && listings.length > 0 && (
                <div className={styles.list}>
                    {listings.map((l) => {
                        const cover = l.images?.[0] ?? '/rooms/room.png';
                        const currentStatus = l.status || 'active';
                        const isArchived = currentStatus === 'archived';

                        return (
                            <article key={l.id} className={styles.card}>
                                <Link href={`/listings/${l.id}`} className={styles.cover} style={{ position: 'relative' }}>
                                    <Image
                                        src={cover}
                                        alt={l.title}
                                        fill
                                        sizes="(max-width: 48rem) 40vw, 10rem"
                                        style={{ objectFit: 'cover' }}
                                    />
                                </Link>
                                <div className={styles.body}>
                                    <div className={styles.cardHead}>
                                        <Link href={`/listings/${l.id}`} className={styles.cardTitle}>
                                            {l.title}
                                        </Link>
                                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                            <span className={getBadgeClass(currentStatus)}>
                                                {STATUS_LABELS[currentStatus] ?? currentStatus}
                                            </span>
                                            <span className={styles.dealBadge}>{dealLabel[l.dealType]}</span>
                                        </div>
                                    </div>
                                    <div className={styles.address}>
                                        {l.city}
                                        {l.address ? ` · ${l.address}` : ''}
                                    </div>
                                    <div className={styles.metaRow}>
                                        <span>
                                            <strong>{l.rooms === 0 ? 'Студия' : `${l.rooms}-комн.`}</strong>
                                            {' · '}
                                            {l.area} м²
                                        </span>
                                        <span className={styles.price}>{formatPrice(l.price, l.pricePeriod ?? null)}</span>
                                    </div>
                                    <div className={styles.actions}>
                                        <select
                                            className={styles.statusSelect}
                                            value={currentStatus}
                                            disabled={pendingId === l.id}
                                            onChange={(e) => handleStatusChange(l.id, e.target.value)}
                                            aria-label="Сменить статус помещения"
                                        >
                                            <option value="active">Активно</option>
                                            <option value="occupied">Занято</option>
                                            <option value="maintenance">На обслуживании</option>
                                            <option value="archived">В архиве</option>
                                        </select>

                                        <Link href={`/host/listings/${l.id}/instructions`} className={styles.secondaryBtn} title="Настроить бесконтактное заселение">
                                            Заселение
                                        </Link>
                                        <Link href={`/host/listings/${l.id}/edit`} className={styles.secondaryBtn}>
                                            Редактировать
                                        </Link>
                                        <Link href={`/listings/${l.id}`} className={styles.secondaryBtn}>
                                            Просмотр
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={() => handleToggleArchive(l.id, currentStatus)}
                                            disabled={pendingId === l.id}
                                            className={styles.secondaryBtn}
                                        >
                                            {isArchived ? 'Восстановить' : 'В архив'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(l.id)}
                                            disabled={pendingId === l.id}
                                            className={styles.dangerBtn}
                                        >
                                            {pendingId === l.id ? 'Удаляем...' : 'Удалить'}
                                        </button>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
