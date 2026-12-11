'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
    type IHostStayFilter,
    type IHostStayMonitoringItem,
    STAY_STAGE_LABELS,
    STAY_STAGE_TONES,
} from '@/shared/types/stay';
import styles from './hostStays.module.scss';

const TABS: { key: IHostStayFilter; label: string }[] = [
    { key: 'all', label: 'Все проживания' },
    { key: 'living', label: 'Проживают сейчас' },
    { key: 'upcoming', label: 'Ожидают заезда' },
    { key: 'checkout_pending', label: 'Ожидают выселения' },
    { key: 'completed', label: 'Завершенные' },
];

function formatDate(iso?: string | null): string {
    if (!iso) return '—';
    try {
        return new Date(iso).toLocaleDateString('ru-RU', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    } catch {
        return iso;
    }
}

function formatTime(iso?: string | null): string {
    if (!iso) return '';
    try {
        return new Date(iso).toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return '';
    }
}

export function HostStaysDashboard() {
    const [stays, setStays] = useState<IHostStayMonitoringItem[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<IHostStayFilter>('all');
    const [searchQuery, setSearchQuery] = useState<string>('');

    const loadStays = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const url = activeTab === 'all'
                ? '/api/host/stays'
                : `/api/host/stays?filter=${encodeURIComponent(activeTab)}`;
            const res = await fetch(url);
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || 'Не удалось загрузить данные мониторинга');
            }
            const data = await res.json();
            setStays(data.stays || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка при загрузке проживаний');
        } finally {
            setLoading(false);
        }
    }, [activeTab]);

    useEffect(() => {
        void loadStays();
    }, [loadStays]);

    // Метрики
    const metrics = useMemo(() => {
        const total = stays.length;
        const living = stays.filter((s) => s.progress.currentStage === 'living' || s.progress.currentStage === 'arrived').length;
        const upcoming = stays.filter((s) => s.progress.currentStage === 'upcoming' || s.progress.currentStage === 'checkin_ready').length;
        const checkoutPending = stays.filter((s) => s.indicators.checkoutReportSubmitted && !s.indicators.checkoutConfirmed).length;
        return { total, living, upcoming, checkoutPending };
    }, [stays]);

    // Поиск
    const filteredStays = useMemo(() => {
        if (!searchQuery.trim()) return stays;
        const q = searchQuery.toLowerCase().trim();
        return stays.filter((s) =>
            s.contractNumber?.toLowerCase().includes(q) ||
            s.tenant?.name?.toLowerCase().includes(q) ||
            s.tenant?.phone?.toLowerCase().includes(q) ||
            s.tenant?.email?.toLowerCase().includes(q) ||
            s.listing?.title?.toLowerCase().includes(q) ||
            s.listing?.address?.toLowerCase().includes(q) ||
            s.listing?.city?.toLowerCase().includes(q)
        );
    }, [stays, searchQuery]);

    const getStageToneClass = (stage: IHostStayMonitoringItem['progress']['currentStage']) => {
        const tone = STAY_STAGE_TONES[stage] || 'muted';
        switch (tone) {
            case 'success': return styles.stageSuccess;
            case 'warning': return styles.stageWarning;
            case 'danger': return styles.stageDanger;
            case 'info': return styles.stageInfo;
            default: return styles.stageMuted;
        }
    };

    return (
        <div className={styles.pageContainer}>
            {/* Заголовок страницы */}
            <div className={styles.headerSection}>
                <div className={styles.titleArea}>
                    <h1 className={styles.title}>Мониторинг активных проживаний</h1>
                    <p className={styles.subtitle}>
                        Сквозной контроль всего пребывания гостей: заселение, чек-ин инспекция, цифровые IoT-ключи и отчет о выселении
                    </p>
                </div>
                <div className={styles.headerActions}>
                    <button type="button" onClick={loadStays} className={styles.refreshBtn}>
                        🔄 Обновить
                    </button>
                    <Link href="/host/invitations" className={styles.primaryLinkBtn}>
                        + Пригласить жильца
                    </Link>
                </div>
            </div>

            {/* Метрики */}
            <div className={styles.metricsGrid}>
                <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Всего в мониторинге</span>
                    <span className={styles.metricValue}>{metrics.total}</span>
                    <span className={styles.metricSub}>Договоры найма объекта</span>
                </div>
                <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Проживают сейчас</span>
                    <span className={styles.metricValue} style={{ color: '#059669' }}>
                        {metrics.living}
                    </span>
                    <span className={styles.metricSub}>Гости заселены в объект</span>
                </div>
                <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Ожидают проверки выселения</span>
                    <span className={styles.metricValue} style={{ color: metrics.checkoutPending > 0 ? '#ea580c' : '#0f172a' }}>
                        {metrics.checkoutPending}
                    </span>
                    <span className={styles.metricSub}>Требуют проверки отчета и возврата залога</span>
                </div>
                <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Предстоящие заезды</span>
                    <span className={styles.metricValue} style={{ color: '#2563eb' }}>
                        {metrics.upcoming}
                    </span>
                    <span className={styles.metricSub}>Готовятся к заселению</span>
                </div>
            </div>

            {/* Фильтры и поиск */}
            <div className={styles.controlsBar}>
                <div className={styles.tabsRow}>
                    {TABS.map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveTab(tab.key)}
                            className={`${styles.tabBtn} ${activeTab === tab.key ? styles.activeTab : ''}`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className={styles.searchRow}>
                    <input
                        type="text"
                        placeholder="Поиск по нанимателю, телефону, адресу, городу или номеру договора (HS-...)..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className={styles.searchInput}
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className={styles.resetBtn}
                        >
                            Сбросить
                        </button>
                    )}
                </div>
            </div>

            {/* Контент: Состояния */}
            {loading ? (
                <div className={styles.loadingBox}>
                    <div className={styles.spinner} />
                    <span>Загрузка данных мониторинга проживаний...</span>
                </div>
            ) : error ? (
                <div className={styles.emptyState}>
                    <span style={{ fontSize: '2rem' }}>⚠️</span>
                    <h3 className={styles.emptyTitle}>Ошибка мониторинга</h3>
                    <p className={styles.emptySubtitle}>{error}</p>
                    <button type="button" onClick={loadStays} className={styles.primaryLinkBtn}>
                        Повторить попытку
                    </button>
                </div>
            ) : filteredStays.length === 0 ? (
                <div className={styles.emptyState}>
                    <span style={{ fontSize: '2.5rem' }}>🏠</span>
                    <h3 className={styles.emptyTitle}>
                        {searchQuery ? 'Ничего не найдено' : 'Нет активных проживаний по данному фильтру'}
                    </h3>
                    <p className={styles.emptySubtitle}>
                        {searchQuery
                            ? 'Попробуйте изменить поисковый запрос или переключить вкладку фильтра.'
                            : 'Когда наниматель подпишет договор найма, его проживание автоматически появится на этой панели мониторинга.'}
                    </p>
                    <Link href="/host/invitations" className={styles.primaryLinkBtn}>
                        Перейти к приглашениям жильцов
                    </Link>
                </div>
            ) : (
                <div className={styles.cardsList}>
                    {filteredStays.map((stay) => {
                        const cover = stay.listing.images?.[0] || '/rooms/room.png';
                        const stageLabel = STAY_STAGE_LABELS[stay.progress.currentStage] || stay.progress.stageLabel;
                        const isAwaitingCheckoutVerification = stay.indicators.checkoutReportSubmitted && !stay.indicators.checkoutConfirmed;

                        return (
                            <article key={stay.contractId} className={styles.stayCard}>
                                {/* Верхний блок: Помещение и статус */}
                                <div className={styles.cardHeader}>
                                    <div className={styles.propertyBlock}>
                                        <div className={styles.propertyThumb}>
                                            <Image
                                                src={cover}
                                                alt={stay.listing.title || 'Помещение'}
                                                fill
                                                style={{ objectFit: 'cover' }}
                                                sizes="4.5rem"
                                            />
                                        </div>
                                        <div className={styles.propertyMeta}>
                                            <Link href={`/listings/${stay.listing.id}`} className={styles.propertyTitle}>
                                                {stay.listing.title || 'Помещение в аренду'}
                                            </Link>
                                            <span className={styles.propertyAddress}>
                                                📍 {stay.listing.city ? `${stay.listing.city}, ` : ''}{stay.listing.address}
                                            </span>
                                            <span className={styles.contractBadge}>
                                                📄 Договор №{stay.contractNumber || stay.contractId.slice(0, 8)}
                                            </span>
                                        </div>
                                    </div>

                                    <div className={styles.statusArea}>
                                        <span className={`${styles.stageBadge} ${getStageToneClass(stay.progress.currentStage)}`}>
                                            ● {stageLabel}
                                        </span>
                                        <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                            Аренда: <strong>{stay.price.toLocaleString('ru-RU')} ₽</strong>
                                            {stay.deposit > 0 && ` · Залог: ${stay.deposit.toLocaleString('ru-RU')} ₽`}
                                        </span>
                                    </div>
                                </div>

                                {/* Шкала прогресса проживания */}
                                <div className={styles.progressSection}>
                                    <div className={styles.progressHeader}>
                                        <span className={styles.progressLabel}>
                                            {stay.progress.currentStage === 'upcoming'
                                                ? `Заезд запланирован на ${formatDate(stay.dates.startDate)}`
                                                : stay.progress.currentStage === 'completed'
                                                ? 'Проживание завершено'
                                                : `День ${stay.progress.daysElapsed} из ${stay.progress.totalDays} (осталось ${stay.progress.daysRemaining} дн.)`}
                                        </span>
                                        <span className={styles.progressDates}>
                                            {formatDate(stay.dates.startDate)} ({stay.dates.checkInTime || '14:00'}) → {formatDate(stay.dates.endDate)} ({stay.dates.checkOutTime || '12:00'})
                                        </span>
                                    </div>
                                    <div className={styles.progressBarTrack}>
                                        <div
                                            className={styles.progressBarFill}
                                            style={{ width: `${Math.min(100, Math.max(0, stay.progress.percentComplete))}%` }}
                                        />
                                    </div>
                                    <div className={styles.progressSub}>
                                        <span>Прогресс: {stay.progress.percentComplete}%</span>
                                        <span>
                                            {stay.progress.isCheckinDay
                                                ? 'Сегодня день заезда'
                                                : stay.progress.isCheckoutDay
                                                ? 'Сегодня день выезда'
                                                : `До выезда: ${stay.progress.daysRemaining} дн.`}
                                        </span>
                                    </div>
                                </div>

                                {/* Наниматель и детали */}
                                <div className={styles.infoGrid}>
                                    <div className={styles.infoItem}>
                                        <span className={styles.infoLabel}>Наниматель</span>
                                        <span className={styles.infoValue}>{stay.tenant.name || 'Гость'}</span>
                                        <span className={styles.infoSub}>
                                            {stay.tenant.phone ? (
                                                <a href={`tel:${stay.tenant.phone}`} style={{ color: '#2563eb', textDecoration: 'none' }}>
                                                    📞 {stay.tenant.phone}
                                                </a>
                                            ) : (
                                                '📞 Телефон не указан'
                                            )}
                                        </span>
                                    </div>

                                    <div className={styles.infoItem}>
                                        <span className={styles.infoLabel}>Электронная почта</span>
                                        <span className={styles.infoValue}>
                                            {stay.tenant.email ? (
                                                <a href={`mailto:${stay.tenant.email}`} style={{ color: '#2563eb', textDecoration: 'none' }}>
                                                    ✉️ {stay.tenant.email}
                                                </a>
                                            ) : (
                                                '✉️ Email не указан'
                                            )}
                                        </span>
                                        <span className={styles.infoSub}>Для уведомлений и отчетов</span>
                                    </div>

                                    <div className={styles.infoItem}>
                                        <span className={styles.infoLabel}>Сроки найма</span>
                                        <span className={styles.infoValue}>
                                            {stay.progress.totalDays} суток
                                        </span>
                                        <span className={styles.infoSub}>
                                            Выезд: {formatDate(stay.dates.endDate)} до {stay.dates.checkOutTime || '12:00'}
                                        </span>
                                    </div>
                                </div>

                                {/* Чекпоинты жизненного цикла */}
                                <div className={styles.checkpointsSection}>
                                    <span className={styles.checkpointsTitle}>Сквозные чекпоинты пребывания:</span>
                                    <div className={styles.checkpointsGrid}>
                                        <span className={`${styles.checkpointPill} ${stay.indicators.contractSigned ? styles.checkpointDone : styles.checkpointPending}`}>
                                            {stay.indicators.contractSigned ? '✓ Договор подписан (ПЭП)' : '⏳ Договор не подписан'}
                                        </span>

                                        <span className={`${styles.checkpointPill} ${stay.indicators.arrivalConfirmed ? styles.checkpointDone : styles.checkpointPending}`}>
                                            {stay.indicators.arrivalConfirmed
                                                ? `✓ Прибыл ${formatDate(stay.indicators.arrivedAt)} ${formatTime(stay.indicators.arrivedAt)}`
                                                : '⏳ Прибытие ожидается'}
                                        </span>

                                        <span className={`${styles.checkpointPill} ${stay.indicators.inspectionCompleted ? styles.checkpointDone : styles.checkpointPending}`}>
                                            {stay.indicators.inspectionCompleted
                                                ? `✓ Чек-ин инспекция завершена ${formatDate(stay.indicators.inspectedAt)}`
                                                : '⏳ Инспекция не пройдена'}
                                        </span>

                                        <span className={`${styles.checkpointPill} ${stay.indicators.accessGranted ? styles.checkpointDone : styles.checkpointPending}`}>
                                            {stay.indicators.accessGranted ? '✓ IoT-ключи активны' : '🔒 Доступ заблокирован'}
                                        </span>

                                        <span className={`${styles.checkpointPill} ${
                                            stay.indicators.checkoutConfirmed
                                                ? styles.checkpointDone
                                                : stay.indicators.checkoutReportSubmitted
                                                ? styles.checkpointAlert
                                                : styles.checkpointPending
                                        }`}>
                                            {stay.indicators.checkoutConfirmed
                                                ? '✓ Выселение подтверждено'
                                                : stay.indicators.checkoutReportSubmitted
                                                ? `📦 Отчет о выезде сдан ${formatDate(stay.indicators.submittedAt)}`
                                                : '⏳ Выселение не начато'}
                                        </span>
                                    </div>
                                </div>

                                {/* Кнопки действий */}
                                <div className={styles.cardFooter}>
                                    {isAwaitingCheckoutVerification && (
                                        <Link
                                            href={`/host/contracts/${stay.contractId}`}
                                            className={styles.actionBtnWarning}
                                        >
                                            📦 Проверить отчет выселения и залог →
                                        </Link>
                                    )}

                                    <Link
                                        href={`/bookings/${stay.contractId}/access`}
                                        className={styles.actionBtnSecondary}
                                    >
                                        🔑 IoT-доступ
                                    </Link>

                                    <Link
                                        href={`/host/contracts/${stay.contractId}`}
                                        className={styles.actionBtnSecondary}
                                    >
                                        📄 Договор
                                    </Link>

                                    <Link
                                        href={`/messages`}
                                        className={styles.actionBtnPrimary}
                                    >
                                        💬 Чат с жильцом
                                    </Link>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
