'use client';

import React, { useState } from 'react';
import type { IContract, IDepositDeduction, DepositAction } from '@/shared/types/contract';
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

    if (!isOpen || !checkout) return null;

    const depositAmount = contract.deposit || 0;
    const totalDeductions = deductions.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
    const calculatedRefund = depositAction === 'full_refund'
        ? depositAmount
        : Math.max(0, depositAmount - totalDeductions);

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
        setSubmitting(true);
        setError(null);

        try {
            const res = await CheckoutService.confirmCheckout(contract.id, {
                depositAction,
                depositRefundAmount: calculatedRefund,
                depositDeductions: depositAction === 'full_refund' ? [] : deductions.filter((d) => d.amount > 0),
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

    // Все фото при заезде и выезде
    const checkinPhotos = (inspection?.roomsPhotos || []).flatMap((r) => r.photoUrls || []);
    const checkoutPhotos = (checkout.roomsPhotos || []).flatMap((r) => r.photoUrls || []);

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

                        {/* 2. Сопоставление состояния объекта */}
                        <div className={styles.section}>
                            <h3 className={styles.sectionTitle}>
                                <span>📸</span>
                                <span>Сравнение состояния жилья (Заезд vs Выезд)</span>
                            </h3>

                            <div className={styles.comparisonGrid}>
                                <div className={styles.comparisonCol}>
                                    <span className={styles.colHeader}>При заезде ({checkinPhotos.length} фото)</span>
                                    {checkinPhotos.length > 0 ? (
                                        <div className={styles.photoGrid}>
                                            {checkinPhotos.slice(0, 6).map((url, i) => (
                                                <div key={i} className={styles.thumb}>
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={url} alt={`Заезд фото ${i + 1}`} />
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <span style={{ fontSize: '0.8125rem', color: '#94a3b8' }}>Нет фото заезда</span>
                                    )}
                                </div>

                                <div className={styles.comparisonCol}>
                                    <span className={styles.colHeader}>При выезде ({checkoutPhotos.length} фото)</span>
                                    {checkoutPhotos.length > 0 ? (
                                        <div className={styles.photoGrid}>
                                            {checkoutPhotos.slice(0, 6).map((url, i) => (
                                                <div key={i} className={styles.thumb}>
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={url} alt={`Выезд фото ${i + 1}`} />
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <span style={{ fontSize: '0.8125rem', color: '#94a3b8' }}>Нет фото выезда</span>
                                    )}
                                </div>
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
                                        <td>
                                            {inspection?.metersData?.electricity && checkout.metersData?.electricity
                                                ? `${(Number(checkout.metersData.electricity) - Number(inspection.metersData.electricity)).toFixed(1)} кВт·ч`
                                                : '—'}
                                        </td>
                                    </tr>
                                    <tr>
                                        <td>Холодная вода (м³)</td>
                                        <td>{inspection?.metersData?.waterCold || '—'}</td>
                                        <td>{checkout.metersData?.waterCold || '—'}</td>
                                        <td>
                                            {inspection?.metersData?.waterCold && checkout.metersData?.waterCold
                                                ? `${(Number(checkout.metersData.waterCold) - Number(inspection.metersData.waterCold)).toFixed(2)} м³`
                                                : '—'}
                                        </td>
                                    </tr>
                                    <tr>
                                        <td>Горячая вода (м³)</td>
                                        <td>{inspection?.metersData?.waterHot || '—'}</td>
                                        <td>{checkout.metersData?.waterHot || '—'}</td>
                                        <td>
                                            {inspection?.metersData?.waterHot && checkout.metersData?.waterHot
                                                ? `${(Number(checkout.metersData.waterHot) - Number(inspection.metersData.waterHot)).toFixed(2)} м³`
                                                : '—'}
                                        </td>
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
                                            onChange={() => setDepositAction('full_refund')}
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
                                                    placeholder="Причина удержания (например: коммунальные услуги)"
                                                    value={ded.reason}
                                                    onChange={(e) => handleUpdateDeduction(idx, { reason: e.target.value })}
                                                />
                                                <input
                                                    type="number"
                                                    placeholder="Сумма, ₽"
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
                                    </div>
                                )}

                                <div className={styles.refundSummary}>
                                    <span>Итого к перечислению гостю:</span>
                                    <span style={{ color: '#166534', fontSize: '1.2rem' }}>
                                        {calculatedRefund.toLocaleString('ru-RU')} ₽
                                    </span>
                                </div>
                            </div>
                        </div>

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
                        <button type="submit" className={styles.confirmBtn} disabled={submitting}>
                            {submitting ? 'Завершение...' : `✓ Подтвердить выселение (${calculatedRefund.toLocaleString('ru-RU')} ₽)`}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
