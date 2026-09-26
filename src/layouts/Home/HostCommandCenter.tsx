"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { HostListingsService } from '@/shared/lib/hostListingsService';
import { InvitationsService } from '@/shared/lib/invitationsService';
import { HostBookingsService } from '@/shared/lib/hostBookingsService';
import type { IListing } from '@/shared/types/listing';
import type { IInvitation } from '@/shared/types/invitation';
import type { IBookingWithListing } from '@/shared/types/booking';
import { dealLabel, formatPrice } from '@/shared/lib/formatListing';
import styles from './home.module.scss';

interface Props {
    userName?: string | null;
}

export const HostCommandCenter: React.FC<Props> = ({ userName }) => {
    const [listings, setListings] = useState<IListing[]>([]);
    const [invitations, setInvitations] = useState<IInvitation[]>([]);
    const [bookings, setBookings] = useState<IBookingWithListing[]>([]);
    const [loading, setLoading] = useState<boolean>(true);

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            HostListingsService.list(),
            InvitationsService.listHost(),
            HostBookingsService.list(),
        ])
            .then(([l, inv, b]) => {
                if (cancelled) return;
                setListings(l);
                setInvitations(inv);
                setBookings(b);
            })
            .catch((err) => {
                console.error('[HOST_DASHBOARD_ERROR]', err);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    // Вычисление метрик
    const activeListings = listings.filter((l) => (l.status || 'active') === 'active').length;
    const occupiedListings = listings.filter((l) => l.status === 'occupied').length;
    const pendingInvitations = invitations.filter((i) => i.status === 'pending').length;
    const pendingBookings = bookings.filter((b) => b.status === 'pending').length;
    const activeStays = bookings.filter((b) => b.status === 'confirmed');

    // Предстоящие заезды и выезды (ближайшие даты)
    const todayStr = new Date().toISOString().split('T')[0];
    const upcomingCheckins = bookings
        .filter((b) => b.status === 'confirmed' && b.startDate >= todayStr)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .slice(0, 4);

    const upcomingCheckouts = bookings
        .filter((b) => b.status === 'confirmed' && b.endDate >= todayStr)
        .sort((a, b) => a.endDate.localeCompare(b.endDate))
        .slice(0, 4);

    const getContractStatusLabel = (processStatus?: string) => {
        switch (processStatus) {
            case 'contract_ready': return 'Договор готов к подписанию';
            case 'access_granted': return 'Доступ выдан (IoT)';
            case 'active': return 'Договор подписан · Проживание активно';
            case 'payment_pending': return 'Ожидает оплаты';
            case 'ownership_pending': return 'Проверка права собственности';
            default: return 'Договор оформляется';
        }
    };

    return (
        <div className={styles.container}>
            {/* Верхняя панель в стиле кабинета */}
            <header className={styles.header}>
                <h1 className={styles.title}>Центр управления</h1>
            </header>

            {/* Панель быстрых действий */}
            <div className={styles.quickActionsBar}>
                <Link href="/host/listings/new" className={`${styles.quickActionBtn} ${styles.quickActionBtnPrimary}`}>
                    Добавить помещение
                </Link>
                <Link href="/host/stays" className={styles.quickActionBtn}>
                    <span>Мониторинг проживаний</span>
                    <span className={styles.actionBadge}>{activeStays.length}</span>
                </Link>
                <Link href="/host/invitations" className={styles.quickActionBtn}>
                    <span>Пригласить жильца</span>
                    {pendingInvitations > 0 && <span className={styles.actionBadge}>{pendingInvitations}</span>}
                </Link>
                <Link href="/host/bookings" className={styles.quickActionBtn}>
                    <span>Заявки</span>
                    <span className={styles.actionBadge}>{pendingBookings}</span>
                </Link>
                <Link href="/host/listings" className={styles.quickActionBtn}>
                    <span>Мои помещения</span>
                    <span className={styles.actionBadge}>{listings.length}</span>
                </Link>
            </div>

            {/* Сводка KPI карточек */}
            <div className={styles.kpiGrid}>
                <div className={styles.kpiCard}>
                    <span className={styles.kpiLabel}>Всего объектов</span>
                    <span className={styles.kpiValue}>{listings.length}</span>
                    <span className={styles.kpiSub}>{activeListings} свободно · {occupiedListings} занято</span>
                </div>

                <Link href="/host/stays" className={styles.kpiCard} style={{ textDecoration: 'none' }}>
                    <span className={styles.kpiLabel}>Активные проживания</span>
                    <span className={styles.kpiValue} style={{ color: '#16a34a' }}>
                        {activeStays.length}
                    </span>
                    <span className={styles.kpiSub}>Мониторинг заездов и ключей →</span>
                </Link>

                <div className={styles.kpiCard}>
                    <span className={styles.kpiLabel}>Приглашения жильцов</span>
                    <span className={styles.kpiValue} style={{ color: '#2563eb' }}>
                        {pendingInvitations}
                    </span>
                    <span className={styles.kpiSub}>Ожидают ответа жильца</span>
                </div>

                <div className={styles.kpiCard}>
                    <span className={styles.kpiLabel}>Входящие заявки</span>
                    <span className={styles.kpiValue} style={{ color: pendingBookings > 0 ? '#ea580c' : '#0f172a' }}>
                        {pendingBookings}
                    </span>
                    <span className={styles.kpiSub}>Требуют подтверждения</span>
                </div>
            </div>

            {/* Блок 1: Предстоящие заселения и выселения */}
            <section className={styles.section}>
                <div className={styles.sectionHeader}>
                    <h2>Ближайшие заселения и выселения</h2>
                    <Link href="/host/bookings" className={styles.viewAllLink}>Все заявки</Link>
                </div>

                {upcomingCheckins.length === 0 && upcomingCheckouts.length === 0 ? (
                    <div className={styles.scheduleCard} style={{ textAlign: 'center', color: '#64748b', padding: '2rem' }}>
                        В ближайшие 14 дней запланированных заездов и выездов нет.
                    </div>
                ) : (
                    <div className={styles.scheduleGrid}>
                        {upcomingCheckins.map((b) => (
                            <div key={`in-${b.id}`} className={styles.scheduleCard}>
                                <div className={styles.scheduleBadgeCheckin}>
                                    Заезд с 14:00 · {new Date(b.startDate).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}
                                </div>
                                <Link href={`/listings/${b.listingId}`} className={styles.scheduleTitle}>
                                    {b.listing?.title || 'Помещение'}
                                </Link>
                                <div className={styles.scheduleDetails}>
                                    <span>📍 {b.listing?.address}</span>
                                    <span>Сумма: {formatPrice(b.totalPrice, null)}</span>
                                </div>
                            </div>
                        ))}

                        {upcomingCheckouts.map((b) => (
                            <div key={`out-${b.id}`} className={styles.scheduleCard}>
                                <div className={styles.scheduleBadgeCheckout}>
                                    Выезд до 12:00 · {new Date(b.endDate).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}
                                </div>
                                <Link href={`/listings/${b.listingId}`} className={styles.scheduleTitle}>
                                    {b.listing?.title || 'Помещение'}
                                </Link>
                                <div className={styles.scheduleDetails}>
                                    <span>📍 {b.listing?.address}</span>
                                    <span>Подготовка помещения и проверка ключей</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* Блок 2: Активные заселения и договоры */}
            <section className={styles.section}>
                <div className={styles.sectionHeader}>
                    <h2>Активные заселения и договоры</h2>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                        <Link href="/host/stays" className={styles.viewAllLink} style={{ fontWeight: 600 }}>
                            🏠 Мониторинг проживаний →
                        </Link>
                        <Link href="/host/bookings" className={styles.viewAllLink}>
                            Журнал бронирований
                        </Link>
                    </div>
                </div>

                {activeStays.length === 0 ? (
                    <div className={styles.emptyCard}>
                        <h3>Нет активных заселений прямо сейчас</h3>
                        <p>
                            Когда гость подтвердит бронирование или примет приглашение, здесь появится карточка текущего договора и доступ к IoT-ключам.
                        </p>
                        <Link href="/host/invitations" className={`${styles.quickActionBtn} ${styles.quickActionBtnPrimary}`}>
                            Отправить приглашение жильцу
                        </Link>
                    </div>
                ) : (
                    <div className={styles.staysList}>
                        {activeStays.map((s) => {
                            const cover = s.listing?.images?.[0] || '/rooms/room.png';
                            return (
                                <article key={s.id} className={styles.stayCard}>
                                    <div className={styles.stayInfo}>
                                        <div className={styles.stayThumb}>
                                            <Image
                                                src={cover}
                                                alt={s.listing?.title || 'Помещение'}
                                                fill
                                                style={{ objectFit: 'cover' }}
                                                sizes="4.5rem"
                                            />
                                        </div>
                                        <div className={styles.stayMeta}>
                                            <Link href={`/listings/${s.listingId}`} className={styles.scheduleTitle}>
                                                {s.listing?.title || 'Помещение'}
                                            </Link>
                                            <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                                                📍 {s.listing?.address}
                                            </div>
                                            <div style={{ fontSize: '0.85rem', color: '#334155' }}>
                                                🗓 Срок: {new Date(s.startDate).toLocaleDateString('ru-RU')} — {new Date(s.endDate).toLocaleDateString('ru-RU')}
                                            </div>
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'flex-end' }}>
                                        <div className={styles.contractBadge}>
                                            📄 {getContractStatusLabel((s as any).process_status)}
                                        </div>
                                        <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                                            Аренда: <strong>{formatPrice(s.totalPrice, null)}</strong>
                                        </div>
                                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                            <Link href="/host/stays" className={styles.quickActionBtn} style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem', background: '#eff6ff', color: '#2563eb' }}>
                                                🏠 Мониторинг
                                            </Link>
                                            <Link href="/messages" className={styles.quickActionBtn} style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem' }}>
                                                💬 Написать
                                            </Link>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* Блок 3: Объекты недвижимости */}
            <section className={styles.section}>
                <div className={styles.sectionHeader}>
                    <h2>Помещения владельца</h2>
                    <Link href="/host/listings" className={styles.viewAllLink}>Все помещения ({listings.length})</Link>
                </div>

                {listings.length === 0 ? (
                    <div className={styles.emptyCard}>
                        <h3>Разместите ваш первый объект недвижимости</h3>
                        <p>Создайте карточку помещения, чтобы сдавать его в аренду и управлять заездами.</p>
                        <Link href="/host/listings/new" className={`${styles.quickActionBtn} ${styles.quickActionBtnPrimary}`}>
                            + Добавить помещение
                        </Link>
                    </div>
                ) : (
                    <div className={styles.scheduleGrid}>
                        {listings.slice(0, 4).map((l) => {
                            const cover = l.images?.[0] || '/rooms/room.png';
                            return (
                                <div key={l.id} className={styles.scheduleCard}>
                                    <div style={{ position: 'relative', width: '100%', height: '8rem', borderRadius: '0.5rem', overflow: 'hidden', background: '#f1f5f9' }}>
                                        <Image
                                            src={cover}
                                            alt={l.title}
                                            fill
                                            style={{ objectFit: 'cover' }}
                                            sizes="20rem"
                                        />
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <Link href={`/listings/${l.id}`} className={styles.scheduleTitle}>
                                            {l.title}
                                        </Link>
                                        <span style={{ fontSize: '0.75rem', fontWeight: 600, padding: '0.2rem 0.5rem', borderRadius: '0.35rem', background: '#f1f5f9' }}>
                                            {l.status === 'occupied' ? 'Занято' : l.status === 'maintenance' ? 'Ремонт' : l.status === 'archived' ? 'В архиве' : 'Активно'}
                                        </span>
                                    </div>
                                    <div className={styles.scheduleDetails}>
                                        <span>📍 {l.city}, {l.address}</span>
                                        <span>{formatPrice(l.price, l.pricePeriod ?? null)} · {dealLabel[l.dealType]}</span>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
                                        <Link href={`/host/listings/${l.id}/edit`} className={styles.quickActionBtn} style={{ flex: 1, justifyContent: 'center' }}>
                                            Редактировать
                                        </Link>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>
        </div>
    );
};
