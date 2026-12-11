"use client";

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckinGuestService } from '@/shared/lib/checkinGuestService';
import type {
    ICheckinArrival,
    ICheckinInspection,
    IInspectionRoom,
    IInspectionDefect,
    IInspectionMeters,
} from '@/shared/types/contract';
import styles from './inspection.module.scss';

const DEFAULT_ROOMS = ['Прихожая', 'Кухня', 'Гостиная / Спальня', 'Санузел'];

export default function CheckinInspectionPage(props: {
    params: Promise<{ id: string }>;
}) {
    const params = use(props.params);
    const id = params.id;
    const searchParams = useSearchParams();
    const token = searchParams.get('token') || undefined;

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [contractNumber, setContractNumber] = useState('');
    const [propertyTitle, setPropertyTitle] = useState('');
    const [arrivalData, setArrivalData] = useState<ICheckinArrival | null>(null);
    const [inspectionData, setInspectionData] = useState<ICheckinInspection | null>(null);

    // Form state
    const [rooms, setRooms] = useState<IInspectionRoom[]>(
        DEFAULT_ROOMS.map((room) => ({ room, photoUrls: [], note: '' })),
    );
    const [meters, setMeters] = useState<IInspectionMeters>({
        electricity: '',
        waterCold: '',
        waterHot: '',
        photoUrls: [],
    });
    const [defects, setDefects] = useState<IInspectionDefect[]>([]);
    const [generalComment, setGeneralComment] = useState('');

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await CheckinGuestService.getInspection(id, token);
            setContractNumber(data.contractNumber);
            setPropertyTitle(data.propertyTitle || 'Объект размещения');
            setArrivalData(data.arrivalData);
            if (data.inspectionData) {
                setInspectionData(data.inspectionData);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить данные осмотра');
        } finally {
            setLoading(false);
        }
    }, [id, token]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    // Добавление фото к комнате через Data URL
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

    // Удаление фото из комнаты
    const handleDeleteRoomPhoto = (roomIndex: number, photoIndex: number) => {
        setRooms((prev) => {
            const next = [...prev];
            const updatedUrls = [...next[roomIndex].photoUrls];
            updatedUrls.splice(photoIndex, 1);
            next[roomIndex] = { ...next[roomIndex], photoUrls: updatedUrls };
            return next;
        });
    };

    // Быстрое тестовое фото для комнаты
    const handleAddMockPhotoToRoom = (roomIndex: number) => {
        const mockUrl = `https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800&auto=format&fit=crop&q=80&mock=${Date.now()}`;
        setRooms((prev) => {
            const next = [...prev];
            next[roomIndex] = {
                ...next[roomIndex],
                photoUrls: [...(next[roomIndex].photoUrls || []), mockUrl],
            };
            return next;
        });
    };

    // Добавление дефекта
    const handleAddDefect = () => {
        setDefects((prev) => [
            ...prev,
            {
                title: '',
                description: '',
                severity: 'minor',
                photoUrls: [],
            },
        ]);
    };

    // Обновление дефекта
    const handleUpdateDefect = (index: number, patch: Partial<IInspectionDefect>) => {
        setDefects((prev) => {
            const next = [...prev];
            next[index] = { ...next[index], ...patch };
            return next;
        });
    };

    // Удаление дефекта
    const handleRemoveDefect = (index: number) => {
        setDefects((prev) => prev.filter((_, i) => i !== index));
    };

    // Фото к дефекту
    const handleDefectFileUpload = (defectIndex: number, e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (files.length === 0) return;

        files.forEach((file) => {
            const reader = new FileReader();
            reader.onload = (uploadEvent) => {
                const url = uploadEvent.target?.result as string;
                if (url) {
                    setDefects((prev) => {
                        const next = [...prev];
                        next[defectIndex] = {
                            ...next[defectIndex],
                            photoUrls: [...(next[defectIndex].photoUrls || []), url],
                        };
                        return next;
                    });
                }
            };
            reader.readAsDataURL(file);
        });
    };

    // Фото к счётчикам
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

    // Отправка акта фотоосмотра
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setSubmitError(null);

        const totalPhotos =
            rooms.reduce((sum, r) => sum + (r.photoUrls?.length || 0), 0) +
            defects.reduce((sum, d) => sum + (d.photoUrls?.length || 0), 0) +
            (meters.photoUrls?.length || 0);

        if (totalPhotos === 0) {
            setSubmitError('Пожалуйста, прикрепите хотя бы одну фотографию помещения для подтверждения осмотра.');
            setSubmitting(false);
            return;
        }

        try {
            const res = await CheckinGuestService.saveInspection(
                id,
                {
                    roomsPhotos: rooms.filter((r) => r.photoUrls.length > 0 || (r.note && r.note.trim())),
                    metersData:
                        meters.electricity || meters.waterCold || meters.waterHot || (meters.photoUrls && meters.photoUrls.length > 0)
                            ? meters
                            : null,
                    defects: defects.filter((d) => d.title.trim() || d.photoUrls.length > 0),
                    generalComment: generalComment.trim() || null,
                },
                token,
            );

            if (res.inspectionData) {
                setInspectionData(res.inspectionData);
            }
        } catch (err) {
            setSubmitError(err instanceof Error ? err.message : 'Не удалось сохранить акт фотофиксации');
        } finally {
            setSubmitting(false);
        }
    };

    const backUrl = `/checkin/${id}${token ? `?token=${encodeURIComponent(token)}` : ''}`;

    if (loading) {
        return (
            <div className={styles.pageContainer}>
                <div className={styles.loadingBox}>
                    <div className={styles.spinner} />
                    <span>Загрузка формы фотофиксации состояния объекта...</span>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className={styles.pageContainer}>
                <Link href={backUrl} className={styles.backLink}>
                    ← Вернуться в центр заселения
                </Link>
                <div className={styles.errorBox}>
                    <h3 style={{ margin: 0 }}>Ошибка доступа к осмотру</h3>
                    <p style={{ margin: 0 }}>{error}</p>
                </div>
            </div>
        );
    }

    // Защита: нельзя начать осмотр до прибытия
    if (!arrivalData) {
        return (
            <div className={styles.pageContainer}>
                <Link href={backUrl} className={styles.backLink}>
                    ← Вернуться в центр заселения
                </Link>
                <div className={styles.headerCard} style={{ borderColor: '#fde68a', background: '#fffbeb' }}>
                    <h2 style={{ margin: 0, color: '#92400e', fontSize: '1.25rem' }}>
                        📍 Сначала подтвердите прибытие
                    </h2>
                    <p style={{ margin: 0, color: '#b45309', lineHeight: 1.5 }}>
                        Фотофиксация состояния жилья выполняется непосредственно на объекте. Пожалуйста, подтвердите своё прибытие на странице заселения, когда будете около дома или в квартире.
                    </p>
                    <div style={{ marginTop: '0.5rem' }}>
                        <Link
                            href={backUrl}
                            style={{
                                display: 'inline-block',
                                padding: '0.625rem 1.25rem',
                                background: '#2563eb',
                                color: '#ffffff',
                                borderRadius: '0.5rem',
                                textDecoration: 'none',
                                fontWeight: 600,
                                fontSize: '0.875rem',
                            }}
                        >
                            ← Перейти к подтверждению прибытия
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // Если осмотр уже зафиксирован — отображаем готовый акт
    if (inspectionData) {
        const totalPhotos =
            (inspectionData.roomsPhotos || []).reduce((sum, r) => sum + (r.photoUrls?.length || 0), 0) +
            (inspectionData.defects || []).reduce((sum, d) => sum + (d.photoUrls?.length || 0), 0) +
            (inspectionData.metersData?.photoUrls?.length || 0);

        return (
            <div className={styles.pageContainer}>
                <Link href={backUrl} className={styles.backLink}>
                    ← В центр заселения
                </Link>

                <div className={styles.reportCard}>
                    <div className={styles.reportHeader}>
                        <div>
                            <h1 className={styles.reportTitle}>
                                <span>📋</span>
                                <span>Акт фотофиксации состояния объекта зафиксирован</span>
                            </h1>
                            <span style={{ fontSize: '0.875rem', color: '#64748b' }}>
                                Договор найма {contractNumber} • {propertyTitle}
                            </span>
                        </div>
                        <span className={`${styles.badge} ${styles.badgeSuccess}`}>
                            ✓ Зафиксировано в блокчейн-аудите
                        </span>
                    </div>

                    <div className={styles.reportMetaList}>
                        <div className={styles.reportMetaItem}>
                            <span className={styles.reportMetaLabel}>Время фиксации:</span>
                            <strong>{new Date(inspectionData.inspectedAt).toLocaleString('ru-RU')}</strong>
                        </div>
                        <div className={styles.reportMetaItem}>
                            <span className={styles.reportMetaLabel}>Зафиксировал(а):</span>
                            <span>{inspectionData.inspectedByName}</span>
                        </div>
                        <div className={styles.reportMetaItem}>
                            <span className={styles.reportMetaLabel}>Всего фотоматериалов:</span>
                            <span>{totalPhotos} фото</span>
                        </div>
                        {inspectionData.generalComment && (
                            <div className={styles.reportMetaItem}>
                                <span className={styles.reportMetaLabel}>Комментарий гостя:</span>
                                <span>«{inspectionData.generalComment}»</span>
                            </div>
                        )}
                    </div>

                    {/* Показания счетчиков */}
                    {inspectionData.metersData && (
                        <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0' }}>
                            <h3 style={{ margin: '0 0 0.5rem', fontSize: '1rem', color: '#0f172a' }}>
                                ⚡ Приборы учёта (счётчики)
                            </h3>
                            <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', fontSize: '0.875rem' }}>
                                {inspectionData.metersData.electricity && (
                                    <div><strong>Электричество:</strong> {inspectionData.metersData.electricity} кВт·ч</div>
                                )}
                                {inspectionData.metersData.waterCold && (
                                    <div><strong>Холодная вода (ХВС):</strong> {inspectionData.metersData.waterCold} м³</div>
                                )}
                                {inspectionData.metersData.waterHot && (
                                    <div><strong>Горячая вода (ГВС):</strong> {inspectionData.metersData.waterHot} м³</div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Фото комнат */}
                    <div>
                        <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem', color: '#0f172a' }}>
                            📸 Фотографии зон и помещений
                        </h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {inspectionData.roomsPhotos.map((r, i) => (
                                <div key={i} style={{ background: '#f8fafc', padding: '0.875rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontWeight: 600, marginBottom: '0.5rem', color: '#1e293b' }}>
                                        {r.room} {r.photoUrls?.length ? `(${r.photoUrls.length} фото)` : ''}
                                    </div>
                                    <div className={styles.roomPhotosGrid}>
                                        {r.photoUrls.map((url, pIdx) => (
                                            <div key={pIdx} className={styles.photoThumbnailBox}>
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={url} alt={`${r.room} ${pIdx + 1}`} />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Выявленные дефекты */}
                    {inspectionData.defects && inspectionData.defects.length > 0 && (
                        <div>
                            <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem', color: '#991b1b' }}>
                                ⚠️ Зафиксированные дефекты ({inspectionData.defects.length})
                            </h3>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {inspectionData.defects.map((d, i) => (
                                    <div key={i} className={styles.defectCard}>
                                        <div className={styles.defectTop}>
                                            <strong style={{ color: '#991b1b' }}>{d.title || `Дефект #${i + 1}`}</strong>
                                            <span style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem', borderRadius: '4px', background: '#fee2e2', color: '#991b1b', fontWeight: 600 }}>
                                                {d.severity === 'critical' ? 'Критический' : d.severity === 'moderate' ? 'Умеренный' : 'Незначительный'}
                                            </span>
                                        </div>
                                        {d.description && <p style={{ margin: 0, fontSize: '0.875rem', color: '#7f1d1d' }}>{d.description}</p>}
                                        {d.photoUrls && d.photoUrls.length > 0 && (
                                            <div className={styles.roomPhotosGrid}>
                                                {d.photoUrls.map((u, pI) => (
                                                    <div key={pI} className={styles.photoThumbnailBox}>
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img src={u} alt={`Дефект ${i + 1} фото ${pI + 1}`} />
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                        <Link href={backUrl} className={styles.primarySubmitBtn} style={{ textDecoration: 'none' }}>
                            ← Вернуться в центр заселения
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // Режим заполнения акта осмотра
    return (
        <div className={styles.pageContainer}>
            <Link href={backUrl} className={styles.backLink}>
                ← В центр заселения
            </Link>

            {/* Header */}
            <div className={styles.headerCard}>
                <div className={styles.headerTop}>
                    <h1 className={styles.title}>
                        <span>📸</span>
                        <span>Фотофиксация состояния объекта</span>
                    </h1>
                    <span className={`${styles.badge} ${styles.badgeWarning}`}>
                        Шаг 2 из 3: Осмотр перед заселением
                    </span>
                </div>
                <p className={styles.subtitle}>
                    Договор {contractNumber} • {propertyTitle}. Сделайте фотографии основных зон, зафиксируйте показания счётчиков и любые имеющиеся дефекты. Это защитит ваш залог от претензий при выезде.
                </p>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
                {/* 1. Помещения и зоны */}
                <div className={styles.sectionCard}>
                    <div className={styles.sectionHeader}>
                        <h2 className={styles.sectionTitle}>
                            <span>🛋️</span>
                            <span>1. Фотографии основных зон и комнат</span>
                        </h2>
                        <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                            Загрузите от 1 до 5 фото на каждую зону
                        </span>
                    </div>

                    <div className={styles.roomList}>
                        {rooms.map((room, roomIdx) => (
                            <div key={roomIdx} className={styles.roomCard}>
                                <div className={styles.roomHeader}>
                                    <h3 className={styles.roomName}>{room.room}</h3>
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                        <button
                                            type="button"
                                            onClick={() => handleAddMockPhotoToRoom(roomIdx)}
                                            style={{
                                                fontSize: '0.75rem',
                                                padding: '0.25rem 0.625rem',
                                                background: '#eff6ff',
                                                border: '1px solid #bfdbfe',
                                                color: '#1d4ed8',
                                                borderRadius: '0.375rem',
                                                cursor: 'pointer',
                                            }}
                                            title="Прикрепить демонстрационное фото"
                                        >
                                            + Демо-фото
                                        </button>
                                    </div>
                                </div>

                                <div className={styles.roomPhotosGrid}>
                                    {room.photoUrls.map((photoUrl, photoIdx) => (
                                        <div key={photoIdx} className={styles.photoThumbnailBox}>
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={photoUrl} alt={`${room.room} ${photoIdx + 1}`} />
                                            <button
                                                type="button"
                                                className={styles.deletePhotoBtn}
                                                onClick={() => handleDeleteRoomPhoto(roomIdx, photoIdx)}
                                                title="Удалить фото"
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    ))}

                                    <label className={styles.uploadPhotoBox}>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            multiple
                                            className={styles.hiddenInput}
                                            onChange={(e) => handleRoomFileUpload(roomIdx, e)}
                                        />
                                        <span style={{ fontSize: '1.25rem' }}>📷</span>
                                        <span>Добавить фото</span>
                                    </label>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* 2. Приборы учета (Счётчики) */}
                <div className={styles.sectionCard}>
                    <div className={styles.sectionHeader}>
                        <h2 className={styles.sectionTitle}>
                            <span>⚡</span>
                            <span>2. Приборы учёта (счётчики)</span>
                        </h2>
                        <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                            Опционально (при расчётах по счетчикам)
                        </span>
                    </div>

                    <div className={styles.metersGrid}>
                        <div className={styles.inputGroup}>
                            <label className={styles.label}>Электричество (кВт·ч)</label>
                            <input
                                type="text"
                                className={styles.textInput}
                                placeholder="например, 14520.5"
                                value={meters.electricity || ''}
                                onChange={(e) => setMeters((m) => ({ ...m, electricity: e.target.value }))}
                            />
                        </div>

                        <div className={styles.inputGroup}>
                            <label className={styles.label}>Холодная вода (ХВС, м³)</label>
                            <input
                                type="text"
                                className={styles.textInput}
                                placeholder="например, 238.1"
                                value={meters.waterCold || ''}
                                onChange={(e) => setMeters((m) => ({ ...m, waterCold: e.target.value }))}
                            />
                        </div>

                        <div className={styles.inputGroup}>
                            <label className={styles.label}>Горячая вода (ГВС, м³)</label>
                            <input
                                type="text"
                                className={styles.textInput}
                                placeholder="например, 114.6"
                                value={meters.waterHot || ''}
                                onChange={(e) => setMeters((m) => ({ ...m, waterHot: e.target.value }))}
                            />
                        </div>
                    </div>

                    <div style={{ marginTop: '0.5rem' }}>
                        <div className={styles.label} style={{ marginBottom: '0.5rem' }}>
                            Фотографии приборов учёта
                        </div>
                        <div className={styles.roomPhotosGrid}>
                            {(meters.photoUrls || []).map((url, idx) => (
                                <div key={idx} className={styles.photoThumbnailBox}>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={url} alt={`Счётчик ${idx + 1}`} />
                                    <button
                                        type="button"
                                        className={styles.deletePhotoBtn}
                                        onClick={() =>
                                            setMeters((m) => ({
                                                ...m,
                                                photoUrls: (m.photoUrls || []).filter((_, i) => i !== idx),
                                            }))
                                        }
                                    >
                                        ✕
                                    </button>
                                </div>
                            ))}
                            <label className={styles.uploadPhotoBox}>
                                <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    className={styles.hiddenInput}
                                    onChange={handleMetersFileUpload}
                                />
                                <span style={{ fontSize: '1.25rem' }}>📸</span>
                                <span>Фото счётчиков</span>
                            </label>
                        </div>
                    </div>
                </div>

                {/* 3. Фиксация дефектов */}
                <div className={styles.sectionCard}>
                    <div className={styles.sectionHeader}>
                        <h2 className={styles.sectionTitle} style={{ color: '#991b1b' }}>
                            <span>⚠️</span>
                            <span>3. Имеющиеся дефекты и повреждения</span>
                        </h2>
                        <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                            Сколы, царапины, пятна, неработающая техника
                        </span>
                    </div>

                    {defects.length === 0 ? (
                        <div style={{ padding: '1rem', background: '#f8fafc', borderRadius: '0.5rem', color: '#64748b', fontSize: '0.875rem', textAlign: 'center' }}>
                            Дефектов пока не добавлено. Если всё в идеальном состоянии — переходите к отправке.
                        </div>
                    ) : (
                        <div className={styles.defectsList}>
                            {defects.map((d, dIdx) => (
                                <div key={dIdx} className={styles.defectCard}>
                                    <div className={styles.defectTop}>
                                        <input
                                            type="text"
                                            className={styles.textInput}
                                            style={{ flex: 1, marginRight: '1rem' }}
                                            placeholder="Что повреждено (например, царапина на столе)"
                                            value={d.title}
                                            onChange={(e) => handleUpdateDefect(dIdx, { title: e.target.value })}
                                        />

                                        <div className={styles.severitySelect}>
                                            <button
                                                type="button"
                                                className={`${styles.severityBtn} ${d.severity === 'minor' ? styles.severityActiveMinor : ''}`}
                                                onClick={() => handleUpdateDefect(dIdx, { severity: 'minor' })}
                                            >
                                                Незначительный
                                            </button>
                                            <button
                                                type="button"
                                                className={`${styles.severityBtn} ${d.severity === 'moderate' ? styles.severityActiveModerate : ''}`}
                                                onClick={() => handleUpdateDefect(dIdx, { severity: 'moderate' })}
                                            >
                                                Умеренный
                                            </button>
                                            <button
                                                type="button"
                                                className={`${styles.severityBtn} ${d.severity === 'critical' ? styles.severityActiveCritical : ''}`}
                                                onClick={() => handleUpdateDefect(dIdx, { severity: 'critical' })}
                                            >
                                                Критический
                                            </button>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => handleRemoveDefect(dIdx)}
                                            style={{
                                                marginLeft: '0.5rem',
                                                background: 'none',
                                                border: 'none',
                                                color: '#ef4444',
                                                cursor: 'pointer',
                                                fontSize: '1rem',
                                            }}
                                            title="Удалить дефект"
                                        >
                                            🗑️
                                        </button>
                                    </div>

                                    <textarea
                                        className={styles.textInput}
                                        style={{ resize: 'vertical', minHeight: '3rem' }}
                                        placeholder="Подробное описание (где именно, мешает ли использованию)"
                                        value={d.description || ''}
                                        onChange={(e) => handleUpdateDefect(dIdx, { description: e.target.value })}
                                    />

                                    <div className={styles.roomPhotosGrid}>
                                        {(d.photoUrls || []).map((pUrl, pIdx) => (
                                            <div key={pIdx} className={styles.photoThumbnailBox}>
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={pUrl} alt={`Дефект ${pIdx + 1}`} />
                                                <button
                                                    type="button"
                                                    className={styles.deletePhotoBtn}
                                                    onClick={() => {
                                                        const updated = (d.photoUrls || []).filter((_, i) => i !== pIdx);
                                                        handleUpdateDefect(dIdx, { photoUrls: updated });
                                                    }}
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}

                                        <label className={styles.uploadPhotoBox}>
                                            <input
                                                type="file"
                                                accept="image/*"
                                                multiple
                                                className={styles.hiddenInput}
                                                onChange={(e) => handleDefectFileUpload(dIdx, e)}
                                            />
                                            <span style={{ fontSize: '1.25rem' }}>📷</span>
                                            <span>Фото дефекта</span>
                                        </label>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    <button type="button" onClick={handleAddDefect} className={styles.addDefectBtn}>
                        + Зафиксировать дефект / замечание
                    </button>
                </div>

                {/* 4. Общий комментарий */}
                <div className={styles.sectionCard}>
                    <div className={styles.sectionHeader}>
                        <h2 className={styles.sectionTitle}>
                            <span>💬</span>
                            <span>4. Общее впечатление и примечания</span>
                        </h2>
                    </div>
                    <textarea
                        className={styles.textInput}
                        style={{ resize: 'vertical', minHeight: '4.5rem' }}
                        placeholder="Любые дополнительные комментарии для владельца квартиры (чистота, комплектация, температура)"
                        value={generalComment}
                        onChange={(e) => setGeneralComment(e.target.value)}
                    />
                </div>

                {submitError && (
                    <div className={styles.errorBox}>
                        ⚠️ {submitError}
                    </div>
                )}

                {/* Submit bar */}
                <div className={styles.submitBar}>
                    <button
                        type="submit"
                        disabled={submitting}
                        className={styles.primarySubmitBtn}
                    >
                        {submitting
                            ? 'Сохранение акта осмотра...'
                            : '📋 Подписать и отправить акт фотоосмотра →'}
                    </button>
                    <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                        Акт фиксируется в системе и отправляется арендодателю с отметкой времени.
                    </span>
                </div>
            </form>
        </div>
    );
}
