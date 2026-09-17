'use client';

import React, { useState } from 'react';
import type { IContract } from '@/shared/types/contract';
import { ContractsService } from '@/shared/lib/contractsService';
import styles from './ContractCompleteModal.module.scss';

export interface ContractCompleteModalProps {
    isOpen: boolean;
    onClose: () => void;
    contract: IContract;
    onSuccess: (updatedContract: IContract) => void;
}

export const ContractCompleteModal: React.FC<ContractCompleteModalProps> = ({
    isOpen,
    onClose,
    contract,
    onSuccess,
}) => {
    const [returnDepositConfirmed, setReturnDepositConfirmed] = useState<boolean>(true);
    const [note, setNote] = useState<string>('');
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);

        try {
            const updated = await ContractsService.complete(
                contract.id,
                returnDepositConfirmed,
                note
            );
            onSuccess(updated);
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка при завершении договора найма');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
                <div className={styles.modalHeader}>
                    <div>
                        <h2 className={styles.modalTitle}>Завершение найма жилого помещения</h2>
                        <p className={styles.modalSubtitle}>
                            {contract.contractNumber ? `Договор ${contract.contractNumber}` : 'Договор найма'} — {contract.propertyData?.title}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className={styles.closeBtn}
                        aria-label="Закрыть"
                    >
                        &times;
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className={styles.body}>
                        <div className={styles.infoBox}>
                            Подтвердите выезд нанимателя <strong>{contract.tenantData?.fullName || contract.tenantEmail}</strong> и завершение срока действия договора найма.
                        </div>

                        {contract.deposit > 0 && (
                            <label className={styles.checkboxLabel}>
                                <input
                                    type="checkbox"
                                    checked={returnDepositConfirmed}
                                    onChange={(e) => setReturnDepositConfirmed(e.target.checked)}
                                />
                                <span>
                                    Обеспечительный платёж (залог в размере {contract.deposit.toLocaleString('ru-RU')} ₽) возвращен нанимателю / взаиморасчеты произведены в полном объеме
                                </span>
                            </label>
                        )}

                        <div className={styles.fieldGroup}>
                            <label htmlFor="complete-note" className={styles.fieldLabel}>
                                Примечания по состоянию помещения и передаче ключей:
                            </label>
                            <textarea
                                id="complete-note"
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="Помещение сдано в надлежащем состоянии, претензий нет..."
                                className={styles.textarea}
                                rows={3}
                            />
                        </div>

                        <div style={{ fontSize: '0.8125rem', color: '#64748b', lineHeight: 1.4 }}>
                            ⓘ При закрытии договора временные цифровые ключи доступа арендатора к умным замкам будут автоматически аннулированы.
                        </div>

                        {error && (
                            <div className={styles.errorBanner}>
                                {error}
                            </div>
                        )}
                    </div>

                    <div className={styles.modalFooter}>
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className={styles.cancelBtn}
                        >
                            Отмена
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className={styles.submitBtn}
                        >
                            {submitting ? 'Завершение...' : 'Подтвердить завершение найма'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
