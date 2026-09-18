"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import BookingsService from '@/shared/lib/bookingsService';
import { InvitationsService } from '@/shared/lib/invitationsService';
import type { IBookingWithListing } from '@/shared/types/booking';
import type { IInvitation } from '@/shared/types/invitation';
import { formatPrice } from '@/shared/lib/formatListing';
import { NavBookingsIcon } from '@/shared/icons';
import styles from './home.module.scss';

interface Props {
    userName?: string | null;
    userEmail?: string | null;
}

export const GuestCommandCenter: React.FC<Props> = ({ userName, userEmail }) => {
    const [bookings, setBookings] = useState<IBookingWithListing[]>([]);
    const [invitations, setInvitations] = useState<IInvitation[]>([]);
    const [loading, setLoading] = useState<boolean>(true);

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            BookingsService.listMyBookings(),
            InvitationsService.getMyInvitations(),
        ])
            .then(([b, inv]) => {
                if (cancelled) return;
                setBookings(b);
                setInvitations(inv);
            })
            .catch((err) => {
                console.error('[GUEST_DASHBOARD_ERROR]', err);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    // Поиск активного входящего приглашения
    const pendingInvitation = invitations.find((i) => i.status === 'pending');

    // Поиск текущего или ближайшего бронирования
    const todayStr = new Date().toISOString().split('T')[0];
    const activeOrUpcomingStay = bookings
        .filter((b) => b.status === 'confirmed' || b.status === 'pending')
        .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];

    // Определение текущего шага оформления
    const getStepIndex = (processStatus?: string, bookingStatus?: string) => {
        if (bookingStatus === 'pending') return 0;
        if (processStatus === 'ownership_pending' || processStatus === 'ownership_verified') return 1;
        if (processStatus === 'contract_ready') return 2;
        if (processStatus === 'payment_pending') return 3;
        if (processStatus === 'access_granted') return 4;
        if (processStatus === 'active') return 5;
        return 4; // по умолчанию при подтверждённом бронировании
    };

    const currentStep = activeOrUpcomingStay
        ? getStepIndex((activeOrUpcomingStay as any).process_status, activeOrUpcomingStay.status)
        : 0;

    const isCheckinToday = activeOrUpcomingStay?.startDate === todayStr;
    const isCurrentlyLiving = activeOrUpcomingStay && activeOrUpcomingStay.startDate <= todayStr && activeOrUpcomingStay.endDate >= todayStr;

    return (
        <div className={styles.container}>
            {/* Верхняя панель в стиле кабинета */}
            <header className={styles.header}>
                <h1 className={styles.title}>Центр управления</h1>
                <div className={styles.headerActions}>
                    <Link href="/bookings" className={styles.headerBtn}>
                        <NavBookingsIcon width={18} height={18} color="#1a1a1a" />
                        <span>Все бронирования</span>
                    </Link>
                </div>
            </header>

            {/* Блок: Активное входящее приглашение */}
            {pendingInvitation && (
                <div className={styles.invitationBanner}>
                    <div className={styles.invitationText}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontSize: '1.25rem' }}>✉️</span>
                            <span style={{ fontSize: '0.85rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#93c5fd' }}>
                                Новое приглашение на проживание
                            </span>
                        </div>
                        <h3>{pendingInvitation.listing?.title || 'Объект недвижимости'}</h3>
                        <p>
                            Владелец <strong>{pendingInvitation.host?.name || 'Хозяин'}</strong> приглашает вас заселиться в помещение по адресу: {pendingInvitation.listing?.city ? `${pendingInvitation.listing.city}, ` : ''}{pendingInvitation.listing?.address}.
                            {pendingInvitation.startDate && ` Даты: с ${pendingInvitation.startDate}`}
                        </p>
                    </div>
                    <Link
                        href={`/invitations/${pendingInvitation.token}`}
                        className={styles.invitationActionBtn}
                    >
                        Посмотреть и принять приглашение
                    </Link>
                </div>
            )}

            {/* Блок: Текущее проживание / Заселение */}
            <section className={styles.section}>
                <div className={styles.sectionHeader}>
                    <h2>Текущее проживание и статус заселения</h2>
                </div>

                {!activeOrUpcomingStay ? (
                    <div className={styles.emptyCard}>
                        <h3>У вас пока нет активных бронирований</h3>
                        <p>
                            Найдите идеальное жилье в каталоге или примите приглашение от владельца.
                        </p>
                        <Link href="/listings" className={`${styles.quickActionBtn} ${styles.quickActionBtnPrimary}`}>
                            Перейти в каталог объектов
                        </Link>
                    </div>
                ) : (
                    <div className={styles.activeStayHero}>
                        <div className={styles.heroMedia}>
                            <Image
                                src={activeOrUpcomingStay.listing?.images?.[0] || '/rooms/room.png'}
                                alt={activeOrUpcomingStay.listing?.title || 'Помещение'}
                                fill
                                style={{ objectFit: 'cover' }}
                                priority
                            />
                        </div>

                        <div className={styles.heroContent}>
                            <div className={styles.heroHeader}>
                                <div className={styles.heroStatusRow}>
                                    <span className={styles.stayStatusBadge}>
                                        {isCurrentlyLiving
                                            ? '✓ Вы проживаете здесь'
                                            : isCheckinToday
                                            ? 'Заезд сегодня (с 14:00)'
                                            : `Заезд: ${new Date(activeOrUpcomingStay.startDate).toLocaleDateString('ru-RU')} (с 14:00)`}
                                    </span>
                                    <span style={{ fontSize: '0.85rem', color: '#64748b' }}>
                                        Выезд: до 12:00 · {new Date(activeOrUpcomingStay.endDate).toLocaleDateString('ru-RU')}
                                    </span>
                                </div>
                                <h3 className={styles.heroTitle}>{activeOrUpcomingStay.listing?.title || 'Объект недвижимости'}</h3>
                                <p className={styles.heroAddress}>📍 {activeOrUpcomingStay.listing?.address}</p>
                            </div>

                            {/* Интерактивный степпер этапов оформления */}
                            <div className={styles.stepperWrapper}>
                                <div className={styles.stepperTitle}>Текущий этап оформления и статус договора</div>
                                <div className={styles.stepperSteps}>
                                    <div className={styles.stepperStep}>
                                        <div className={`${styles.stepperDot} ${currentStep >= 1 ? styles.stepperDotDone : styles.stepperDotActive}`}>
                                            {currentStep >= 1 ? '✓' : '1'}
                                        </div>
                                        <span className={styles.stepperLabel}>Заявка</span>
                                    </div>

                                    <div className={styles.stepperStep}>
                                        <div className={`${styles.stepperDot} ${currentStep >= 2 ? styles.stepperDotDone : currentStep === 1 ? styles.stepperDotActive : ''}`}>
                                            {currentStep >= 2 ? '✓' : '2'}
                                        </div>
                                        <span className={styles.stepperLabel}>Проверка</span>
                                    </div>

                                    <div className={styles.stepperStep}>
                                        <div className={`${styles.stepperDot} ${currentStep >= 3 ? styles.stepperDotDone : currentStep === 2 ? styles.stepperDotActive : ''}`}>
                                            {currentStep >= 3 ? '✓' : '3'}
                                        </div>
                                        <span className={styles.stepperLabel}>Договор</span>
                                    </div>

                                    <div className={styles.stepperStep}>
                                        <div className={`${styles.stepperDot} ${currentStep >= 4 ? styles.stepperDotDone : currentStep === 3 ? styles.stepperDotActive : ''}`}>
                                            {currentStep >= 4 ? '✓' : '4'}
                                        </div>
                                        <span className={styles.stepperLabel}>Оплата</span>
                                    </div>

                                    <div className={styles.stepperStep}>
                                        <div className={`${styles.stepperDot} ${currentStep >= 5 ? styles.stepperDotDone : currentStep >= 4 ? styles.stepperDotActive : ''}`}>
                                            {currentStep >= 5 ? '✓' : '5'}
                                        </div>
                                        <span className={styles.stepperLabel}>Доступ / Заселение</span>
                                    </div>
                                </div>
                            </div>

                            {/* Информация о проживании и детали */}
                            <div className={styles.livingGrid}>
                                <div className={styles.livingItem}>
                                    <span>Статус договора:</span>
                                    <strong>
                                        {currentStep >= 4
                                            ? 'Договор подписан · Действует'
                                            : currentStep >= 2
                                            ? 'Договор сформирован'
                                            : 'Оформление условий'}
                                    </strong>
                                </div>
                                <div className={styles.livingItem}>
                                    <span>Стоимость проживания:</span>
                                    <strong>{formatPrice(activeOrUpcomingStay.totalPrice, null)}</strong>
                                </div>
                                <div className={styles.livingItem}>
                                    <span>Время заезда и выезда:</span>
                                    <strong>Заезд: 14:00 · Выезд: 12:00</strong>
                                </div>
                            </div>

                            {/* Кнопки действий: Цифровой ключ IoT, памятка и связь */}
                            <div className={styles.heroActions}>
                                <Link
                                    href={`/stays/${activeOrUpcomingStay.id}`}
                                    className={styles.digitalKeyBtn}
                                    style={{ background: '#1e3a8a' }}
                                >
                                    🏠 Памятка и быт жильца (Wi-Fi, техника)
                                </Link>
                                <Link
                                    href={`/checkin/${activeOrUpcomingStay.id}`}
                                    className={styles.digitalKeyBtn}
                                    style={{ background: '#2563eb' }}
                                >
                                    📦 Онлайн-заселение и инструкции
                                </Link>
                                {isCurrentlyLiving && (
                                    <Link
                                        href={`/checkout/${activeOrUpcomingStay.id}`}
                                        className={styles.digitalKeyBtn}
                                        style={{ background: '#0284c7' }}
                                    >
                                        🚪 Онлайн-выселение
                                    </Link>
                                )}
                                <Link
                                    href={`/bookings/${activeOrUpcomingStay.id}/access`}
                                    className={styles.digitalKeyBtn}
                                >
                                    🔑 Открыть цифровой ключ (QR-код и PIN)
                                </Link>
                                <Link
                                    href="/messages"
                                    className={styles.quickActionBtn}
                                >
                                    💬 Чат с владельцем
                                </Link>
                            </div>
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
};
