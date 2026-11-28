'use client';

import React, { useEffect, useState } from 'react';
import type { IContract, IDepositDeduction, DepositAction, IInspectionRoom } from '@/shared/types/contract';
import { CheckoutService } from '@/shared/lib/checkoutGuestService';
import styles from './HostCheckoutModal.module.scss';

export interface HostCheckoutModalProps {
    isOpen: boolean;
    onClose: () => void;
    contract: IContract;
    onSuccess: (updatedContract: IContract) => void;
}

const KEY_METHOD_LABELS: Record<string, { icon: string; title: string }> = {
    keybox: { icon: '🔐', title: 'Кейбокс / Мини-сейф' },
    left_inside: { icon: '🚪', title: 'Оставлены внутри помещения' },
    concierge: { icon: '🏢', title: 'Консьерж / Служба охраны' },
    in_person: { icon: '🤝', title: 'Переданы лично в руки' },
};

/** Безопасно вычитает два показания счётчика (строки или числа), возвращает строку или null */
function meterDiff(checkin: string | number | undefined, checkout: string | number | undefined, unit: string): string {
    const a = Number(checkin);
    const b = Number(checkout);
    if (!checkin || !checkout || isNaN(a) || isNaN(b) || a === 0 || b === 0) return '—';
    return `${(b - a).toFixed(unit === 'кВт·ч' ? 1 : 2)} ${unit}`;
}

/** Лайтбокс для просмотра фото */
function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKey);
        return () => document.removeEventListener('keydown', handleKey);
    }, [onClose]);

    return (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.85)',
                zIndex: 10000,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
            }}
            onClick={onClose}
        >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
                src={src}
                alt="Просмотр фото"
                style={{ maxWidth: '95vw', maxHeight: '90vh', objectFit: 'contain', borderRadius: '0.5rem' }}
                onClick={(e) => e.stopPropagation()}
            />
            <button
                type="button"
                onClick={onClose}
                style={{
                    position: 'absolute',
                    top: '1rem',
                    right: '1rem',
                    background: 'rgba(255,255,255,0.15)',
                    border: 'none',
                    color: '#fff',
                    fontSize: '1.5rem',
                    borderRadius: '50%',
                    width: '2.5rem',
                    height: '2.5rem',
                    cursor: 'pointer',
                    lineHeight: 1,
                }}
            >
                ×
            </button>
        </div>
    );
}

/** Секция с фотографиями по комнатам (без лимита в 6 штук) */
function RoomPhotos({ rooms, label }: { rooms: IInspectionRoom[]; label: string }) {
    const [lightbox, setLightbox] = useState<string | null>(null);
    const totalPhotos = rooms.reduce((s, r) => s + (r.photoUrls?.length || 0), 0);

    return (
        <div className={styles.comparisonCol}>
            <span className={styles.colHeader}>{label} ({totalPhotos} фото)</span>
            {lightbox && <Lightbox src={lightbox} onClose={() => setLightbox(null)} />}
            {totalPhotos > 0 ? (
                rooms.map((room, ri) => (
                    <div key={ri} style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                        {rooms.length > 1 && (
                            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>{room.room}</span>
                        )}
                        <div className={styles.photoGrid}>
                            {(room.photoUrls || []).map((url, i) => (
                                <div
                                    key={i}
                                    className={styles.thumb}
                                    style={{ cursor: 'zoom-in' }}
                                    onClick={() => setLightbox(url)}
                                    title="Нажмите для просмотра"
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={url} alt={`${room.room} фото ${i + 1}`} />
                                </div>
                            ))}
                        </div>
                    </div>
                ))
            ) : (
                <span style={{ fontSize: '0.8125rem', color: '#94a3b8' }}>Нет фото</span>
            )}
        </div>
    );
}

