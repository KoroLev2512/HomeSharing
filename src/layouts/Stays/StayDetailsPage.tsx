'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import type { IStayDetails } from '@/shared/types/stay';
import { STAY_STAGE_LABELS } from '@/shared/types/stay';
import styles from './stayDetails.module.scss';

interface Props {
    stayId: string;
}

function formatDate(iso?: string | null): string {
    if (!iso) return '—';
    try {
        return new Date(iso).toLocaleDateString('ru-RU', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
    } catch {
        return iso;
    }
}

export function StayDetailsPage({ stayId }: Props) {
    const searchParams = useSearchParams();
    const token = searchParams.get('token') || undefined;

    const [stay, setStay] = useState<IStayDetails | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [copiedField, setCopiedField] = useState<string | null>(null);

    const loadStayDetails = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const url = token
                ? `/api/stays/${encodeURIComponent(stayId)}?token=${encodeURIComponent(token)}`
                : `/api/stays/${encodeURIComponent(stayId)}`;
            const res = await fetch(url);
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || 'Не удалось загрузить памятку проживания');
            }
            const data = await res.json();
            setStay(data.stay);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка при загрузке информации о проживании');
        } finally {
            setLoading(false);
        }
    }, [stayId, token]);

    useEffect(() => {
        void loadStayDetails();
    }, [loadStayDetails]);

    const handleCopy = (text: string, fieldName: string) => {
        if (!navigator?.clipboard) return;
        navigator.clipboard.writeText(text).then(() => {
            setCopiedField(fieldName);
            setTimeout(() => setCopiedField(null), 2500);
        }).catch(() => {});
    };

    if (loading) {
        return (
            <div className={styles.container}>
                <div className={styles.loadingBox}>
                    <div className={styles.spinner} />
                    <span>Загрузка памятки и информации о проживании...</span>
                </div>
            </div>
        );
    }

    if (error || !stay) {
        return (
            <div className={styles.container}>
                <div className={styles.errorState}>
                    <span style={{ fontSize: '2.5rem' }}>⚠️</span>
                    <h2 style={{ margin: 0, fontSize: '1.25rem', color: '#1e293b' }}>
                        Не удалось открыть информацию о проживании
                    </h2>
                    <p style={{ margin: 0, color: '#64748b', maxWidth: '460px' }}>
                        {error || 'Договор или объект проживания не найден или у вас нет прав доступа к этой информации.'}
                    </p>
                    <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                        <button type="button" onClick={loadStayDetails} className={styles.refreshBtn}>
                            Повторить попытку
                        </button>
                        <Link href="/bookings" className={styles.backLink}>
                            ← К списку бронирований
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const coverImage = stay.property.images?.[0] || '/rooms/room.png';
    const stageLabel = STAY_STAGE_LABELS[stay.progress.currentStage] || stay.progress.stageLabel;
    const isLiving = stay.progress.currentStage === 'living';
    const isCheckoutDue = stay.progress.currentStage === 'checkout_due' || stay.progress.isCheckoutDay;

    return (
        <div className={styles.container}>
            {/* Навигационная панель */}
            <div className={styles.navBar}>
                <Link href="/" className={styles.backLink}>
                    ← Центр управления
                </Link>
                <div className={styles.navActions}>
                    <button type="button" onClick={loadStayDetails} className={styles.refreshBtn}>
                        🔄 Обновить
                    </button>
                    <Link href={`/contracts/${stay.contractId}${token ? `?token=${encodeURIComponent(token)}` : ''}`} className={styles.backLink}>
                        📄 Договор №{stay.contractNumber}
                    </Link>
                </div>
            </div>

            {/* Hero карточка проживания */}
            <div className={styles.heroCard}>
                <div className={styles.heroMediaBanner}>
                    <Image
                        src={coverImage}
                        alt={stay.property.title || 'Объект проживания'}
                        fill
                        style={{ objectFit: 'cover' }}
                        priority
                    />
                    <div className={styles.heroOverlay}>
                        <div className={styles.heroBadgesRow}>
                            <span className={styles.stageBadge}>
                                ● {stageLabel}
                            </span>
                            <span className={styles.contractPill}>
                                Договор №{stay.contractNumber}
                            </span>
                        </div>
                        <h1 className={styles.heroTitle}>{stay.property.title || 'Помещение в найме'}</h1>
                        <p className={styles.heroAddress}>
                            📍 {stay.property.city ? `${stay.property.city}, ` : ''}{stay.property.address}
                        </p>
                    </div>
                </div>

                {/* Прогресс найма */}
                <div className={styles.progressBody}>
                    <div className={styles.progressInfoRow}>
                        <span className={styles.progressMainText}>
                            {stay.progress.currentStage === 'upcoming'
                                ? `Заезд запланирован на ${formatDate(stay.startDate)}`
                                : stay.progress.currentStage === 'completed'
                                ? 'Проживание успешно завершено'
                                : `День ${stay.progress.daysElapsed} из ${stay.progress.totalDays}`}
                        </span>
                        <span className={styles.progressDaysSub}>
                            {stay.progress.isCheckinDay
                                ? '🎉 Сегодня день заселения!'
                                : stay.progress.isCheckoutDay
                                ? '⏰ Сегодня день расчетного выезда'
                                : `Осталось дней: ${stay.progress.daysRemaining} (${stay.progress.percentComplete}%)`}
                        </span>
                    </div>

                    <div className={styles.progressBarTrack}>
                        <div
                            className={styles.progressBarFill}
                            style={{ width: `${Math.min(100, Math.max(0, stay.progress.percentComplete))}%` }}
                        />
                    </div>

                    <div className={styles.datesRow}>
                        <div className={styles.dateBlock}>
                            <span className={styles.dateLabel}>Заезд</span>
                            <span className={styles.dateValue}>{formatDate(stay.startDate)}</span>
                            <span className={styles.dateTime}>с {stay.checkInTime || '14:00'}</span>
                        </div>

                        <div className={styles.dateBlock}>
                            <span className={styles.dateLabel}>Выезд</span>
                            <span className={styles.dateValue}>{formatDate(stay.endDate)}</span>
                            <span className={styles.dateTime}>до {stay.checkOutTime || '12:00'}</span>
                        </div>

                        <div className={styles.dateBlock}>
                            <span className={styles.dateLabel}>Срок аренды</span>
                            <span className={styles.dateValue}>{stay.progress.totalDays} суток</span>
                            <span className={styles.dateTime}>
                                {stay.price > 0 ? `${stay.price.toLocaleString('ru-RU')} ₽` : 'Оплачено'}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Панель быстрых действий гостя */}
                <div className={styles.quickActionsRow}>
                    <Link
                        href={`/bookings/${stay.contractId}/access${token ? `?token=${encodeURIComponent(token)}` : ''}`}
                        className={styles.actionBtnAccess}
                    >
                        🔑 Цифровые ключи и PIN (IoT)
                    </Link>

                    {!stay.checkinStatus.inspected && (
                        <Link
                            href={`/checkin/${stay.contractId}${token ? `?token=${encodeURIComponent(token)}` : ''}`}
                            className={styles.actionBtnCheckin}
                        >
                            📦 Завершить онлайн-заселение
                        </Link>
                    )}

                    {(isLiving || isCheckoutDue || stay.checkoutStatus.submitted) && (
                        <Link
                            href={`/checkout/${stay.contractId}${token ? `?token=${encodeURIComponent(token)}` : ''}`}
                            className={styles.actionBtnCheckout}
                        >
                            🚪 {stay.checkoutStatus.submitted ? 'Статус выселения и залог' : 'Онлайн-выселение'}
                        </Link>
                    )}

                    <Link
                        href="/messages"
                        className={styles.actionBtnGhost}
                    >
                        💬 Чат с владельцем
                    </Link>
                </div>
            </div>

            {/* Основная сетка контента */}
            <div className={styles.contentGrid}>
                {/* Левая колонка: Памятка по быту, Wi-Fi и доступу */}
                <div className={styles.mainCol}>
                    {/* Карточка Wi-Fi */}
                    <div className={styles.wifiCard}>
                        <div className={styles.wifiHeader}>
                            <div className={styles.wifiHeaderLeft}>
                                <span style={{ fontSize: '1.4rem' }}>📶</span>
                                <h2 className={styles.wifiTitle}>Беспроводной интернет (Wi-Fi)</h2>
                            </div>
                            <span className={styles.wifiBadge}>5 GHz / High-Speed</span>
                        </div>

                        {stay.guide?.wifiSsid ? (
                            <>
                                <div className={styles.wifiCredentials}>
                                    <div className={styles.wifiField}>
                                        <span className={styles.wifiFieldLabel}>Имя сети (SSID)</span>
                                        <span className={styles.wifiFieldValue}>{stay.guide.wifiSsid}</span>
                                    </div>

                                    <div className={styles.wifiField}>
                                        <span className={styles.wifiFieldLabel}>Пароль от сети</span>
                                        <span className={styles.wifiFieldValue}>{stay.guide.wifiPassword || '—'}</span>
                                    </div>
                                </div>

                                {stay.guide.wifiPassword && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                        <button
                                            type="button"
                                            onClick={() => handleCopy(stay.guide?.wifiPassword || '', 'wifi')}
                                            className={styles.copyBtn}
                                        >
                                            {copiedField === 'wifi' ? '✓ Пароль скопирован!' : '📋 Скопировать пароль'}
                                        </button>
                                        {copiedField === 'wifi' && (
                                            <span className={styles.copiedToast}>Готово к подключению</span>
                                        )}
                                    </div>
                                )}
                            </>
                        ) : (
                            <p style={{ margin: 0, fontSize: '0.9rem', color: '#e2e8f0' }}>
                                Данные Wi-Fi не указаны владельцем в памятке. Уточните параметры сети в чате.
                            </p>
                        )}
                    </div>

                    {/* Snapshot цифрового доступа */}
                    <div className={styles.accessSnapshotCard}>
                        <div className={styles.accessHeader}>
                            <h2 className={styles.accessTitle}>🔑 Цифровой доступ в помещение</h2>
                            <Link href={`/bookings/${stay.contractId}/access`} style={{ fontSize: '0.85rem', color: '#2563eb', textDecoration: 'none', fontWeight: 600 }}>
                                Подробнее →
                            </Link>
                        </div>

                        {stay.access.isAccessGranted ? (
                            <div className={styles.accessCodesGrid}>
                                {stay.access.pinCode && (
                                    <div className={styles.accessCodeBox}>
                                        <span className={styles.codeBoxLabel}>PIN-код замка</span>
                                        <span className={styles.codeBoxVal}>{stay.access.pinCode}</span>
                                        <button
                                            type="button"
                                            onClick={() => handleCopy(stay.access.pinCode || '', 'pin')}
                                            style={{ background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', fontSize: '0.75rem', padding: 0, textAlign: 'left', fontWeight: 600 }}
                                        >
                                            {copiedField === 'pin' ? '✓ Скопировано' : 'Скопировать'}
                                        </button>
                                    </div>
                                )}

                                {stay.access.intercomCode && (
                                    <div className={styles.accessCodeBox}>
                                        <span className={styles.codeBoxLabel}>Домофон в подъезд</span>
                                        <span className={styles.codeBoxVal}>{stay.access.intercomCode}</span>
                                    </div>
                                )}

                                {stay.access.keyboxCode && (
                                    <div className={styles.accessCodeBox}>
                                        <span className={styles.codeBoxLabel}>Код кейбокса</span>
                                        <span className={styles.codeBoxVal}>{stay.access.keyboxCode}</span>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <p style={{ margin: 0, fontSize: '0.875rem', color: '#64748b' }}>
                                Доступ будет активирован в дату заезда ({formatDate(stay.startDate)} с {stay.checkInTime || '14:00'}) при подписанном договоре найма.
                            </p>
                        )}
                    </div>

                    {/* Памятка по быту и технике */}
                    <div className={styles.guideSection}>
                        <h2 className={styles.sectionHeading}>
                            <span>🏡</span> Памятка по быту и проживанию
                        </h2>

                        {stay.guide?.appliancesGuide && (
                            <div className={styles.guideItem}>
                                <div className={styles.guideItemTitle}>
                                    <span>🔌</span> Бытовая техника и управление
                                </div>
                                <div className={styles.guideItemContent}>
                                    {stay.guide.appliancesGuide}
                                </div>
                            </div>
                        )}

                        {stay.guide?.houseRules && (
                            <div className={styles.guideItem}>
                                <div className={styles.guideItemTitle}>
                                    <span>📋</span> Правила дома и тихие часы
                                </div>
                                <div className={styles.guideItemContent}>
                                    {stay.guide.houseRules}
                                </div>
                            </div>
                        )}

                        {stay.guide?.wasteDisposal && (
                            <div className={styles.guideItem}>
                                <div className={styles.guideItemTitle}>
                                    <span>🗑</span> Вынос мусора
                                </div>
                                <div className={styles.guideItemContent}>
                                    {stay.guide.wasteDisposal}
                                </div>
                            </div>
                        )}

                        {stay.guide?.parkingInfo && (
                            <div className={styles.guideItem}>
                                <div className={styles.guideItemTitle}>
                                    <span>🚗</span> Парковка и шлагбаум
                                </div>
                                <div className={styles.guideItemContent}>
                                    {stay.guide.parkingInfo}
                                </div>
                            </div>
                        )}

                        {stay.guide?.routeDescription && (
                            <div className={styles.guideItem}>
                                <div className={styles.guideItemTitle}>
                                    <span>🗺</span> Как добраться и ориентиры
                                </div>
                                <div className={styles.guideItemContent}>
                                    {stay.guide.routeDescription}
                                </div>
                            </div>
                        )}

                        {!stay.guide?.appliancesGuide && !stay.guide?.houseRules && !stay.guide?.wasteDisposal && (
                            <div className={styles.guideItem}>
                                <div className={styles.guideItemContent} style={{ color: '#64748b' }}>
                                    Владелец не оставил дополнительных текстовых инструкций. При возникновении бытовых вопросов вы можете связаться с ним через чат платформы.
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Правая колонка: Контакты хоста, экстренные службы и договор */}
                <div className={styles.sideCol}>
                    {/* Контакты владельца */}
                    <div className={styles.contactsCard}>
                        <h2 className={styles.sectionHeading}>
                            <span>👤</span> Наймодатель объекта
                        </h2>

                        <div className={styles.hostBox}>
                            <div className={styles.hostAvatar}>
                                {stay.host.name?.charAt(0)?.toUpperCase() || 'H'}
                            </div>
                            <div className={styles.hostInfo}>
                                <span className={styles.hostName}>{stay.host.name || 'Владелец'}</span>
                                <span className={styles.hostRole}>Арендодатель по договору</span>
                            </div>
                        </div>

                        <div className={styles.hostLinksRow}>
                            {stay.host.phone && (
                                <a href={`tel:${stay.host.phone}`} className={styles.contactLink}>
                                    📞 Позвонить
                                </a>
                            )}
                            {stay.host.email && (
                                <a href={`mailto:${stay.host.email}`} className={styles.contactLink}>
                                    ✉️ Написать на Email
                                </a>
                            )}
                            <Link href="/messages" className={styles.contactLink} style={{ background: '#eff6ff', color: '#2563eb', borderColor: '#bfdbfe' }}>
                                💬 Чат на сайте
                            </Link>
                        </div>
                    </div>

                    {/* Экстренные контакты */}
                    <div className={styles.contactsCard}>
                        <h2 className={styles.sectionHeading}>
                            <span>🚨</span> Экстренные и аварийные службы
                        </h2>

                        <div className={styles.emergencyList}>
                            <div className={styles.emergencyItem}>
                                <span className={styles.emergencyName}>Единая экстренная служба</span>
                                <a href="tel:112" className={styles.emergencyPhone}>112</a>
                            </div>

                            <div className={styles.emergencyItem}>
                                <span className={styles.emergencyName}>Полиция</span>
                                <a href="tel:102" className={styles.emergencyPhone}>102</a>
                            </div>

                            <div className={styles.emergencyItem}>
                                <span className={styles.emergencyName}>Скорая медицинская помощь</span>
                                <a href="tel:103" className={styles.emergencyPhone}>103</a>
                            </div>

                            {stay.guide?.emergencyContacts?.map((contact, idx) => (
                                <div key={idx} className={styles.emergencyItem} style={{ background: '#f8fafc', borderColor: '#e2e8f0' }}>
                                    <span className={styles.emergencyName} style={{ color: '#1e293b' }}>
                                        {contact.name || 'Диспетчер'}
                                    </span>
                                    <a href={`tel:${contact.phone}`} className={styles.emergencyPhone} style={{ color: '#2563eb' }}>
                                        {contact.phone}
                                    </a>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Сводка договора */}
                    <div className={styles.contractSummaryCard}>
                        <h3 style={{ fontSize: '0.95rem', fontWeight: 600, margin: 0, color: '#0f172a' }}>
                            Юридическая информация
                        </h3>
                        <div className={styles.summaryRow}>
                            <span>Номер договора:</span>
                            <span className={styles.summaryVal}>{stay.contractNumber}</span>
                        </div>
                        <div className={styles.summaryRow}>
                            <span>Статус:</span>
                            <span className={styles.summaryVal} style={{ color: '#059669' }}>Подписан (ПЭП)</span>
                        </div>
                        <div className={styles.summaryRow}>
                            <span>Залог:</span>
                            <span className={styles.summaryVal}>
                                {stay.deposit > 0 ? `${stay.deposit.toLocaleString('ru-RU')} ₽` : 'Без залога'}
                            </span>
                        </div>
                        <Link
                            href={`/contracts/${stay.contractId}`}
                            style={{ fontSize: '0.85rem', color: '#2563eb', textDecoration: 'none', fontWeight: 600, marginTop: '0.25rem' }}
                        >
                            Открыть текст договора найма →
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
