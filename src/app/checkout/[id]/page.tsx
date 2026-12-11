"use client";

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    CheckoutGuestService,
    type ICheckoutPageData,
} from '@/shared/lib/checkoutGuestService';
import type {
    ICheckoutReport,
    IInspectionRoom,
    IInspectionMeters,
    KeysReturnMethod,
} from '@/shared/types/contract';
import styles from './checkout.module.scss';

const DEFAULT_ROOMS = ['Прихожая', 'Кухня', 'Гостиная / Спальня', 'Санузел'];

const KEY_RETURN_OPTIONS: {
    id: KeysReturnMethod;
    icon: string;
    title: string;
    description: string;
}[] = [
    {
        id: 'keybox',
        icon: '🔐',
        title: 'Кейбокс / Мини-сейф',
        description: 'Ключи возвращены в кодовый сейф у входной двери, код сбит',
    },
    {
        id: 'left_inside',
        icon: '🚪',
        title: 'Оставлены внутри',
        description: 'Ключи оставлены на столе или тумбе, входная дверь захлопнута',
    },
    {
        id: 'concierge',
        icon: '🏢',
        title: 'Консьерж / Охрана',
        description: 'Ключи переданы дежурному консьержу или сотруднику службы охраны',
    },
    {
        id: 'in_person',
        icon: '🤝',
        title: 'Лично в руки',
        description: 'Ключи переданы лично арендодателю или доверенному представителю',
    },
];

