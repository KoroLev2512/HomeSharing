'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ContractsService } from '@/shared/lib/contractsService';
import {
    CONTRACT_STATUS_LABELS,
    CONTRACT_STATUS_TONE,
    type IContract,
} from '@/shared/types/contract';
import styles from './contracts.module.scss';

type TabKey = 'all' | 'action_needed' | 'active' | 'completed' | 'archived';

const TABS: { key: TabKey; label: string }[] = [
    { key: 'all', label: 'Все договоры' },
    { key: 'action_needed', label: 'Требуют действий' },
    { key: 'active', label: 'Подписаны и действуют' },
    { key: 'completed', label: 'Завершены' },
    { key: 'archived', label: 'Отменены / Архив' },
];

export default function HostContractsDashboardPage() {
    const [contracts, setContracts] = useState<IContract[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<TabKey>('all');
    const [searchQuery, setSearchQuery] = useState<string>('');

    const loadContracts = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await ContractsService.listHost();
            setContracts(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить реестр договоров');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadContracts();
    }, [loadContracts]);

    // Метрики
    const metrics = useMemo(() => {
        const total = contracts.length;
        const actionNeeded = contracts.filter((c) =>
            c.status === 'draft' ||
            c.status === 'generated' ||
            c.status === 'pending_signatures' ||
            c.status === 'signed_by_tenant'
        ).length;
        const activeOrSigned = contracts.filter((c) =>
            c.status === 'fully_signed' || c.status === 'active'
        ).length;
        const completed = contracts.filter((c) => c.status === 'completed').length;

        return { total, actionNeeded, activeOrSigned, completed };
    }, [contracts]);

    // Фильтрация
    const filteredContracts = useMemo(() => {
        let list = contracts;

        if (activeTab === 'action_needed') {
            list = list.filter((c) =>
                c.status === 'draft' ||
                c.status === 'generated' ||
                c.status === 'pending_signatures' ||
                c.status === 'signed_by_tenant'
            );
        } else if (activeTab === 'active') {
            list = list.filter((c) => c.status === 'fully_signed' || c.status === 'active');
        } else if (activeTab === 'completed') {
            list = list.filter((c) => c.status === 'completed');
        } else if (activeTab === 'archived') {
            list = list.filter((c) =>
                c.status === 'declined' ||
                c.status === 'cancelled' ||
                c.status === 'terminated'
            );
        }

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            list = list.filter((c) =>
                c.contractNumber?.toLowerCase().includes(q) ||
                c.tenantData?.fullName?.toLowerCase().includes(q) ||
                c.tenantEmail?.toLowerCase().includes(q) ||
                c.propertyData?.title?.toLowerCase().includes(q) ||
                c.propertyData?.address?.toLowerCase().includes(q) ||
                c.propertyData?.city?.toLowerCase().includes(q)
            );
        }

        return list;
    }, [contracts, activeTab, searchQuery]);

    const getToneClass = (status: IContract['status']) => {
        const tone = CONTRACT_STATUS_TONE[status] || 'muted';
        if (tone === 'success') return styles.toneSuccess;
        if (tone === 'danger') return styles.toneDanger;
        if (tone === 'info') return styles.toneInfo;
        return styles.toneMuted;
    };

    return (
        <div className={styles.pageContainer}>
            {/* Заголовок страницы */}
            <div className={styles.headerSection}>
                <div className={styles.titleArea}>
                    <h1 className={styles.title}>Договоры найма</h1>
                    <p className={styles.subtitle}>
                        Электронное оформление, подписание ПЭП по 63-ФЗ и управление жизненным циклом договоров аренды
                    </p>
                </div>
                <div className={styles.headerActions}>
                    <Link href="/host/invitations" className={styles.primaryLinkBtn}>
                        + Новое приглашение жильца
                    </Link>
                </div>
            </div>

            {/* Метрики */}
            <div className={styles.metricsGrid}>
                <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Всего договоров</span>
                    <span className={styles.metricValue}>{metrics.total}</span>
                </div>
                <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Требуют действий</span>
                    <span className={styles.metricValue} style={{ color: metrics.actionNeeded > 0 ? '#b45309' : '#0f172a' }}>
                        {metrics.actionNeeded}
                    </span>
                </div>
                <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Действуют и подписаны</span>
                    <span className={styles.metricValue} style={{ color: '#047857' }}>
                        {metrics.activeOrSigned}
                    </span>
                </div>
                <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Завершены</span>
                    <span className={styles.metricValue} style={{ color: '#64748b' }}>
                        {metrics.completed}
                    </span>
                </div>
            </div>

            {/* Фильтры и строка поиска */}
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
                        placeholder="Поиск по номеру договора (HS-...), нанимателю, email или адресу..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className={styles.searchInput}
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className={styles.secondaryBtn}
                        >
                            Сбросить
                        </button>
                    )}
                </div>
            </div>

            {/* Состояния загрузки и ошибок */}
            {loading ? (
                <div className={styles.loadingBox}>
                    <div className={styles.spinner} />
                    <span>Загрузка договоров найма...</span>
                </div>
            ) : error ? (
                <div className={styles.emptyState}>
                    <span style={{ fontSize: '2rem' }}>⚠️</span>
                    <h3 className={styles.emptyTitle}>Ошибка загрузки реестра</h3>
                    <p className={styles.emptySubtitle}>{error}</p>
                    <button type="button" onClick={loadContracts} className={styles.secondaryBtn}>
                        Повторить попытку
                    </button>
                </div>
            ) : filteredContracts.length === 0 ? (
                <div className={styles.emptyState}>
                    <span style={{ fontSize: '2.5rem' }}>📄</span>
                    <h3 className={styles.emptyTitle}>
                        {searchQuery ? 'Ничего не найдено' : 'Договоры найма не найдены'}
                    </h3>
                    <p className={styles.emptySubtitle}>
                        {searchQuery
                            ? 'Попробуйте изменить поисковый запрос или выбрать другую вкладку фильтра.'
                            : 'Договоры аренды формируются автоматически при отправке приглашений жильцам.'}
                    </p>
                    <Link href="/host/invitations" className={styles.primaryLinkBtn}>
                        Перейти к приглашениям жильцов
                    </Link>
                </div>
            ) : (
                <div className={styles.cardsList}>
                    {filteredContracts.map((contract) => {
                        const isPendingHostSign =
                            (contract.status === 'pending_signatures' ||
                                contract.status === 'signed_by_tenant' ||
                                contract.status === 'generated') &&
                            !contract.hostSignature;

                        const datesText = contract.startDate && contract.endDate
                            ? `${new Date(contract.startDate).toLocaleDateString('ru-RU')} — ${new Date(contract.endDate).toLocaleDateString('ru-RU')}`
                            : 'Сроки не указаны';

                        const formattedPrice = contract.price > 0
                            ? `${contract.price.toLocaleString('ru-RU')} ₽ / мес.`
                            : '0 ₽';

                        return (
                            <div key={contract.id} className={styles.contractCard}>
                                <div className={styles.cardHeader}>
                                    <div className={styles.cardTitleBlock}>
                                        <h3 className={styles.contractNum}>
                                            {contract.contractNumber ? `Договор ${contract.contractNumber}` : 'Договор найма'}
                                        </h3>
                                        <span className={`${styles.statusBadge} ${getToneClass(contract.status)}`}>
                                            {CONTRACT_STATUS_LABELS[contract.status] || contract.status}
                                        </span>
                                    </div>
                                    <span className={styles.createdDate}>
                                        Создан {new Date(contract.createdAt).toLocaleDateString('ru-RU')}
                                    </span>
                                </div>

                                <div className={styles.cardGrid}>
                                    <div className={styles.gridItem}>
                                        <span className={styles.itemLabel}>Жилое помещение</span>
                                        <span className={styles.itemValue}>{contract.propertyData?.title || 'Объект аренды'}</span>
                                        <span className={styles.itemSub}>
                                            {contract.propertyData?.city ? `${contract.propertyData.city}, ` : ''}
                                            {contract.propertyData?.address}
                                        </span>
                                    </div>

                                    <div className={styles.gridItem}>
                                        <span className={styles.itemLabel}>Наниматель</span>
                                        <span className={styles.itemValue}>
                                            {contract.tenantData?.fullName || contract.tenantEmail}
                                        </span>
                                        <span className={styles.itemSub}>
                                            {contract.tenantData?.phone || contract.tenantEmail}
                                        </span>
                                    </div>

                                    <div className={styles.gridItem}>
                                        <span className={styles.itemLabel}>Сроки найма</span>
                                        <span className={styles.itemValue}>{datesText}</span>
                                        <span className={styles.itemSub}>
                                            Заезд с {contract.checkInTime || '14:00'}, выезд до {contract.checkOutTime || '12:00'}
                                        </span>
                                    </div>

                                    <div className={styles.gridItem}>
                                        <span className={styles.itemLabel}>Оплата и залог</span>
                                        <span className={styles.itemValue}>{formattedPrice}</span>
                                        <span className={styles.itemSub}>
                                            {contract.deposit > 0 ? `Залог: ${contract.deposit.toLocaleString('ru-RU')} ₽` : 'Без залога'}
                                        </span>
                                    </div>
                                </div>

                                <div className={styles.signaturesRow}>
                                    <span className={`${styles.sigPill} ${contract.hostSignature ? styles.signed : styles.waiting}`}>
                                        {contract.hostSignature ? '✓ Наймодатель подписал (ПЭП)' : '⏳ Ожидает подписи Наймодателя'}
                                    </span>
                                    <span className={`${styles.sigPill} ${contract.tenantSignature ? styles.signed : styles.waiting}`}>
                                        {contract.tenantSignature ? '✓ Наниматель подписал (ПЭП)' : '⏳ Ожидает подписи Нанимателя'}
                                    </span>
                                </div>

                                <div className={styles.cardFooter}>
                                    {contract.status === 'draft' && contract.invitationId && (
                                        <Link
                                            href={`/host/contracts/new?invitationId=${contract.invitationId}`}
                                            className={styles.secondaryBtn}
                                        >
                                            Редактировать параметры
                                        </Link>
                                    )}

                                    {isPendingHostSign && (
                                        <Link
                                            href={`/host/contracts/${contract.id}`}
                                            className={styles.viewBtn}
                                            style={{ background: '#047857' }}
                                        >
                                            Подписать (ПЭП) →
                                        </Link>
                                    )}

                                    <Link
                                        href={`/host/contracts/${contract.id}`}
                                        className={styles.viewBtn}
                                    >
                                        Открыть договор →
                                    </Link>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
