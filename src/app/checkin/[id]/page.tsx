"use client";

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckinGuestService } from '@/shared/lib/checkinGuestService';
import type { ICheckinHubData } from '@/shared/lib/checkinGuidesRepo';
import styles from './checkinHub.module.scss';

export default function GuestCheckinHubPage(props: {
    params: Promise<{ id: string }>;
}) {
    const params = use(props.params);
    const id = params.id;
    const searchParams = useSearchParams();
    const token = searchParams.get('token') || undefined;

    const [hubData, setHubData] = useState<ICheckinHubData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Accordions
    const [openAccordion, setOpenAccordion] = useState<string | null>('rules');

    // Copy states
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    // Countdown
    const [timeLeft, setTimeLeft] = useState<{
        hours: number;
        minutes: number;
        seconds: number;
        isExpired: boolean;
    }>({ hours: 0, minutes: 0, seconds: 0, isExpired: false });

    // Arrival confirmation states (Stage 3)
    const [arrivalSubmitting, setArrivalSubmitting] = useState(false);
    const [arrivalError, setArrivalError] = useState<string | null>(null);
    const [arrivalNote, setArrivalNote] = useState('');
    const [userCoordinates, setUserCoordinates] = useState<{
        latitude: number;
        longitude: number;
        accuracy?: number;
    } | null>(null);
    const [geoLoading, setGeoLoading] = useState(false);
    const [geoError, setGeoError] = useState<string | null>(null);

    const handleGetLocation = () => {
        if (!navigator.geolocation) {
            setGeoError('Геолокация не поддерживается вашим браузером');
            return;
        }
        setGeoLoading(true);
        setGeoError(null);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setUserCoordinates({
                    latitude: pos.coords.latitude,
                    longitude: pos.coords.longitude,
                    accuracy: pos.coords.accuracy,
                });
                setGeoLoading(false);
            },
            (err) => {
                console.warn('Geolocation warning:', err.message);
                setGeoError('Не удалось определить координаты. Вы можете подтвердить прибытие без них.');
                setGeoLoading(false);
            },
            { enableHighAccuracy: true, timeout: 8000 }
        );
    };

    const handleConfirmArrival = async () => {
        setArrivalSubmitting(true);
        setArrivalError(null);
        try {
            const res = await CheckinGuestService.confirmArrival(
                id,
                {
                    coordinates: userCoordinates || undefined,
                    note: arrivalNote.trim() || undefined,
                },
                token
            );
            if (res.arrivalData) {
                setHubData((prev) => {
                    if (!prev || !prev.contract) return prev;
                    return {
                        ...prev,
                        contract: {
                            ...prev.contract,
                            arrivalData: res.arrivalData,
                        },
                    };
                });
            }
        } catch (err) {
            setArrivalError(err instanceof Error ? err.message : 'Не удалось подтвердить прибытие');
        } finally {
            setArrivalSubmitting(false);
        }
    };

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await CheckinGuestService.getCheckinHub(id, token);
            setHubData(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить данные заселения');
        } finally {
            setLoading(false);
        }
    }, [id, token]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    // Timer interval
    useEffect(() => {
        if (!hubData?.checkInDateTime) return;

        const targetMs = new Date(hubData.checkInDateTime).getTime();
        let interval: ReturnType<typeof setInterval> | null = null;

        const updateTimer = () => {
            const diff = targetMs - Date.now();
            if (diff <= 0) {
                setTimeLeft({ hours: 0, minutes: 0, seconds: 0, isExpired: true });
                if (interval) {
                    clearInterval(interval);
                    interval = null;
                }
                // If it just expired and secrets weren't unlocked yet, reload once to fetch secret codes
                if (!hubData.isCheckinTimeReached) {
                    void loadData();
                }
            } else {
                const hours = Math.floor(diff / (1000 * 60 * 60));
                const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                const seconds = Math.floor((diff % (1000 * 60)) / 1000);
                setTimeLeft({ hours, minutes, seconds, isExpired: false });
            }
        };

        updateTimer();
        if (targetMs > Date.now()) {
            interval = setInterval(updateTimer, 1000);
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [hubData?.checkInDateTime, hubData?.isCheckinTimeReached, loadData]);

    const handleCopy = (key: string, text?: string | null) => {
        if (!text) return;
        try {
            void navigator.clipboard.writeText(text);
        } catch {
            // clipboard may be unavailable (non-HTTPS or permissions denied)
        }
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 2000);
    };

    if (loading) {
        return (
            <div className={styles.hubContainer}>
                <div className={styles.loadingBox}>
                    <div className={styles.spinner} />
                    <span>Загрузка центра дистанционного заселения...</span>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className={styles.hubContainer}>
                <Link href="/bookings" className={styles.backLink}>
                    ← К моим бронированиям
                </Link>
                <div className={styles.warningBox} style={{ background: '#fef2f2', borderColor: '#fecaca', color: '#991b1b' }}>
                    <h3 style={{ margin: 0 }}>Ошибка доступа к заселению</h3>
                    <p style={{ margin: 0 }}>{error}</p>
                </div>
            </div>
        );
    }

    // Если договор не подписан
    if (!hubData?.contractSigned) {
        return (
            <div className={styles.hubContainer}>
                <Link href="/bookings" className={styles.backLink}>
                    ← К моим бронированиям
                </Link>
                <div className={styles.warningBox}>
                    <h2 style={{ margin: 0, fontSize: '1.25rem' }}>⏳ Требуется подписание договора</h2>
                    <p style={{ margin: 0, lineHeight: 1.5 }}>
                        {hubData?.reason ||
                            'Инструкции по бесконтактному заселению и коды доступа открываются только после того, как договор найма подписан обеими сторонами.'}
                    </p>
                    {hubData?.contract?.id && (
                        <Link
                            href={`/contracts/${hubData.contract.id}${token ? `?token=${encodeURIComponent(token)}` : ''}`}
                            className={styles.primaryBtn}
                        >
                            ✍️ Перейти к подписанию договора
                        </Link>
                    )}
                </div>
            </div>
        );
    }

    const { contract, guide, isCheckinTimeReached, smartLockCode } = hubData;
    const isUnlocked = isCheckinTimeReached || timeLeft.isExpired;

    return (
        <div className={styles.hubContainer}>
            <Link href="/bookings" className={styles.backLink}>
                ← Все бронирования
            </Link>

            {/* 1. Hero Card */}
            <div className={styles.heroCard}>
                <div className={styles.heroHead}>
                    <div>
                        <h1 className={styles.propertyTitle}>
                            {contract?.propertyData?.title || 'Объект размещения'}
                        </h1>
                        <p className={styles.propertyAddress}>
                            📍 {contract?.propertyData?.city}, {contract?.propertyData?.address}
                        </p>
                    </div>
                    <span
                        className={`${styles.heroBadge} ${
                            isUnlocked ? styles.badgeActive : styles.badgePending
                        }`}
                    >
                        {isUnlocked ? '🟢 Заезд открыт' : '⏱️ Ожидает времени заезда'}
                    </span>
                </div>

                <div className={styles.datesBar}>
                    <div className={styles.dateBlock}>
                        <span className={styles.dateLabel}>Заезд (Check-in)</span>
                        <span className={styles.dateValue}>
                            {contract?.startDate ? new Date(contract.startDate).toLocaleDateString('ru-RU') : '—'}
                        </span>
                        <span className={styles.dateSub}>с {contract?.checkInTime || '14:00'}</span>
                    </div>
                    <div className={styles.dateBlock}>
                        <span className={styles.dateLabel}>Выезд (Check-out)</span>
                        <span className={styles.dateValue}>
                            {contract?.endDate ? new Date(contract.endDate).toLocaleDateString('ru-RU') : '—'}
                        </span>
                        <span className={styles.dateSub}>до {contract?.checkOutTime || '12:00'}</span>
                    </div>
                </div>

                <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
                    <Link
                        href={`/bookings/${contract?.id}/access${token ? `?token=${token}` : ''}`}
                        style={{
                            fontSize: '0.8125rem',
                            fontWeight: 600,
                            color: '#2563eb',
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                        }}
                    >
                        🔐 Открыть ключи доступа и QR-код →
                    </Link>
                </div>
            </div>

            {/* 2. Interactive Countdown / Security Card */}
            <div
                className={`${styles.timerCard} ${
                    isUnlocked ? styles.timerUnlocked : styles.timerLocked
                }`}
            >
                <div className={styles.timerTitle}>
                    {isUnlocked ? (
                        <>✅ Расчетный час наступил — коды доступа открыты!</>
                    ) : (
                        <>🔒 До открытия секретных кодов доступа осталось:</>
                    )}
                </div>

                {!isUnlocked ? (
                    <div className={styles.countdownDisplay}>
                        <div className={styles.timerDigitBox}>
                            <span className={styles.timerDigit}>
                                {String(timeLeft.hours).padStart(2, '0')}
                            </span>
                            <span className={styles.timerUnit}>часов</span>
                        </div>
                        <span className={styles.timerColon}>:</span>
                        <div className={styles.timerDigitBox}>
                            <span className={styles.timerDigit}>
                                {String(timeLeft.minutes).padStart(2, '0')}
                            </span>
                            <span className={styles.timerUnit}>минут</span>
                        </div>
                        <span className={styles.timerColon}>:</span>
                        <div className={styles.timerDigitBox}>
                            <span className={styles.timerDigit}>
                                {String(timeLeft.seconds).padStart(2, '0')}
                            </span>
                            <span className={styles.timerUnit}>секунд</span>
                        </div>
                    </div>
                ) : (
                    <div style={{ fontSize: '1rem', fontWeight: 600 }}>
                        Вы можете заходить в подъезд и открывать квартиру. Приятного проживания!
                    </div>
                )}

                <div className={styles.timerHint}>
                    {!isUnlocked
                        ? `В целях безопасности и завершения уборки коды домофона и сейфа станут видны ровно в ${
                              contract?.checkInTime || '14:00'
                          }. Общая информация и маршрут доступны ниже.`
                        : `Все инструкции и коды активны. По прибытии подтвердите въезд кнопкой внизу.`}
                </div>
            </div>

            {/* 3. Маршрут и прибытие */}
            <div className={styles.sectionCard}>
                <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>📍 1. Маршрут и прибытие</h2>
                    <button
                        type="button"
                        onClick={() =>
                            handleCopy(
                                'address',
                                `${contract?.propertyData?.city}, ${contract?.propertyData?.address}`,
                            )
                        }
                        className={styles.copyBtn}
                    >
                        {copiedKey === 'address' ? 'Скопировано!' : 'Копировать адрес'}
                    </button>
                </div>

                {guide?.addressDetails && (
                    <div className={styles.infoGroup}>
                        <span className={styles.groupLabel}>Подъезд, этаж, ориентиры</span>
                        <div className={styles.groupValue}>{guide.addressDetails}</div>
                    </div>
                )}

                {/* Домофон */}
                <div className={styles.codePanel}>
                    <div>
                        <span className={styles.groupLabel}>Код домофона</span>
                        <div style={{ marginTop: '0.25rem' }}>
                            {isUnlocked ? (
                                <span className={styles.codeNumber}>
                                    {guide?.intercomCode || 'Код не требуется / прямой вызов'}
                                </span>
                            ) : (
                                <span className={styles.codeLocked}>
                                    🔒 Откроется в {contract?.checkInTime || '14:00'}
                                </span>
                            )}
                        </div>
                    </div>
                    {isUnlocked && guide?.intercomCode && (
                        <button
                            type="button"
                            onClick={() => handleCopy('intercom', guide.intercomCode)}
                            className={styles.copyBtn}
                        >
                            {copiedKey === 'intercom' ? 'Скопировано!' : 'Копировать'}
                        </button>
                    )}
                </div>

                {guide?.routeDescription && (
                    <div className={styles.infoGroup}>
                        <span className={styles.groupLabel}>Как добраться от транспорта</span>
                        <div className={styles.groupValue}>{guide.routeDescription}</div>
                    </div>
                )}

                {guide?.parkingInfo && (
                    <div className={styles.infoGroup}>
                        <span className={styles.groupLabel}>Парковка для автомобиля</span>
                        <div className={styles.groupValue}>{guide.parkingInfo}</div>
                    </div>
                )}
            </div>

            {/* 4. Способ бесконтактного доступа */}
            <div className={styles.sectionCard}>
                <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>🔑 2. Доступ в квартиру</h2>
                    <span className={styles.badge}>{guide?.accessTypeLabel || 'Бесконтактный'}</span>
                </div>

                {/* Keybox */}
                {guide?.accessType === 'keybox' && (
                    <>
                        <div className={styles.codePanel}>
                            <div>
                                <span className={styles.groupLabel}>Код от мини-сейфа (Keybox)</span>
                                <div style={{ marginTop: '0.25rem' }}>
                                    {isUnlocked ? (
                                        <span className={styles.codeNumber}>{guide?.keyboxCode || '—'}</span>
                                    ) : (
                                        <span className={styles.codeLocked}>
                                            🔒 Откроется в {contract?.checkInTime || '14:00'}
                                        </span>
                                    )}
                                </div>
                            </div>
                            {isUnlocked && guide?.keyboxCode && (
                                <button
                                    type="button"
                                    onClick={() => handleCopy('keybox', guide.keyboxCode)}
                                    className={styles.copyBtn}
                                >
                                    {copiedKey === 'keybox' ? 'Скопировано!' : 'Копировать код'}
                                </button>
                            )}
                        </div>

                        <div className={styles.infoGroup}>
                            <span className={styles.groupLabel}>Где расположен сейф</span>
                            <div className={styles.groupValue}>
                                {isUnlocked
                                    ? guide?.keyboxLocation || 'Возле входной двери квартиры'
                                    : '🔒 Местоположение сейфа откроется в расчетный час заезда'}
                            </div>
                        </div>
                    </>
                )}

                {/* Smart Lock */}
                {guide?.accessType === 'smart_lock' && (
                    <>
                        <div className={styles.codePanel}>
                            <div>
                                <span className={styles.groupLabel}>Цифровой PIN-код умного замка</span>
                                <div style={{ marginTop: '0.25rem' }}>
                                    {isUnlocked ? (
                                        <span className={styles.codeNumber}>
                                            {smartLockCode || 'Выдан в системе IoT'}
                                        </span>
                                    ) : (
                                        <span className={styles.codeLocked}>
                                            🔒 Откроется в {contract?.checkInTime || '14:00'}
                                        </span>
                                    )}
                                </div>
                            </div>
                            {isUnlocked && smartLockCode && (
                                <button
                                    type="button"
                                    onClick={() => handleCopy('smartlock', smartLockCode)}
                                    className={styles.copyBtn}
                                >
                                    {copiedKey === 'smartlock' ? 'Скопировано!' : 'Копировать PIN'}
                                </button>
                            )}
                        </div>

                        <div className={styles.infoGroup}>
                            <span className={styles.groupLabel}>Инструкция по открытию замка</span>
                            <div className={styles.groupValue}>
                                {isUnlocked
                                    ? guide?.smartLockInstructions ||
                                      'Коснитесь сенсорной панели, введите PIN-код и нажмите звездочку (#).'
                                    : '🔒 Инструкция откроется в расчетный час заезда'}
                            </div>
                        </div>

                        {contract?.id && (
                            <Link
                                href={`/bookings/${contract.id}/access`}
                                className={styles.copyBtn}
                                style={{ alignSelf: 'flex-start' }}
                            >
                                📱 Открыть QR-код и экран IoT доступа
                            </Link>
                        )}
                    </>
                )}

                {/* Concierge */}
                {guide?.accessType === 'concierge' && (
                    <div className={styles.infoGroup}>
                        <span className={styles.groupLabel}>Инструкции для консьержа / охраны</span>
                        <div className={styles.groupValue}>
                            {isUnlocked
                                ? guide?.conciergeInstructions ||
                                  `Сообщите консьержу номер квартиры и фамилию: ${
                                      contract?.tenantData?.fullName || 'гость'
                                  }.`
                                : '🔒 Инструкция откроется в расчетный час заезда'}
                        </div>
                    </div>
                )}

                {/* Custom */}
                {guide?.accessType === 'custom' && (
                    <div className={styles.infoGroup}>
                        <span className={styles.groupLabel}>Индивидуальная инструкция</span>
                        <div className={styles.groupValue}>
                            {isUnlocked
                                ? guide?.customAccessInstructions || '—'
                                : '🔒 Инструкция откроется в расчетный час заезда'}
                        </div>
                    </div>
                )}
            </div>

            {/* 5. Wi-Fi и домашний комфорт */}
            <div className={styles.sectionCard}>
                <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>📶 3. Wi-Fi и домашний комфорт</h2>
                </div>

                {/* Wi-Fi Row */}
                <div className={styles.codePanel}>
                    <div>
                        <span className={styles.groupLabel}>Сеть: {guide?.wifiSsid || 'Не указана'}</span>
                        <div style={{ marginTop: '0.25rem' }}>
                            <span className={styles.codeNumber} style={{ fontSize: '1.25rem' }}>
                                Пароль: {guide?.wifiPassword || '—'}
                            </span>
                        </div>
                    </div>
                    {guide?.wifiPassword && (
                        <button
                            type="button"
                            onClick={() => handleCopy('wifi', guide.wifiPassword)}
                            className={styles.copyBtn}
                        >
                            {copiedKey === 'wifi' ? 'Скопировано!' : 'Копировать пароль'}
                        </button>
                    )}
                </div>

                {/* Accordions */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {guide?.houseRules && (
                        <div className={styles.accordionItem}>
                            <button
                                type="button"
                                className={styles.accordionTrigger}
                                onClick={() =>
                                    setOpenAccordion((cur) => (cur === 'rules' ? null : 'rules'))
                                }
                            >
                                <span>📜 Правила проживания в квартире</span>
                                <span>{openAccordion === 'rules' ? '▲' : '▼'}</span>
                            </button>
                            {openAccordion === 'rules' && (
                                <div className={styles.accordionContent}>{guide.houseRules}</div>
                            )}
                        </div>
                    )}

                    {guide?.appliancesGuide && (
                        <div className={styles.accordionItem}>
                            <button
                                type="button"
                                className={styles.accordionTrigger}
                                onClick={() =>
                                    setOpenAccordion((cur) => (cur === 'appliances' ? null : 'appliances'))
                                }
                            >
                                <span>🔌 Инструкция к бытовой технике (бойлер, плита, кондиционер)</span>
                                <span>{openAccordion === 'appliances' ? '▲' : '▼'}</span>
                            </button>
                            {openAccordion === 'appliances' && (
                                <div className={styles.accordionContent}>{guide.appliancesGuide}</div>
                            )}
                        </div>
                    )}

                    {guide?.wasteDisposal && (
                        <div className={styles.accordionItem}>
                            <button
                                type="button"
                                className={styles.accordionTrigger}
                                onClick={() =>
                                    setOpenAccordion((cur) => (cur === 'waste' ? null : 'waste'))
                                }
                            >
                                <span>🗑️ Вынос мусора</span>
                                <span>{openAccordion === 'waste' ? '▲' : '▼'}</span>
                            </button>
                            {openAccordion === 'waste' && (
                                <div className={styles.accordionContent}>{guide.wasteDisposal}</div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* 6. Экстренные контакты */}
            {guide?.emergencyContacts && guide.emergencyContacts.length > 0 && (
                <div className={styles.sectionCard}>
                    <div className={styles.sectionHeader}>
                        <h2 className={styles.sectionTitle}>📞 4. Контакты для связи</h2>
                    </div>
                    <div className={styles.contactsGrid}>
                        {guide.emergencyContacts.map((c, i) => (
                            <div key={i} className={styles.contactCard}>
                                <div>
                                    <div className={styles.contactName}>{c.name}</div>
                                    {c.role && <div className={styles.contactRole}>{c.role}</div>}
                                </div>
                                <a href={`tel:${c.phone}`} className={styles.callBtn}>
                                    Позвонить
                                </a>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 7. Подтверждение прибытия (Этап 3) */}
            {contract?.arrivalData ? (
                <div className={styles.arrivalConfirmedCard}>
                    <div className={styles.arrivalConfirmedHeader}>
                        <h3 className={styles.arrivalConfirmedTitle}>
                            <span>🎉</span>
                            <span>Вы подтвердили прибытие на объект</span>
                        </h3>
                        <span className={styles.arrivalBadge}>
                            ✓ Прибытие зафиксировано
                        </span>
                    </div>

                    <div className={styles.arrivalDetailsList}>
                        <div className={styles.arrivalDetailItem}>
                            <span className={styles.arrivalDetailLabel}>Время прибытия:</span>
                            <span>{new Date(contract.arrivalData.arrivedAt).toLocaleString('ru-RU')}</span>
                        </div>
                        {contract.arrivalData.coordinates && (
                            <div className={styles.arrivalDetailItem}>
                                <span className={styles.arrivalDetailLabel}>Геопозиция:</span>
                                <span>
                                    {contract.arrivalData.coordinates.latitude.toFixed(5)},{' '}
                                    {contract.arrivalData.coordinates.longitude.toFixed(5)}
                                    {contract.arrivalData.coordinates.accuracy
                                        ? ` (±${Math.round(contract.arrivalData.coordinates.accuracy)} м)`
                                        : ''}
                                </span>
                            </div>
                        )}
                        {contract.arrivalData.note && (
                            <div className={styles.arrivalDetailItem}>
                                <span className={styles.arrivalDetailLabel}>Комментарий:</span>
                                <span>«{contract.arrivalData.note}»</span>
                            </div>
                        )}
                    </div>

                    {contract.inspectionData ? (
                        <div className={styles.nextStageBanner} style={{ background: '#f0fdf4', borderColor: '#bbf7d0' }}>
                            <div>
                                <strong style={{ color: '#166534', display: 'block', fontSize: '0.9375rem' }}>
                                    ✓ Фотофиксация состояния объекта выполнена
                                </strong>
                                <span style={{ fontSize: '0.8125rem', color: '#15803d' }}>
                                    Акт зафиксирован ({new Date(contract.inspectionData.inspectedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })})
                                </span>
                            </div>
                            <Link
                                href={`/checkin/${id}/inspection${token ? `?token=${encodeURIComponent(token)}` : ''}`}
                                className={styles.nextStageBtn}
                                style={{ background: '#166534' }}
                            >
                                📋 Посмотреть акт осмотра
                            </Link>
                        </div>
                    ) : (
                        <div className={styles.nextStageBanner}>
                            <div>
                                <strong style={{ color: '#1e40af', display: 'block', fontSize: '0.9375rem' }}>
                                    Следующий шаг: осмотр и фотофиксация
                                </strong>
                                <span style={{ fontSize: '0.8125rem', color: '#475569' }}>
                                    Зафиксируйте текущее состояние жилья перед заселением (Этап 4)
                                </span>
                            </div>
                            <Link
                                href={`/checkin/${id}/inspection${token ? `?token=${encodeURIComponent(token)}` : ''}`}
                                className={styles.nextStageBtn}
                            >
                                📸 Начать фотофиксацию →
                            </Link>
                        </div>
                    )}
                </div>
            ) : (
                <div className={styles.arrivalActionCard}>
                    <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a' }}>
                        Готовы заселиться?
                    </h3>
                    <p className={styles.arrivalNotice}>
                        {isUnlocked
                            ? 'Когда будете около дома или в квартире, подтвердите прибытие. Владелец получит уведомление, и вам откроется фотофиксация состояния объекта.'
                            : `Кнопка подтверждения прибытия активируется в расчетный час заезда (${
                                  contract?.checkInTime || '14:00'
                              }).`}
                    </p>

                    {isUnlocked && (
                        <div className={styles.arrivalForm}>
                            <textarea
                                className={styles.arrivalNoteInput}
                                placeholder="Комментарий для владельца (опционально, например: зашел в подъезд, все в порядке)"
                                value={arrivalNote}
                                onChange={(e) => setArrivalNote(e.target.value)}
                                disabled={arrivalSubmitting}
                            />

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem', alignItems: 'center' }}>
                                <button
                                    type="button"
                                    onClick={handleGetLocation}
                                    disabled={geoLoading || arrivalSubmitting}
                                    className={`${styles.geoButton} ${userCoordinates ? styles.geoActive : ''}`}
                                >
                                    {geoLoading
                                        ? '⌛ Определение геопозиции...'
                                        : userCoordinates
                                        ? `✓ Координаты прикреплены (${userCoordinates.latitude.toFixed(4)}, ${userCoordinates.longitude.toFixed(4)})`
                                        : '📍 Прикрепить текущую геопозицию (опционально)'}
                                </button>
                                {geoError && (
                                    <span style={{ fontSize: '0.75rem', color: '#b91c1c' }}>{geoError}</span>
                                )}
                            </div>

                            {arrivalError && (
                                <div className={styles.arrivalErrorBox}>
                                    ⚠️ {arrivalError}
                                </div>
                            )}

                            <button
                                type="button"
                                disabled={!isUnlocked || arrivalSubmitting}
                                className={styles.arrivalBtn}
                                onClick={handleConfirmArrival}
                            >
                                {arrivalSubmitting
                                    ? 'Подтверждение прибытия...'
                                    : '📍 Я на месте (Подтвердить прибытие)'}
                            </button>
                        </div>
                    )}

                    {!isUnlocked && (
                        <button
                            type="button"
                            disabled
                            className={styles.arrivalBtn}
                        >
                            🔒 Доступно с расчетного часа ({contract?.checkInTime || '14:00'})
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
