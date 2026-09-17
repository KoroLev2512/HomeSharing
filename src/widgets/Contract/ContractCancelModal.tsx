'use client';

import React, { useState } from 'react';
import type { IContract } from '@/shared/types/contract';
import { ContractsService } from '@/shared/lib/contractsService';
import styles from './ContractCancelModal.module.scss';

export interface ContractCancelModalProps {
    isOpen: boolean;
    onClose: () => void;
    contract: IContract;
    actionType: 'decline' | 'cancel_move_in';
    role: 'host' | 'tenant';
    token?: string;
    onSuccess: (updatedContract: IContract) => void;
}

const DECLINE_REASONS = [
    'Не подошли условия проживания или договора',
    'Изменились даты поездки / планы',
    'Найдено другое жилое помещение',
    'Не согласен с размером залога или описью имущества',
    'Другая причина',
];

const CANCEL_MOVE_IN_REASONS = [
    'Форс-мажорные обстоятельства',
    'Аварийное состояние помещения или коммуникаций',
    'Отмена поездки / состояние здоровья',
    'Невозможность предоставить объект найма',
    'Другая причина',
];

export const ContractCancelModal: React.FC<ContractCancelModalProps> = ({
    isOpen,
    onClose,
    contract,
    actionType,
    role,
    token,
    onSuccess,
}) => {
    const isDecline = actionType === 'decline';
    const reasonsList = isDecline ? DECLINE_REASONS : CANCEL_MOVE_IN_REASONS;

    const [selectedReason, setSelectedReason] = useState<string>(reasonsList[0]);
    const [comment, setComment] = useState<string>('');
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    if (!isOpen) return null;

    const title = isDecline ? 'Отказ от подписания договора' : 'Отмена заселения';
    const submitBtnText = isDecline ? 'Подтвердить отказ' : 'Подтвердить отмену заселения';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedReason) {
            setError('Выберите причину');
            return;
        }

        setSubmitting(true);
        setError(null);

        try {
            let updated: IContract;
            if (isDecline) {
                updated = await ContractsService.decline(contract.id, role, selectedReason, comment, token);
            } else {
                updated = await ContractsService.cancelMoveIn(contract.id, role, selectedReason, comment, token);
            }
            onSuccess(updated);
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка при обработке запроса');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
                <div className={styles.modalHeader}>
                    <div className={styles.titleArea}>
                        <h2 className={styles.modalTitle}>{title}</h2>
                        <p className={styles.modalSubtitle}>
                            {contract.contractNumber ? `Договор ${contract.contractNumber}` : 'Договор найма жилого помещения'}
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
                    <div className={styles.modalBody}>
                        <div className={styles.warningBox}>
                            <strong>Внимание:</strong>{' '}
                            {isDecline
                                ? 'Действие необратимо. Оформление договора найма будет прекращено, а связанное предложение аннулировано.'
                                : 'Действие необратимо. Заселение будет отменено, цифровые ключи доступа аннулированы, а расчеты будут произведены согласно Разделу 7 договора найма.'}
                        </div>

                        <div className={styles.fieldGroup}>
                            <label className={styles.fieldLabel}>Причина:</label>
                            <div className={styles.reasonsList}>
                                {reasonsList.map((reason) => (
                                    <label
                                        key={reason}
                                        className={`${styles.reasonOption} ${selectedReason === reason ? styles.selected : ''}`}
                                    >
                                        <input
                                            type="radio"
                                            name="cancellationReason"
                                            value={reason}
                                            checked={selectedReason === reason}
                                            onChange={() => setSelectedReason(reason)}
                                            disabled={submitting}
                                        />
                                        <span>{reason}</span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div className={styles.fieldGroup}>
                            <label className={styles.fieldLabel} htmlFor="cancellation-comment">
                                Дополнительный комментарий (необязательно):
                            </label>
                            <textarea
                                id="cancellation-comment"
                                rows={3}
                                value={comment}
                                onChange={(e) => setComment(e.target.value)}
                                placeholder="Укажите подробности или пожелания..."
                                className={styles.textarea}
                                disabled={submitting}
                            />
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
                            className={styles.cancelBtn}
                            disabled={submitting}
                        >
                            Назад
                        </button>
                        <button
                            type="submit"
                            className={styles.dangerBtn}
                            disabled={submitting}
                        >
                            {submitting ? 'Обработка...' : submitBtnText}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
