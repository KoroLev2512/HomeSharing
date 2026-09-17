'use client';

import React, { useState, useEffect, useCallback } from 'react';
import type { IContract } from '@/shared/types/contract';
import { ContractsService } from '@/shared/lib/contractsService';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import styles from './ContractSignModal.module.scss';

export interface ContractSignModalProps {
    isOpen: boolean;
    onClose: () => void;
    contract: IContract;
    role: 'host' | 'tenant';
    token?: string;
    onSuccess: (updatedContract: IContract) => void;
}

export const ContractSignModal: React.FC<ContractSignModalProps> = ({
    isOpen,
    onClose,
    contract,
    role,
    token,
    onSuccess,
}) => {
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    const [code, setCode] = useState('');
    const [targetEmail, setTargetEmail] = useState<string>('');
    const [otpSent, setOtpSent] = useState(false);
    const [sendingOtp, setSendingOtp] = useState(false);
    const [countdown, setCountdown] = useState(0);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const isHost = role === 'host';
    const email = isHost ? contract.hostData?.email : (contract.tenantData?.email || contract.tenantEmail);

    const handleSendOtp = useCallback(async () => {
        setSendingOtp(true);
        setError(null);
        try {
            const res = await ContractsService.sendSigningOtp(contract.id, role, token);
            setTargetEmail(res.email);
            setOtpSent(true);
            setCountdown(60);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось отправить проверочный код');
        } finally {
            setSendingOtp(false);
        }
    }, [contract.id, role, token]);

    // При открытии модального окна автоматически запрашиваем проверочный код
    useEffect(() => {
        if (isOpen) {
            setAcceptedTerms(false);
            setCode('');
            setError(null);
            if (!otpSent) {
                void handleSendOtp();
            }
        }
    }, [isOpen, otpSent, handleSendOtp]);

    // Таймер обратного отсчета для повторной отправки
    useEffect(() => {
        if (countdown <= 0) return;
        const timer = setInterval(() => {
            setCountdown((prev) => prev - 1);
        }, 1000);
        return () => clearInterval(timer);
    }, [countdown]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!acceptedTerms) {
            setError('Необходимо подтвердить согласие с условиями договора');
            return;
        }
        if (code.length < 6) {
            setError('Введите полный 6-значный код подтверждения');
            return;
        }

        setSubmitting(true);
        setError(null);

        try {
            const updated = await ContractsService.sign(contract.id, role, code, token);
            onSuccess(updated);
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка при подписании договора');
        } finally {
            setSubmitting(false);
        }
    };

    const isDev = process.env.NODE_ENV !== 'production';

    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
                <div className={styles.modalHeader}>
                    <div className={styles.titleArea}>
                        <h2 className={styles.modalTitle}>
                            Подписание договора (ПЭП)
                        </h2>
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
                        {/* Юридическая информация по 63-ФЗ */}
                        <div className={styles.legalNotice}>
                            <strong>Юридическая сила:</strong> В соответствии со ст. 6 Федерального закона от 06.04.2011 № 63-ФЗ «Об электронной подписи» документ, подписанный простой электронной подписью (ПЭП), признается равнозначным документу на бумажном носителе, подписанному собственноручной подписью.
                        </div>

                        {/* Чекбокс согласия */}
                        <label className={styles.consentBlock} htmlFor="accept-pep-terms">
                            <input
                                type="checkbox"
                                id="accept-pep-terms"
                                checked={acceptedTerms}
                                onChange={(e) => setAcceptedTerms(e.target.checked)}
                                className={styles.consentCheckbox}
                            />
                            <span className={styles.consentLabel}>
                                Я ознакомлен(а) со всеми условиями договора, описью имущества и правилами проживания. Подтверждаю согласие заключить договор найма и признаю простую электронную подпись равнозначной собственноручной.
                            </span>
                        </label>

                        {/* Блок ввода OTP */}
                        <div className={styles.otpSection}>
                            <p className={styles.otpInstruction}>
                                Код подтверждения отправлен на email:{' '}
                                <strong>{targetEmail || email || 'ваш адрес электронной почты'}</strong>
                            </p>

                            <div className={styles.otpInputWrapper}>
                                <InputOTP
                                    maxLength={6}
                                    value={code}
                                    onChange={(val) => {
                                        setCode(val);
                                        if (error) setError(null);
                                    }}
                                    disabled={submitting}
                                    autoFocus
                                    hasError={Boolean(error)}
                                >
                                    <InputOTPGroup>
                                        <InputOTPSlot index={0} />
                                        <InputOTPSlot index={1} />
                                        <InputOTPSlot index={2} />
                                        <InputOTPSlot index={3} />
                                        <InputOTPSlot index={4} />
                                        <InputOTPSlot index={5} />
                                    </InputOTPGroup>
                                </InputOTP>
                            </div>

                            <div className={styles.otpActions}>
                                {countdown > 0 ? (
                                    <span className={styles.countdownText}>
                                        Запросить код повторно можно через {countdown} сек.
                                    </span>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => void handleSendOtp()}
                                        disabled={sendingOtp || submitting}
                                        className={styles.resendBtn}
                                    >
                                        {sendingOtp ? 'Отправка...' : 'Отправить код повторно'}
                                    </button>
                                )}

                                {isDev && (
                                    <button
                                        type="button"
                                        onClick={() => setCode('123456')}
                                        className={styles.devQuickFillBtn}
                                        title="Быстрый ввод тестового кода в режиме разработки"
                                    >
                                        Тестовый код: 123456
                                    </button>
                                )}
                            </div>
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
                            Отмена
                        </button>
                        <button
                            type="submit"
                            disabled={!acceptedTerms || code.length < 6 || submitting}
                            className={styles.submitBtn}
                        >
                            {submitting ? 'Подписание...' : 'Подтвердить и подписать (ПЭП)'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