export default function GuestCheckoutPage(props: {
    params: Promise<{ id: string }>;
}) {
    const params = use(props.params);
    const id = params.id;
    const searchParams = useSearchParams();
    const token = searchParams.get('token') || undefined;

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [data, setData] = useState<ICheckoutPageData | null>(null);
    const [checkoutReport, setCheckoutReport] = useState<ICheckoutReport | null>(null);

    // Form states
    const [rooms, setRooms] = useState<IInspectionRoom[]>(
        DEFAULT_ROOMS.map((room) => ({ room, photoUrls: [], note: '' })),
    );
    const [meters, setMeters] = useState<IInspectionMeters>({
        electricity: '',
        waterCold: '',
        waterHot: '',
        photoUrls: [],
    });
    const [keysReturnMethod, setKeysReturnMethod] = useState<KeysReturnMethod | ''>('keybox');
    const [keysReturnNote, setKeysReturnNote] = useState('');
    const [guestComment, setGuestComment] = useState('');

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await CheckoutGuestService.getCheckoutData(id, token);
            setData(res);
            if (res.checkoutData) {
                setCheckoutReport(res.checkoutData);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить данные выселения');
        } finally {
            setLoading(false);
        }
    }, [id, token]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const handleRoomFileUpload = (roomIndex: number, e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (files.length === 0) return;

        files.forEach((file) => {
            const reader = new FileReader();
            reader.onload = (uploadEvent) => {
                const url = uploadEvent.target?.result as string;
                if (url) {
                    setRooms((prev) => {
                        const next = [...prev];
                        next[roomIndex] = {
                            ...next[roomIndex],
                            photoUrls: [...(next[roomIndex].photoUrls || []), url],
                        };
                        return next;
                    });
                }
            };
            reader.readAsDataURL(file);
        });
    };

    const handleDeleteRoomPhoto = (roomIndex: number, photoIndex: number) => {
        setRooms((prev) => {
            const next = [...prev];
            const updatedUrls = [...next[roomIndex].photoUrls];
            updatedUrls.splice(photoIndex, 1);
            next[roomIndex] = { ...next[roomIndex], photoUrls: updatedUrls };
            return next;
        });
    };

    const handleAddMockPhotoToRoom = (roomIndex: number) => {
        const mockUrl = `https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&auto=format&fit=crop&q=80&mock=${Date.now()}`;
        setRooms((prev) => {
            const next = [...prev];
            next[roomIndex] = {
                ...next[roomIndex],
                photoUrls: [...(next[roomIndex].photoUrls || []), mockUrl],
            };
            return next;
        });
    };

    const handleAddRoom = () => {
        const name = window.prompt('Введите название помещения или зоны (например, Балкон, Терраса, Коридор):');
        if (name && name.trim()) {
            setRooms((prev) => [...prev, { room: name.trim(), photoUrls: [], note: '' }]);
        }
    };

    const handleMetersFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (files.length === 0) return;

        files.forEach((file) => {
            const reader = new FileReader();
            reader.onload = (uploadEvent) => {
                const url = uploadEvent.target?.result as string;
                if (url) {
                    setMeters((prev) => ({
                        ...prev,
                        photoUrls: [...(prev.photoUrls || []), url],
                    }));
                }
            };
            reader.readAsDataURL(file);
        });
    };

    const handleAddMockMetersPhoto = () => {
        const mockUrl = `https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&auto=format&fit=crop&q=80&mock=${Date.now()}`;
        setMeters((prev) => ({
            ...prev,
            photoUrls: [...(prev.photoUrls || []), mockUrl],
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitError(null);

        const totalPhotos =
            rooms.reduce((sum, r) => sum + (r.photoUrls?.length || 0), 0) +
            (meters.photoUrls?.length || 0);

        if (totalPhotos === 0) {
            setSubmitError('Пожалуйста, прикрепите хотя бы одну фотографию состояния жилья перед отъездом.');
            return;
        }

        if (!keysReturnMethod) {
            setSubmitError('Выберите способ передачи или возврата ключей.');
            return;
        }

        setSubmitting(true);
        try {
            const updated = await CheckoutGuestService.submitCheckoutReport(
                id,
                {
                    roomsPhotos: rooms,
                    metersData: meters,
                    keysReturnMethod: keysReturnMethod as KeysReturnMethod,
                    keysReturnNote: keysReturnNote.trim() || null,
                    guestComment: guestComment.trim() || null,
                },
                token,
            );
            setCheckoutReport(updated);
        } catch (err) {
            setSubmitError(err instanceof Error ? err.message : 'Не удалось отправить отчет о выселении');
        } finally {
            setSubmitting(false);
        }
    };

    const backUrl = token ? `/contracts/${id}?token=${encodeURIComponent(token)}` : `/contracts/${id}`;

    if (loading) {
        return (
            <div className={styles.pageContainer}>
                <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                    <span className={styles.spinner} style={{ borderTopColor: '#2563eb', marginRight: '0.5rem' }} />
                    Загрузка формы онлайн-выселения...
                </div>
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className={styles.pageContainer}>
                <Link href={backUrl} className={styles.backLink}>
                    ← Вернуться к договору найма
                </Link>
                <div className={styles.errorBox}>
                    <h3 style={{ margin: '0 0 0.5rem 0' }}>Не удалось открыть выселение</h3>
                    <p style={{ margin: 0 }}>{error || 'Договор не найден'}</p>
                </div>
            </div>
        );
    }

    // Если отчет уже подан
    if (checkoutReport) {
        const totalPhotos =
            (checkoutReport.roomsPhotos || []).reduce((sum, r) => sum + (r.photoUrls?.length || 0), 0) +
            (checkoutReport.metersData?.photoUrls?.length || 0);

        const methodObj = KEY_RETURN_OPTIONS.find((m) => m.id === checkoutReport.keysReturnMethod);

        return (
            <div className={styles.pageContainer}>
                <Link href={backUrl} className={styles.backLink}>
                    ← К договору найма
                </Link>

                <div className={styles.headerCard}>
                    <div className={styles.headerTop}>
                        <h1 className={styles.title}>
                            <span>📦</span>
                            <span>Отчет о выселении отправлен</span>
                        </h1>
                        <span
                            className={`${styles.badge} ${
                                checkoutReport.status === 'confirmed' ? styles.badgeSuccess : styles.badgeWarning
                            }`}
                        >
                            {checkoutReport.status === 'confirmed'
                                ? '✓ Выселение подтверждено владельцем'
                                : '⏳ Ожидает проверки арендодателем'}
                        </span>
                    </div>
                    <p className={styles.subtitle}>
                        Договор найма № {data.contractNumber} • {data.propertyData?.title || 'Жилое помещение'}
                    </p>
                </div>

                <div className={styles.infoBanner}>
                    <span style={{ fontSize: '1.25rem' }}>ℹ️</span>
                    <div>
                        <strong>Спасибо! Ваш отчет о выселении успешно зафиксирован.</strong>
                        <p style={{ margin: '0.25rem 0 0 0' }}>
                            Владелец уведомлен об освобождении жилья и переданных ключах. После проверки отчета и состояния квартиры цикл проживания завершится, а залог будет возвращен в соответствии с условиями договора.
                        </p>
                    </div>
                </div>

                <div className={styles.reportCard}>
                    <h2 className={styles.sectionTitle}>
                        <span>📋</span>
                        <span>Сведения об отчете</span>
                    </h2>

                    <div className={styles.reportMetaGrid}>
                        <div className={styles.reportMetaItem}>
                            <span className={styles.reportMetaLabel}>Дата и время отправки:</span>
                            <span className={styles.reportMetaValue}>
                                {new Date(checkoutReport.submittedAt).toLocaleString('ru-RU')}
                            </span>
                        </div>
                        <div className={styles.reportMetaItem}>
                            <span className={styles.reportMetaLabel}>Кто сдал жилье:</span>
                            <span className={styles.reportMetaValue}>{checkoutReport.submittedByName}</span>
                        </div>
                        <div className={styles.reportMetaItem}>
                            <span className={styles.reportMetaLabel}>Всего фотоматериалов:</span>
                            <span className={styles.reportMetaValue}>{totalPhotos} фото</span>
                        </div>
                        <div className={styles.reportMetaItem}>
                            <span className={styles.reportMetaLabel}>Способ возврата ключей:</span>
                            <span className={styles.reportMetaValue}>
                                {methodObj?.icon} {methodObj?.title || checkoutReport.keysReturnMethod}
                            </span>
                        </div>
                    </div>

                    {checkoutReport.keysReturnNote && (
                        <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.5rem', fontSize: '0.875rem' }}>
                            <strong>Примечание к передаче ключей:</strong>
                            <p style={{ margin: '0.25rem 0 0 0', color: '#334155' }}>{checkoutReport.keysReturnNote}</p>
                        </div>
                    )}

                    {checkoutReport.guestComment && (
                        <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.5rem', fontSize: '0.875rem' }}>
                            <strong>Комментарий гостя:</strong>
                            <p style={{ margin: '0.25rem 0 0 0', color: '#334155' }}>{checkoutReport.guestComment}</p>
                        </div>
                    )}

                    {/* Фото комнат */}
                    <div style={{ marginTop: '1rem' }}>
                        <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: '0 0 0.75rem 0' }}>
                            📸 Фотофиксация помещений ({checkoutReport.roomsPhotos.length} зон)
                        </h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {checkoutReport.roomsPhotos.map((room, idx) => (
                                <div key={idx} className={styles.roomCard}>
                                    <div className={styles.roomHeader}>
                                        <span className={styles.roomTitle}>{room.room}</span>
                                        <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                                            {room.photoUrls.length} фото
                                        </span>
                                    </div>
                                    {room.photoUrls.length > 0 && (
                                        <div className={styles.photosGrid}>
                                            {room.photoUrls.map((photo, pIdx) => (
                                                <div key={pIdx} className={styles.photoThumb}>
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={photo} alt={`${room.room} фото ${pIdx + 1}`} />
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    {room.note && (
                                        <p style={{ margin: 0, fontSize: '0.8125rem', color: '#475569' }}>
                                            <em>Примечание:</em> {room.note}
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Счетчики */}
                    {checkoutReport.metersData && (
                        <div style={{ marginTop: '1rem' }}>
                            <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: '0 0 0.75rem 0' }}>
                                ⚡ Финальные показания счетчиков
                            </h3>
                            <div className={styles.metersGrid}>
                                {checkoutReport.metersData.electricity && (
                                    <div className={styles.meterItem}>
                                        <span className={styles.meterLabel}>Электроэнергия:</span>
                                        <strong>{checkoutReport.metersData.electricity} кВт·ч</strong>
                                    </div>
                                )}
                                {checkoutReport.metersData.waterCold && (
                                    <div className={styles.meterItem}>
                                        <span className={styles.meterLabel}>Холодная вода:</span>
                                        <strong>{checkoutReport.metersData.waterCold} м³</strong>
                                    </div>
                                )}
                                {checkoutReport.metersData.waterHot && (
                                    <div className={styles.meterItem}>
                                        <span className={styles.meterLabel}>Горячая вода:</span>
                                        <strong>{checkoutReport.metersData.waterHot} м³</strong>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // Форма заполнения отчета
    return (
        <div className={styles.pageContainer}>
            <Link href={backUrl} className={styles.backLink}>
                ← Вернуться к договору найма
            </Link>

            <div className={styles.headerCard}>
                <div className={styles.headerTop}>
                    <h1 className={styles.title}>
                        <span>🔑</span>
                        <span>Онлайн-выселение и сдача жилья</span>
                    </h1>
                    <span className={`${styles.badge} ${styles.badgeInfo}`}>
                        Выезд до {data.checkOutTime || '12:00'}
                    </span>
                </div>
                <p className={styles.subtitle}>
                    Договор найма № {data.contractNumber} • {data.propertyData?.title || 'Жилое помещение'}
                    {data.propertyData?.address ? ` (${data.propertyData.address})` : ''}
                </p>
                <div className={styles.infoBanner}>
                    <span style={{ fontSize: '1.25rem' }}>💡</span>
                    <div>
                        Освободите жилье без личной встречи с владельцем: сфотографируйте комнаты в чистоте и порядке, зафиксируйте счетчики, верните ключи и отправьте отчет.
                    </div>
                </div>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
                {/* 1. Фото помещений */}
                <div className={styles.sectionCard}>
                    <div className={styles.sectionHeader}>
                        <div>
                            <h2 className={styles.sectionTitle}>
                                <span>📸</span>
                                <span>1. Фотофиксация помещений</span>
                            </h2>
                            <p className={styles.sectionSubtitle}>
                                Зафиксируйте порядок в жилье перед отъездом
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={handleAddRoom}
                            style={{
                                background: 'none',
                                border: '1px solid #cbd5e1',
                                borderRadius: '0.5rem',
                                padding: '0.375rem 0.75rem',
                                fontSize: '0.8125rem',
                                cursor: 'pointer',
                                color: '#334155',
                            }}
                        >
                            + Добавить комнату
                        </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        {rooms.map((room, roomIdx) => (
                            <div key={roomIdx} className={styles.roomCard}>
                                <div className={styles.roomHeader}>
                                    <span className={styles.roomTitle}>{room.room}</span>
                                    <div className={styles.photoActions}>
                                        <label className={styles.uploadBtn}>
                                            📷 Загрузить фото
                                            <input
                                                type="file"
                                                accept="image/*"
                                                multiple
                                                onChange={(e) => handleRoomFileUpload(roomIdx, e)}
                                            />
                                        </label>
                                        <button
                                            type="button"
                                            className={styles.mockBtn}
                                            onClick={() => handleAddMockPhotoToRoom(roomIdx)}
                                        >
                                            + Образец
                                        </button>
                                    </div>
                                </div>

                                {room.photoUrls && room.photoUrls.length > 0 && (
                                    <div className={styles.photosGrid}>
                                        {room.photoUrls.map((url, pIdx) => (
                                            <div key={pIdx} className={styles.photoThumb}>
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={url} alt={`${room.room} ${pIdx + 1}`} />
                                                <button
                                                    type="button"
                                                    className={styles.removePhotoBtn}
                                                    title="Удалить"
                                                    onClick={() => handleDeleteRoomPhoto(roomIdx, pIdx)}
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <input
                                    type="text"
                                    className={styles.inputField}
                                    placeholder="Примечание к помещению (по желанию)"
                                    value={room.note || ''}
                                    onChange={(e) => {
                                        const noteVal = e.target.value;
                                        setRooms((prev) => {
                                            const next = [...prev];
                                            next[roomIdx] = { ...next[roomIdx], note: noteVal };
                                            return next;
                                        });
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                </div>

                {/* 2. Показания счетчиков */}
                <div className={styles.sectionCard}>
                    <div className={styles.sectionHeader}>
                        <div>
                            <h2 className={styles.sectionTitle}>
                                <span>⚡</span>
                                <span>2. Финальные показания счетчиков</span>
                            </h2>
                            <p className={styles.sectionSubtitle}>
                                Зафиксируйте значения на момент выезда для точного расчета коммунальных услуг
                            </p>
                        </div>
                    </div>

                    <div className={styles.metersGrid}>
                        <div className={styles.meterItem}>
                            <label className={styles.meterLabel}>Электроэнергия (кВт·ч)</label>
                            <input
                                type="text"
                                className={styles.inputField}
                                placeholder="Например: 14520"
                                value={meters.electricity || ''}
                                onChange={(e) => setMeters((prev) => ({ ...prev, electricity: e.target.value }))}
                            />
                        </div>
                        <div className={styles.meterItem}>
                            <label className={styles.meterLabel}>Холодная вода (ХВС, м³)</label>
                            <input
                                type="text"
                                className={styles.inputField}
                                placeholder="Например: 132.4"
                                value={meters.waterCold || ''}
                                onChange={(e) => setMeters((prev) => ({ ...prev, waterCold: e.target.value }))}
                            />
                        </div>
                        <div className={styles.meterItem}>
                            <label className={styles.meterLabel}>Горячая вода (ГВС, м³)</label>
                            <input
                                type="text"
                                className={styles.inputField}
                                placeholder="Например: 85.1"
                                value={meters.waterHot || ''}
                                onChange={(e) => setMeters((prev) => ({ ...prev, waterHot: e.target.value }))}
                            />
                        </div>
                    </div>

                    <div style={{ marginTop: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
                            <label className={styles.uploadBtn}>
                                📷 Фото счетчиков
                                <input type="file" accept="image/*" multiple onChange={handleMetersFileUpload} />
                            </label>
                            <button
                                type="button"
                                className={styles.mockBtn}
                                onClick={handleAddMockMetersPhoto}
                            >
                                + Образец фото счетчиков
                            </button>
                        </div>

                        {meters.photoUrls && meters.photoUrls.length > 0 && (
                            <div className={styles.photosGrid}>
                                {meters.photoUrls.map((url, pIdx) => (
                                    <div key={pIdx} className={styles.photoThumb}>
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={url} alt={`Счетчик ${pIdx + 1}`} />
                                        <button
                                            type="button"
                                            className={styles.removePhotoBtn}
                                            title="Удалить"
                                            onClick={() =>
                                                setMeters((prev) => {
                                                    const updated = [...(prev.photoUrls || [])];
                                                    updated.splice(pIdx, 1);
                                                    return { ...prev, photoUrls: updated };
                                                })
                                            }
                                        >
                                            ✕
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* 3. Способ возврата ключей */}
                <div className={styles.sectionCard}>
                    <div className={styles.sectionHeader}>
                        <div>
                            <h2 className={styles.sectionTitle}>
                                <span>🔑</span>
                                <span>3. Способ возврата ключей</span>
                            </h2>
                            <p className={styles.sectionSubtitle}>
                                Обязательно укажите, где и как вы оставили ключи от помещения
                            </p>
                        </div>
                    </div>

                    <div className={styles.keysMethodsGrid}>
                        {KEY_RETURN_OPTIONS.map((opt) => {
                            const isSelected = keysReturnMethod === opt.id;
                            return (
                                <div
                                    key={opt.id}
                                    className={`${styles.keyMethodCard} ${isSelected ? styles.keyMethodSelected : ''}`}
                                    onClick={() => setKeysReturnMethod(opt.id)}
                                >
                                    <div className={styles.keyMethodTop}>
                                        <span className={styles.keyMethodIcon}>{opt.icon}</span>
                                        <span className={styles.keyMethodTitle}>{opt.title}</span>
                                    </div>
                                    <span className={styles.keyMethodDesc}>{opt.description}</span>
                                </div>
                            );
                        })}
                    </div>

                    <div style={{ marginTop: '0.5rem' }}>
                        <label className={styles.meterLabel}>Дополнительное уточнение по ключам (по желанию):</label>
                        <input
                            type="text"
                            className={styles.inputField}
                            style={{ marginTop: '0.25rem' }}
                            placeholder="Например: код кейбокса сбит на 0000, связка из 2 ключей и чипа домофона"
                            value={keysReturnNote}
                            onChange={(e) => setKeysReturnNote(e.target.value)}
                        />
                    </div>
                </div>

                {/* 4. Комментарий гостя */}
                <div className={styles.sectionCard}>
                    <div className={styles.sectionHeader}>
                        <div>
                            <h2 className={styles.sectionTitle}>
                                <span>💬</span>
                                <span>4. Комментарий для арендодателя</span>
                            </h2>
                            <p className={styles.sectionSubtitle}>
                                Поделитесь впечатлениями или оставьте полезную информацию
                            </p>
                        </div>
                    </div>

                    <textarea
                        className={styles.textareaField}
                        placeholder="Все ли работало исправно? Было ли комфортно во время проживания? Ваши пожелания..."
                        value={guestComment}
                        onChange={(e) => setGuestComment(e.target.value)}
                    />
                </div>

                {/* 5. Отправка */}
                <div className={styles.submitSection}>
                    {submitError && <div className={styles.errorBox}>{submitError}</div>}

                    <p style={{ margin: 0, fontSize: '0.875rem', color: '#64748b', maxWidth: '580px' }}>
                        Нажимая кнопку ниже, вы подтверждаете освобождение жилья, сохранность имущества и передачу ключей указанным способом.
                    </p>

                    <button
                        type="submit"
                        className={styles.submitBtn}
                        disabled={submitting}
                    >
                        {submitting ? (
                            <>
                                <span className={styles.spinner} />
                                Отправка отчета...
                            </>
                        ) : (
                            'Сдать жилье и отправить отчет'
                        )}
                    </button>
                </div>
            </form>
        </div>
    );
}
