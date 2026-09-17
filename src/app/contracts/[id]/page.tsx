'use client';

import React, { Suspense, use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ContractsService } from '@/shared/lib/contractsService';
import { CONTRACT_STATUS_LABELS, type IContract } from '@/shared/types/contract';
import { ContractDocumentView } from '@/widgets/Contract/ContractDocumentView';
import { ContractSignModal } from '@/widgets/Contract/ContractSignModal';
import { ContractCancelModal } from '@/widgets/Contract/ContractCancelModal';
import styles from './styles.module.scss';

function GuestContractContent({ id }: { id: string }) {
    const searchParams = useSearchParams();
    const token = searchParams.get('token') || undefined;

    const [contract, setContract] = useState<IContract | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [isSignModalOpen, setIsSignModalOpen] = useState<boolean>(false);
    const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false);
    const [cancelActionType, setCancelActionType] = useState<'decline' | 'cancel_move_in'>('decline');
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await ContractsService.getById(id, token);
            setContract(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить данные договора');
        } finally {
            setLoading(false);
        }
    }, [id, token]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const handlePrint = () => {
        window.print();
    };

    if (loading) {
        return (
            <div className={styles.pageContainer}>
                <div className={styles.loadingBox}>
                    <div className={styles.spinner} />
                    <span>Загрузка данных договора найма...</span>
                </div>
            </div>
        );
    }

    if (error || !contract) {
        const backLink = token ? `/invitations/${token}` : '/bookings';
        return (
            <div className={styles.pageContainer}>
                <Link href={backLink} className={styles.backLink}>
                    ← Вернуться назад
                </Link>
                <div className={styles.alertDeclined}>
                    <span>{error || 'Договор не найден или у вас нет прав на его просмотр.'}</span>
                </div>
            </div>
        );
    }

    const backUrl = token
        ? `/invitations/${token}`
        : contract.invitationId
        ? `/invitations/${contract.invitationId}`
        : '/bookings';

    const isPendingSignatures = contract.status === 'pending_signatures' || contract.status === 'signed_by_host';
    const isDraft = contract.status === 'draft';
    const isFullySigned = contract.status === 'fully_signed';
    const isActive = contract.status === 'active';
    const isCompleted = contract.status === 'completed';
    const isDeclined = contract.status === 'declined';
    const isCancelled = contract.status === 'cancelled';
    const isTerminated = contract.status === 'terminated';

    let badgeClass = styles.statusPendingSignatures;
    if (contract.status === 'draft') badgeClass = styles.statusDraft;
    else if (contract.status === 'generated') badgeClass = styles.statusGenerated;
    else if (isFullySigned || isActive) badgeClass = styles.statusSigned;
    else if (isCompleted) badgeClass = styles.statusDraft;
    else if (isDeclined || isCancelled || isTerminated) badgeClass = styles.statusDeclined;

    const canSign = (contract.status === 'pending_signatures' || contract.status === 'signed_by_host') && !contract.tenantSignature;
    const canDecline = contract.status === 'pending_signatures' || contract.status === 'signed_by_host' || contract.status === 'signed_by_tenant' || contract.status === 'generated';
    const canCancelMoveIn = contract.status === 'fully_signed';

    const utilitiesLabel = contract.utilitiesPolicy === 'included'
        ? 'Включены в стоимость'
        : contract.utilitiesPolicy === 'meters'
        ? 'По приборам учёта (счётчикам)'
        : `Фиксированно: ${contract.utilitiesFixedAmount ? contract.utilitiesFixedAmount.toLocaleString('ru-RU') : '0'} ₽/мес.`;

    const datesSummary = contract.startDate && contract.endDate
        ? `${new Date(contract.startDate).toLocaleDateString('ru-RU')} — ${new Date(contract.endDate).toLocaleDateString('ru-RU')}`
        : 'По согласованию';

    return (
        <div className={styles.pageContainer}>
            {/* Верхняя панель управления и быстрая сводка (скрывается при печати) */}
            <div className={styles.topBar}>
                <Link href={backUrl} className={styles.backLink}>
                    ← {token ? 'К карточке приглашения' : 'К списку бронирований'}
                </Link>

                <div className={styles.headerRow}>
                    <div className={styles.titleBlock}>
                        <h1 className={styles.title}>
                            {contract.contractNumber ? `Договор ${contract.contractNumber}` : 'Договор найма жилого помещения'}
                        </h1>
                        <span className={`${styles.statusBadge} ${badgeClass}`}>
                            {CONTRACT_STATUS_LABELS[contract.status] || contract.status}
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={handlePrint}
                        className={styles.secondaryBtn}
                        title="Распечатать или сохранить в PDF"
                    >
                        Печать / PDF
                    </button>
                </div>

                {/* Сводная карточка ключевых параметров */}
                <div className={styles.summaryCard}>
                    <h3 className={styles.summaryTitle}>Ключевые условия договора</h3>
                    <div className={styles.summaryGrid}>
                        <div className={styles.summaryItem}>
                            <span className={styles.summaryLabel}>Наймодатель</span>
                            <span className={styles.summaryValue}>{contract.hostData?.fullName || 'Владелец помещения'}</span>
                            <span className={styles.summarySub}>{contract.hostData?.phone || contract.hostData?.email}</span>
                        </div>
                        <div className={styles.summaryItem}>
                            <span className={styles.summaryLabel}>Жилое помещение</span>
                            <span className={styles.summaryValue}>{contract.propertyData?.title || 'Помещение'}</span>
                            <span className={styles.summarySub}>{contract.propertyData?.city ? `${contract.propertyData.city}, ` : ''}{contract.propertyData?.address}</span>
                        </div>
                        <div className={styles.summaryItem}>
                            <span className={styles.summaryLabel}>Сроки найма</span>
                            <span className={styles.summaryValue}>{datesSummary}</span>
                            <span className={styles.summarySub}>Заезд с {contract.checkInTime || '14:00'}, выезд до {contract.checkOutTime || '12:00'}</span>
                        </div>
                        <div className={styles.summaryItem}>
                            <span className={styles.summaryLabel}>Плата за наем</span>
                            <span className={styles.summaryValue}>{contract.price ? `${contract.price.toLocaleString('ru-RU')} ₽ / мес.` : '0 ₽'}</span>
                            <span className={styles.summarySub}>Оплата до {contract.paymentDay || 5}-го числа каждого месяца</span>
                        </div>
                        <div className={styles.summaryItem}>
                            <span className={styles.summaryLabel}>Обеспечительный платёж</span>
                            <span className={styles.summaryValue}>{contract.deposit > 0 ? `${contract.deposit.toLocaleString('ru-RU')} ₽` : 'Без залога'}</span>
                            <span className={styles.summarySub}>Возврат в течение {contract.depositReturnDays || 3} раб. дней после выезда</span>
                        </div>
                        <div className={styles.summaryItem}>
                            <span className={styles.summaryLabel}>Коммунальные услуги</span>
                            <span className={styles.summaryValue}>{utilitiesLabel}</span>
                        </div>
                    </div>
                </div>

                {/* Информационные баннеры по статусам */}
                {isDraft && (
                    <div className={styles.alertDraft}>
                        Наймодатель настраивает параметры договора. Документ станет доступен для подписания после завершения оформления владельцем.
                    </div>
                )}

                {isFullySigned && (
                    <div className={styles.alertSigned}>
                        ✓ Договор успешно подписан обеими сторонами. Документ обладает полной юридической силой в соответствии со ст. 6 Федерального закона № 63-ФЗ «Об электронной подписи».
                    </div>
                )}

                {isActive && (
                    <div className={styles.alertSigned}>
                        ✓ Договор найма действует. Заселение подтверждено, период проживания открыт.
                    </div>
                )}

                {(isFullySigned || isActive) && (
                    <div
                        className={styles.alertSigned}
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '1rem',
                        }}
                    >
                        <div>
                            <strong>📦 Дистанционное онлайн-заселение:</strong>
                            <div style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
                                Изучите маршрут, правила дома, Wi-Fi и получите коды доступа в день заезда.
                            </div>
                        </div>
                        <Link
                            href={`/checkin/${contract.id}${token ? `?token=${encodeURIComponent(token)}` : ''}`}
                            className={styles.primaryBtn}
                            style={{ margin: 0, textDecoration: 'none' }}
                        >
                            🔑 Инструкции и коды заселения
                        </Link>
                    </div>
                )}

                {(isActive || Boolean(contract.checkoutData)) && (
                    <div
                        className={styles.alertSigned}
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '1rem',
                            background: '#eff6ff',
                            borderColor: '#bfdbfe',
                            color: '#1e40af',
                        }}
                    >
                        <div>
                            <strong>🚪 Онлайн-выселение и сдача жилья:</strong>
                            <div style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
                                {contract.checkoutData
                                    ? `Отчет о выселении отправлен (${new Date(contract.checkoutData.submittedAt).toLocaleDateString('ru-RU')})`
                                    : 'Зафиксируйте состояние жилья, показания счетчиков и сдайте ключи без встречи с владельцем.'}
                            </div>
                        </div>
                        <Link
                            href={`/checkout/${contract.id}${token ? `?token=${encodeURIComponent(token)}` : ''}`}
                            className={styles.primaryBtn}
                            style={{ margin: 0, textDecoration: 'none', background: '#2563eb' }}
                        >
                            {contract.checkoutData ? '📋 Посмотреть отчет о выселении' : '🔑 Оформить выселение'}
                        </Link>
                    </div>
                )}

                {isCompleted && (
                    <div className={styles.alertDraft} style={{ background: '#f8fafc', borderColor: '#cbd5e1', color: '#334155' }}>
                        🏁 Договор найма успешно завершён. Все обязательства сторон признаны исполненными в полном объеме.
                    </div>
                )}

                {isTerminated && (
                    <div className={styles.alertDeclined}>
                        <strong>Договор найма досрочно расторгнут.</strong>{' '}
                        {contract.terminationData?.reason && `Причина: ${contract.terminationData.reason}`}
                    </div>
                )}

                {contract.cancellationData && (
                    <div className={styles.alertDeclined}>
                        <strong>
                            {contract.status === 'declined' ? 'Отказ от подписания договора' : 'Заселение отменено'}:
                        </strong>{' '}
                        {contract.cancellationData.reason}
                        {contract.cancellationData.comment && ` (${contract.cancellationData.comment})`}
                    </div>
                )}

                {/* Панель действий для нанимателя */}
                {(canSign || canDecline || canCancelMoveIn) && (
                    <div className={styles.actionsToolbar}>
                        {canSign && (
                            <button
                                type="button"
                                onClick={() => setIsSignModalOpen(true)}
                                className={styles.primaryBtn}
                            >
                                Подписать договор простой электронной подписью (ПЭП) →
                            </button>
                        )}

                        {canDecline && (
                            <button
                                type="button"
                                onClick={() => {
                                    setCancelActionType('decline');
                                    setIsCancelModalOpen(true);
                                }}
                                className={styles.dangerBtn}
                            >
                                Отказаться от подписания
                            </button>
                        )}

                        {canCancelMoveIn && (
                            <button
                                type="button"
                                onClick={() => {
                                    setCancelActionType('cancel_move_in');
                                    setIsCancelModalOpen(true);
                                }}
                                className={styles.dangerBtn}
                            >
                                Отменить заселение
                            </button>
                        )}
                    </div>
                )}

                {successMessage && (
                    <div className={styles.alertSigned}>
                        {successMessage}
                    </div>
                )}
            </div>

            {/* Официальный юридический бланк договора найма */}
            <ContractDocumentView contract={contract} />

            {/* Модальное окно подписания договора для нанимателя */}
            {contract && (
                <ContractSignModal
                    isOpen={isSignModalOpen}
                    onClose={() => setIsSignModalOpen(false)}
                    contract={contract}
                    role="tenant"
                    token={token}
                    onSuccess={(updated) => {
                        setContract(updated);
                        setSuccessMessage('Договор успешно подписан вашей простой электронной подписью (ПЭП)!');
                    }}
                />
            )}

            {/* Модальное окно отказа от подписания / отмены заселения */}
            {contract && (
                <ContractCancelModal
                    isOpen={isCancelModalOpen}
                    onClose={() => setIsCancelModalOpen(false)}
                    contract={contract}
                    actionType={cancelActionType}
                    role="tenant"
                    token={token}
                    onSuccess={(updated) => {
                        setContract(updated);
                        setIsCancelModalOpen(false);
                        setSuccessMessage(
                            cancelActionType === 'decline'
                                ? 'Отказ от заключения договора зафиксирован в системе.'
                                : 'Заселение успешно отменено. Цифровые ключи аннулированы.'
                        );
                    }}
                />
            )}
        </div>
    );
}

export default function GuestContractDetailPage(props: {
    params: Promise<{ id: string }>;
}) {
    const params = use(props.params);
    const id = params.id;

    return (
        <Suspense
            fallback={
                <div className={styles.pageContainer}>
                    <div className={styles.loadingBox}>
                        <div className={styles.spinner} />
                        <span>Загрузка...</span>
                    </div>
                </div>
            }
        >
            <GuestContractContent id={id} />
        </Suspense>
    );
}