export const HostCheckoutModal: React.FC<HostCheckoutModalProps> = ({
    isOpen,
    onClose,
    contract,
    onSuccess,
}) => {
    const checkout = contract.checkoutData;
    const inspection = contract.inspectionData;

    const [depositAction, setDepositAction] = useState<DepositAction>('full_refund');
    const [deductions, setDeductions] = useState<IDepositDeduction[]>([]);
    const [hostComment, setHostComment] = useState<string>('');
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Сброс стейта каждый раз при открытии модалки
    useEffect(() => {
        if (isOpen) {
            setDepositAction('full_refund');
            setDeductions([]);
            setHostComment('');
            setError(null);
        }
    }, [isOpen]);

    if (!isOpen || !checkout) return null;

    const depositAmount = contract.deposit || 0;
    const hasDeposit = depositAmount > 0;

    const totalDeductions = deductions.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
    const rawRefund = depositAction === 'full_refund'
        ? depositAmount
        : Math.max(0, depositAmount - totalDeductions);

    // Автоматически определяем действие по результату (для API)
    const resolvedAction: DepositAction =
        depositAction === 'full_refund'
            ? 'full_refund'
            : rawRefund === 0
            ? 'withheld'
            : 'partial_refund';

    const isDeductionsOverDeposit = depositAction === 'partial_refund' && totalDeductions > depositAmount;
    const hasEmptyReasons = deductions.some((d) => !d.reason.trim() && Number(d.amount) > 0);

    const handleAddDeduction = () => {
        setDeductions((prev) => [...prev, { reason: '', amount: 0 }]);
    };

    const handleUpdateDeduction = (index: number, patch: Partial<IDepositDeduction>) => {
        setDeductions((prev) => {
            const next = [...prev];
            next[index] = { ...next[index], ...patch };
            return next;
        });
    };

    const handleRemoveDeduction = (index: number) => {
        setDeductions((prev) => prev.filter((_, i) => i !== index));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (isDeductionsOverDeposit) {
            setError(`Общая сумма удержаний (${totalDeductions.toLocaleString('ru-RU')} ₽) превышает залог (${depositAmount.toLocaleString('ru-RU')} ₽).`);
            return;
        }

        if (hasEmptyReasons) {
            setError('Укажите причину для каждого удержания с ненулевой суммой.');
            return;
        }

        setSubmitting(true);
        setError(null);

        try {
            const res = await CheckoutService.confirmCheckout(contract.id, {
                depositAction: resolvedAction,
                depositRefundAmount: rawRefund,
                depositDeductions: depositAction === 'full_refund' ? [] : deductions.filter((d) => Number(d.amount) > 0),
                hostComment: hostComment.trim() || null,
            });
            onSuccess(res.contract);
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка при подтверждении выселения');
        } finally {
            setSubmitting(false);
        }
    };

    const keyInfo = KEY_METHOD_LABELS[checkout.keysReturnMethod] || {
        icon: '🔑',
        title: checkout.keysReturnMethod,
    };

    const checkinRooms = inspection?.roomsPhotos || [];
    const checkoutRooms = checkout.roomsPhotos || [];

    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
                <div className={styles.modalHeader}>
                    <div>
                        <h2 className={styles.modalTitle}>
                            <span>📦</span>
                            <span>Проверка отчета о выселении</span>
                        </h2>
                        <p className={styles.modalSubtitle}>
                            Договор {contract.contractNumber} • {contract.propertyData?.title} • Наниматель: {contract.tenantData?.fullName}
                        </p>
                    </div>
                    <button type="button" onClick={onClose} className={styles.closeBtn} aria-label="Закрыть">
                        &times;
                    </button>
                </div>

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                    <div className={styles.modalBody}>
                        {error && <div className={styles.errorBox}>{error}</div>}

                        {/* 1. Возврат ключей */}
                        <div className={styles.keysBanner}>
                            <span className={styles.keysIcon}>{keyInfo.icon}</span>
                            <div>
                                <h4 className={styles.keysTitle}>Способ возврата ключей: {keyInfo.title}</h4>
                                <p className={styles.keysText}>
                                    {checkout.keysReturnNote
                                        ? `Примечание гостя: «${checkout.keysReturnNote}»`
                                        : 'Ключи возвращены в соответствии с правилами помещения.'}
                                </p>
                            </div>
                        </div>

                        {/* 2. Сопоставление состояния объекта по комнатам */}
                        <div className={styles.section}>
                            <h3 className={styles.sectionTitle}>
                                <span>📸</span>
                                <span>Сравнение состояния жилья (Заезд vs Выезд)</span>
                            </h3>

                            <div className={styles.comparisonGrid}>
                                <RoomPhotos
                                    rooms={checkinRooms}
                                    label="При заезде"
                                />
                                <RoomPhotos
                                    rooms={checkoutRooms}
                                    label="При выезде"
                                />
                            </div>
                        </div>

                        {/* 3. Сравнение счетчиков */}
                        <div className={styles.section}>
                            <h3 className={styles.sectionTitle}>
                                <span>⚡</span>
                                <span>Сверка приборов учёта</span>
                            </h3>

                            <table className={styles.metersCompareTable}>
                                <thead>
                                    <tr>
                                        <th>Показатель</th>
                                        <th>При заезде</th>
                                        <th>При выезде</th>
                                        <th>Расход</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td>Электроэнергия (кВт·ч)</td>
                                        <td>{inspection?.metersData?.electricity || '—'}</td>
                                        <td>{checkout.metersData?.electricity || '—'}</td>
                                        <td>{meterDiff(inspection?.metersData?.electricity, checkout.metersData?.electricity, 'кВт·ч')}</td>
                                    </tr>
                                    <tr>
                                        <td>Холодная вода (м³)</td>
                                        <td>{inspection?.metersData?.waterCold || '—'}</td>
                                        <td>{checkout.metersData?.waterCold || '—'}</td>
                                        <td>{meterDiff(inspection?.metersData?.waterCold, checkout.metersData?.waterCold, 'м³')}</td>
                                    </tr>
                                    <tr>
                                        <td>Горячая вода (м³)</td>
                                        <td>{inspection?.metersData?.waterHot || '—'}</td>
                                        <td>{checkout.metersData?.waterHot || '—'}</td>
                                        <td>{meterDiff(inspection?.metersData?.waterHot, checkout.metersData?.waterHot, 'м³')}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        {/* Комментарий гостя */}
                        {checkout.guestComment && (
                            <div style={{ background: '#f8fafc', padding: '0.875rem', borderRadius: '0.5rem', fontSize: '0.875rem' }}>
                                <strong>Комментарий гостя:</strong> «{checkout.guestComment}»
                            </div>
                        )}

                        {/* 4. Расчет и возврат обеспечительного платежа */}
                        {hasDeposit && (
                            <div className={styles.section}>
                                <h3 className={styles.sectionTitle}>
                                    <span>💰</span>
                                    <span>Возврат залога (Обеспечительного платежа)</span>
                                </h3>

                                <div className={styles.depositPanel}>
                                    <div className={styles.depositChoiceRow}>
                                        <label className={styles.radioOption}>
                                            <input
                                                type="radio"
                                                name="depositChoice"
                                                checked={depositAction === 'full_refund'}
                                                onChange={() => { setDepositAction('full_refund'); setDeductions([]); }}
                                            />
                                            <span>Полный возврат ({depositAmount.toLocaleString('ru-RU')} ₽)</span>
                                        </label>

                                        <label className={styles.radioOption}>
                                            <input
                                                type="radio"
                                                name="depositChoice"
                                                checked={depositAction === 'partial_refund'}
                                                onChange={() => setDepositAction('partial_refund')}
                                            />
                                            <span>Возврат с удержанием</span>
                                        </label>
                                    </div>

                                    {depositAction === 'partial_refund' && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                            {deductions.map((ded, idx) => (
                                                <div key={idx} className={styles.deductionRow}>
                                                    <input
                                                        type="text"
                                                        placeholder="Причина удержания (обязательно)"
                                                        value={ded.reason}
                                                        onChange={(e) => handleUpdateDeduction(idx, { reason: e.target.value })}
                                                    />
                                                    <input
                                                        type="number"
                                                        placeholder="Сумма, ₽"
                                                        min={0}
                                                        value={ded.amount || ''}
                                                        onChange={(e) => handleUpdateDeduction(idx, { amount: Number(e.target.value) })}
                                                    />
                                                    <button type="button" onClick={() => handleRemoveDeduction(idx)} title="Удалить">
                                                        ✕
                                                    </button>
                                                </div>
                                            ))}
                                            <button type="button" onClick={handleAddDeduction} className={styles.addDeductionBtn}>
                                                + Добавить статью удержания
                                            </button>

                                            {isDeductionsOverDeposit && (
                                                <div style={{ color: '#dc2626', fontSize: '0.8125rem' }}>
                                                    ⚠️ Сумма удержаний ({totalDeductions.toLocaleString('ru-RU')} ₽) превышает залог.
                                                    Будет применено полное удержание (0 ₽ к возврату).
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <div className={styles.refundSummary}>
                                        <span>Итого к перечислению гостю:</span>
                                        <span style={{ color: rawRefund > 0 ? '#166534' : '#dc2626', fontSize: '1.2rem' }}>
                                            {rawRefund.toLocaleString('ru-RU')} ₽
                                            {rawRefund === 0 && depositAction === 'partial_refund' && (
                                                <span style={{ fontSize: '0.75rem', marginLeft: '0.5rem', fontWeight: 400 }}>
                                                    (залог полностью удержан)
                                                </span>
                                            )}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {!hasDeposit && (
                            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '0.5rem', padding: '0.75rem 1rem', fontSize: '0.875rem', color: '#64748b' }}>
                                💡 По данному договору залог не предусмотрен — выселение оформляется без удержаний.
                            </div>
                        )}

                        {/* Комментарий наймодателя */}
                        <div className={styles.section}>
                            <label className={styles.sectionTitle} style={{ fontSize: '0.9375rem' }}>
                                Комментарий или напутствие для гостя (по желанию):
                            </label>
                            <textarea
                                className={styles.textarea}
                                placeholder="Спасибо за аккуратность и бережное отношение к квартире! Будем рады видеть вас снова."
                                value={hostComment}
                                onChange={(e) => setHostComment(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className={styles.modalFooter}>
                        <button type="button" onClick={onClose} className={styles.cancelBtn} disabled={submitting}>
                            Отмена
                        </button>
                        <button
                            type="submit"
                            className={styles.confirmBtn}
                            disabled={submitting || isDeductionsOverDeposit || hasEmptyReasons}
                        >
                            {submitting
                                ? 'Завершение...'
                                : `✓ Подтвердить выселение (${rawRefund.toLocaleString('ru-RU')} ₽)`}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
