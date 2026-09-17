"use client";

import React, { useState } from 'react';
import type { ICheckinGuideInput } from '@/shared/types/checkin';
import { ACCESS_TYPE_LABELS } from '@/shared/types/checkin';
import styles from './CheckinGuidePreview.module.scss';

interface IProps {
    data: ICheckinGuideInput;
    listingTitle?: string;
    listingAddress?: string;
    simulatedUnlocked?: boolean;
}

export const CheckinGuidePreview: React.FC<IProps> = ({
    data,
    listingTitle,
    listingAddress,
    simulatedUnlocked = false,
}) => {
    const [copiedWifi, setCopiedWifi] = useState(false);
    const [viewMode, setViewMode] = useState<'locked' | 'unlocked'>(
        simulatedUnlocked ? 'unlocked' : 'locked',
    );

    const isUnlocked = viewMode === 'unlocked';

    const handleCopyWifi = () => {
        if (data.wifiPassword) {
            void navigator.clipboard.writeText(data.wifiPassword);
            setCopiedWifi(true);
            setTimeout(() => setCopiedWifi(false), 2000);
        }
    };

    return (
        <div className={styles.previewContainer}>
            <div className={styles.previewHeader}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className={styles.phoneFrameNote}>📱 Предпросмотр гостя</span>
                    <button
                        type="button"
                        onClick={() => setViewMode((m) => (m === 'locked' ? 'unlocked' : 'locked'))}
                        className={styles.copyBtn}
                        style={{ fontSize: '0.75rem' }}
                    >
                        {isUnlocked ? '🔒 Показать вид до заезда' : '🔓 Показать вид после заезда'}
                    </button>
                </div>
                <h2 className={styles.previewTitle}>Инструкция по заселению</h2>
                <p className={styles.previewSubtitle}>
                    {listingTitle || 'Объект размещения'}
                    {listingAddress ? ` · ${listingAddress}` : ''}
                </p>
            </div>

            {!isUnlocked ? (
                <div className={styles.securityNotice}>
                    <span className={styles.noticeIcon}>⏱️</span>
                    <div>
                        <strong>Секретные коды скрыты до заезда.</strong>
                        <div>
                            Код домофона, код от сейфа с ключами или цифровой ключ станут видны гостю
                            в день заезда в установленное расчетное время заезда.
                        </div>
                    </div>
                </div>
            ) : (
                <div className={styles.securityNotice} style={{ background: '#ecfdf5', borderColor: '#a7f3d0', color: '#065f46' }}>
                    <span className={styles.noticeIcon}>✅</span>
                    <div>
                        <strong>Режим «Заезд наступил».</strong>
                        <div>Все секретные коды и инструкции доступа сейчас полностью открыты для гостя.</div>
                    </div>
                </div>
            )}

            <div className={styles.cardsGrid}>
                {/* 1. Маршрут и прибытие */}
                <div className={styles.card}>
                    <div className={styles.cardHead}>
                        <h3 className={styles.cardTitle}>
                            <span className={styles.cardIcon}>📍</span> Маршрут и адрес
                        </h3>
                    </div>

                    {data.addressDetails && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Как найти (подъезд, этаж, ориентиры)</span>
                            <p className={styles.infoText}>{data.addressDetails}</p>
                        </div>
                    )}

                    {data.routeDescription && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Как добраться от транспорта</span>
                            <p className={styles.infoText}>{data.routeDescription}</p>
                        </div>
                    )}

                    {/* Домофон */}
                    <div className={styles.accessCodeBox}>
                        <div>
                            <span className={styles.codeLabel}>Код домофона / Вызов</span>
                            <div>
                                {isUnlocked ? (
                                    <span className={styles.codeValue}>{data.intercomCode || 'Не указан'}</span>
                                ) : (
                                    <span className={styles.lockedCode}>🔒 Скрыт до заезда</span>
                                )}
                            </div>
                        </div>
                    </div>

                    {data.parkingInfo && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Парковка</span>
                            <p className={styles.infoText}>{data.parkingInfo}</p>
                        </div>
                    )}
                </div>

                {/* 2. Доступ в помещение */}
                <div className={styles.card}>
                    <div className={styles.cardHead}>
                        <h3 className={styles.cardTitle}>
                            <span className={styles.cardIcon}>🔑</span> Способ попадания в квартиру
                        </h3>
                        <span className={styles.tag}>{ACCESS_TYPE_LABELS[data.accessType] || data.accessType}</span>
                    </div>

                    {/* Keybox */}
                    {data.accessType === 'keybox' && (
                        <>
                            <div className={styles.accessCodeBox}>
                                <div>
                                    <span className={styles.codeLabel}>Код мини-сейфа (Keybox)</span>
                                    <div>
                                        {isUnlocked ? (
                                            <span className={styles.codeValue}>{data.keyboxCode || '—'}</span>
                                        ) : (
                                            <span className={styles.lockedCode}>🔒 Скрыт до заезда</span>
                                        )}
                                    </div>
                                </div>
                            </div>
                            {data.keyboxLocation && (
                                <div className={styles.infoRow}>
                                    <span className={styles.infoLabel}>Расположение сейфа</span>
                                    <p className={styles.infoText}>
                                        {isUnlocked ? data.keyboxLocation : '🔒 Расположение откроется в день заезда'}
                                    </p>
                                </div>
                            )}
                        </>
                    )}

                    {/* Smart Lock */}
                    {data.accessType === 'smart_lock' && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Инструкция к умному замку</span>
                            <p className={styles.infoText}>
                                {isUnlocked
                                    ? data.smartLockInstructions || 'Используйте выданный код доступа или мобильный ключ.'
                                    : '🔒 Электронный код замка будет выслан и отображен здесь ко времени заезда.'}
                            </p>
                        </div>
                    )}

                    {/* Concierge */}
                    {data.accessType === 'concierge' && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Инструкция для консьержа / охраны</span>
                            <p className={styles.infoText}>
                                {isUnlocked
                                    ? data.conciergeInstructions || 'Сообщите консьержу номер квартиры и вашу фамилию.'
                                    : '🔒 Инструкция откроется в день заезда.'}
                            </p>
                        </div>
                    )}

                    {/* Custom */}
                    {data.accessType === 'custom' && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Инструкция по передаче ключей</span>
                            <p className={styles.infoText}>
                                {isUnlocked ? data.customAccessInstructions || '—' : '🔒 Инструкция откроется в день заезда.'}
                            </p>
                        </div>
                    )}
                </div>

                {/* 3. Wi-Fi и бытовая памятка */}
                <div className={styles.card}>
                    <div className={styles.cardHead}>
                        <h3 className={styles.cardTitle}>
                            <span className={styles.cardIcon}>📶</span> Wi-Fi и домашний уют
                        </h3>
                    </div>

                    <div className={styles.wifiRow}>
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Сеть Wi-Fi (SSID)</span>
                            <strong style={{ color: '#0f172a' }}>{data.wifiSsid || 'Не указана'}</strong>
                        </div>
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Пароль</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <strong style={{ color: '#0f172a' }}>{data.wifiPassword || 'Не указан'}</strong>
                                {data.wifiPassword && (
                                    <button type="button" onClick={handleCopyWifi} className={styles.copyBtn}>
                                        {copiedWifi ? 'Скопировано!' : 'Копировать'}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {data.houseRules && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Правила дома</span>
                            <p className={styles.infoText}>{data.houseRules}</p>
                        </div>
                    )}

                    {data.appliancesGuide && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Инструкция к технике</span>
                            <p className={styles.infoText}>{data.appliancesGuide}</p>
                        </div>
                    )}

                    {data.wasteDisposal && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Вынос мусора</span>
                            <p className={styles.infoText}>{data.wasteDisposal}</p>
                        </div>
                    )}
                </div>

                {/* 4. Экстренные контакты */}
                {data.emergencyContacts && data.emergencyContacts.length > 0 && (
                    <div className={styles.card}>
                        <div className={styles.cardHead}>
                            <h3 className={styles.cardTitle}>
                                <span className={styles.cardIcon}>📞</span> Экстренные контакты
                            </h3>
                        </div>
                        <div className={styles.contactsList}>
                            {data.emergencyContacts.map((contact, idx) => (
                                <div key={idx} className={styles.contactItem}>
                                    <div>
                                        <strong>{contact.name}</strong>
                                        {contact.role && <span className={styles.contactRole}>({contact.role})</span>}
                                    </div>
                                    <a href={`tel:${contact.phone}`} className={styles.phoneLink}>
                                        {contact.phone}
                                    </a>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
