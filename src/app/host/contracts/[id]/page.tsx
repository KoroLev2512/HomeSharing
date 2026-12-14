'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ContractsService } from '@/shared/lib/contractsService';
import { CONTRACT_STATUS_LABELS, type IContract } from '@/shared/types/contract';
import { ContractDocumentView } from '@/widgets/Contract/ContractDocumentView';
import { ContractSignModal } from '@/widgets/Contract/ContractSignModal';
import { ContractCancelModal } from '@/widgets/Contract/ContractCancelModal';
import { ContractCompleteModal } from '@/widgets/Contract/ContractCompleteModal';
import { HostCheckoutModal } from '@/widgets/Contract/HostCheckoutModal';
import { HostAccessControlWidget } from '@/widgets/Contract/HostAccessControlWidget';
import { PageLoader } from '@/shared/ui/PageLoader';
import styles from './styles.module.scss';

export default function HostContractDetailPage(props: {
    params: Promise<{ id: string }>;
}) {
    const params = use(props.params);
    const id = params.id;

    const [contract, setContract] = useState<IContract | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [actionLoading, setActionLoading] = useState<boolean>(false);
    const [isSignModalOpen, setIsSignModalOpen] = useState<boolean>(false);
    const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false);
    const [isCompleteModalOpen, setIsCompleteModalOpen] = useState<boolean>(false);
    const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState<boolean>(false);
    const [cancelActionType, setCancelActionType] = useState<'decline' | 'cancel_move_in'>('decline');
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await ContractsService.getById(id);
            setContract(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить данные договора');
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const handlePrint = () => {
        window.print();
    };

    const handleGenerate = async () => {
        if (!contract) return;
        setActionLoading(true);
        setError(null);
        setSuccessMessage(null);
        try {
            const updated = await ContractsService.generate(contract.id);
            setContract(updated);
            setSuccessMessage('Договор сформирован и проверен. Теперь его можно направить нанимателю.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось сформировать договор');
        } finally {
            setActionLoading(false);
        }
    };

    const handleSendForSigning = async () => {
        if (!contract) return;
        const confirmed = window.confirm(
            `Отправить договор ${contract.contractNumber} на подписание нанимателю (${contract.tenantEmail})?`
        );
        if (!confirmed) return;

        setActionLoading(true);
        setError(null);
        setSuccessMessage(null);
        try {
            const updated = await ContractsService.sendForSigning(contract.id);
            setContract(updated);
            setSuccessMessage(`Договор направлен на подписание нанимателю. Уведомление отправлено на ${contract.tenantEmail}.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось отправить договор на подписание');
        } finally {
            setActionLoading(false);
        }
    };

    const handleActivate = async () => {
        if (!contract) return;
        setActionLoading(true);
        setError(null);
        setSuccessMessage(null);
        try {
            const updated = await ContractsService.activate(contract.id);
            setContract(updated);
            setSuccessMessage('Заселение подтверждено. Договор перешёл в статус «Действует».');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось активировать договор');
        } finally {
            setActionLoading(false);
        }
    };

    const handleTerminate = async () => {
        if (!contract) return;
        const reason = window.prompt('Укажите причину досрочного расторжения договора:');
        if (!reason || !reason.trim()) return;

        setActionLoading(true);
        setError(null);
        setSuccessMessage(null);
        try {
            const updated = await ContractsService.terminate(contract.id, 'host', reason.trim());
            setContract(updated);
            setSuccessMessage('Договор досрочно расторгнут. Цифровые ключи аннулированы.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось расторгнуть договор');
        } finally {
            setActionLoading(false);
        }
    };

    if (loading) {
        return (
            <div className={styles.pageContainer}>
                <PageLoader label="Загрузка данных договора..." />
            </div>
        );
    }

    if (error && !contract) {
        return (
            <div className={styles.pageContainer}>
                <div className={styles.emptyCard}>
                    <p className={styles.emptyText}>{error}</p>
                    <Link href="/host/invitations" className={styles.secondaryBtn}>
                        К списку приглашений
                    </Link>
                </div>
            </div>
        );
    }

    if (!contract) {
        return (
            <div className={styles.pageContainer}>
                <div className={styles.emptyCard}>
                    <p className={styles.emptyText}>Договор не найден или у вас нет прав на его просмотр.</p>
                    <Link href="/host/invitations" className={styles.secondaryBtn}>
                        К списку приглашений
                    </Link>
                </div>
            </div>
        );
    }

    const backUrl = contract.invitationId
        ? `/host/invitations/${contract.invitationId}`
        : '/host/invitations';

    const canEdit = contract.status === 'draft' || contract.status === 'generated';
    const canGenerate = contract.status === 'draft';
    const canSend = contract.status === 'draft' || contract.status === 'generated';
    const canSign = (contract.status === 'pending_signatures' || contract.status === 'signed_by_tenant' || contract.status === 'generated') && !contract.hostSignature;
    const canDecline = contract.status === 'generated' || contract.status === 'pending_signatures' || contract.status === 'signed_by_tenant' || contract.status === 'signed_by_host';
    const canCancelMoveIn = contract.status === 'fully_signed';
    const canActivate = contract.status === 'fully_signed';
    const canComplete = contract.status === 'active';
    const canTerminate = contract.status === 'active';

    let badgeClass = styles.statusDraft;
    if (contract.status === 'generated') badgeClass = styles.statusGenerated;
    else if (contract.status === 'pending_signatures') badgeClass = styles.statusSent;
    else if (contract.status === 'fully_signed' || contract.status === 'signed_by_host' || contract.status === 'signed_by_tenant' || contract.status === 'active') badgeClass = styles.statusSigned;
    else if (contract.status === 'completed') badgeClass = styles.statusDraft;
    else if (contract.status === 'declined' || contract.status === 'cancelled' || contract.status === 'terminated') badgeClass = styles.statusDeclined;

    const inspectionPhotosCount = contract.inspectionData
        ? (contract.inspectionData.roomsPhotos || []).reduce((s, r) => s + (r.photoUrls?.length || 0), 0) +
          (contract.inspectionData.defects || []).reduce((s, d) => s + (d.photoUrls?.length || 0), 0) +
          (contract.inspectionData.metersData?.photoUrls?.length || 0)
        : 0;

    const checkoutPhotosCount = contract.checkoutData
        ? (contract.checkoutData.roomsPhotos || []).reduce((s, r) => s + (r.photoUrls?.length || 0), 0) +
          (contract.checkoutData.metersData?.photoUrls?.length || 0)
        : 0;

    return (
        <div className={styles.pageContainer}>
            {/* Панель управления и действий (скрывается при печати) */}
            <div className={styles.topBar}>
                <div className={styles.headerRow}>
                    <div className={styles.titleBlock}>
                        <h1 className={styles.title}>
                            {contract.contractNumber ? `Договор ${contract.contractNumber}` : 'Договор найма'}
                        </h1>
                        <span className={`${styles.statusBadge} ${badgeClass}`}>
                            {CONTRACT_STATUS_LABELS[contract.status] || contract.status}
                        </span>
                    </div>

                    <div className={styles.headerActions}>
                        <Link href={backUrl} className={styles.secondaryBtn}>
                            К приглашению
                        </Link>
                        <button
                            type="button"
                            onClick={handlePrint}
                            className={styles.secondaryBtn}
                            title="Распечатать или сохранить в PDF"
                        >
                            Печать / PDF
                        </button>
                    </div>
                </div>

                <div className={styles.actionsToolbar}>
                    {canEdit && contract.invitationId && (
                        <Link
                            href={`/host/contracts/new?invitationId=${contract.invitationId}`}
                            className={styles.secondaryBtn}
                        >
                            Редактировать параметры
                        </Link>
                    )}

                    {canGenerate && (
                        <button
                            type="button"
                            onClick={handleGenerate}
                            disabled={actionLoading}
                            className={styles.secondaryBtn}
                        >
                            {actionLoading ? 'Формирование...' : 'Сформировать договор'}
                        </button>
                    )}

                    {canSend && (
                        <button
                            type="button"
                            onClick={handleSendForSigning}
                            disabled={actionLoading}
                            className={styles.secondaryBtn}
                        >
                            {actionLoading ? 'Отправка...' : 'Отправить на подписание'}
                        </button>
                    )}

                    {canSign && (
                        <button
                            type="button"
                            onClick={() => setIsSignModalOpen(true)}
                            className={styles.primaryBtn}
                        >
                            Подписать договор (ПЭП)
                        </button>
                    )}

                    {canActivate && (
                        <button
                            type="button"
                            onClick={handleActivate}
                            disabled={actionLoading}
                            className={styles.primaryBtn}
                        >
                            {actionLoading ? 'Активация...' : 'Подтвердить заселение'}
                        </button>
                    )}

                    {contract.status === 'active' && contract.checkoutData?.status === 'submitted' && (
                        <button
                            type="button"
                            onClick={() => setIsCheckoutModalOpen(true)}
                            disabled={actionLoading}
                            className={styles.primaryBtn}
                        >
                            Проверить выселение гостя
                        </button>
                    )}

                    {canComplete && (
                        <button
                            type="button"
                            onClick={() => setIsCompleteModalOpen(true)}
                            disabled={actionLoading}
                            className={styles.secondaryBtn}
                        >
                            Завершить наем
                        </button>
                    )}

                    {canTerminate && (
                        <button
                            type="button"
                            onClick={handleTerminate}
                            disabled={actionLoading}
                            className={styles.dangerBtn}
                        >
                            Досрочно расторгнуть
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
                            Отозвать предложение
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

                {contract.arrivalData && (
                    <div className={styles.stageCard}>
                        <div className={styles.stageCardHeader}>
                            <span className={styles.stageCardTitle}>Гость подтвердил прибытие по адресу</span>
                            <span className={styles.stageCardDate}>
                                {new Date(contract.arrivalData.arrivedAt).toLocaleString('ru-RU')}
                            </span>
                        </div>
                        {contract.arrivalData.note && (
                            <div className={styles.stageCardText}>
                                Сообщение от нанимателя: «{contract.arrivalData.note}»
                            </div>
                        )}
                        {contract.arrivalData.coordinates && (
                            <div className={styles.stageCardMuted}>
                                Геопозиция: {contract.arrivalData.coordinates.latitude.toFixed(5)},{' '}
                                {contract.arrivalData.coordinates.longitude.toFixed(5)}
                                {contract.arrivalData.coordinates.accuracy
                                    ? ` (±${Math.round(contract.arrivalData.coordinates.accuracy)} м)`
                                    : ''}
                            </div>
                        )}
                    </div>
                )}

                {contract.inspectionData && (
                    <div className={styles.stageCard}>
                        <div className={styles.stageCardHeader}>
                            <span className={styles.stageCardTitle}>Акт фотофиксации при заезде</span>
                            <span className={styles.stageCardDate}>
                                {new Date(contract.inspectionData.inspectedAt).toLocaleString('ru-RU')}
                            </span>
                        </div>

                        <div className={styles.stageMetaRow}>
                            <div>
                                <strong>Фотоматериалов:</strong> {inspectionPhotosCount} фото
                            </div>
                            <div>
                                <strong>Замечания:</strong>{' '}
                                {contract.inspectionData.defects?.length ? (
                                    <span className={styles.toneDanger}>
                                        {contract.inspectionData.defects.length} дефект(ов)
                                    </span>
                                ) : (
                                    <span className={styles.toneSuccess}>Замечаний нет</span>
                                )}
                            </div>
                            {contract.inspectionData.metersData && (
                                <div>
                                    <strong>Счётчики:</strong>{' '}
                                    {[
                                        contract.inspectionData.metersData.electricity && `Э/э: ${contract.inspectionData.metersData.electricity}`,
                                        contract.inspectionData.metersData.waterCold && `ХВС: ${contract.inspectionData.metersData.waterCold}`,
                                        contract.inspectionData.metersData.waterHot && `ГВС: ${contract.inspectionData.metersData.waterHot}`,
                                    ].filter(Boolean).join(', ') || 'Зафиксированы'}
                                </div>
                            )}
                        </div>

                        {contract.inspectionData.generalComment && (
                            <div className={styles.stageCardMuted}>
                                Комментарий гостя: «{contract.inspectionData.generalComment}»
                            </div>
                        )}
                    </div>
                )}

                {contract.checkoutData && (
                    <div className={`${styles.stageCard} ${contract.checkoutData.status === 'submitted' ? styles.stageCardHighlight : ''}`}>
                        <div className={styles.stageCardHeader}>
                            <span className={styles.stageCardTitle}>
                                {contract.checkoutData.status === 'submitted'
                                    ? 'Гость отправил отчёт о выселении'
                                    : 'Выселение подтверждено наймодателем'}
                            </span>
                            <span className={styles.stageCardDate}>
                                {new Date(contract.checkoutData.submittedAt).toLocaleString('ru-RU')}
                            </span>
                        </div>

                        <div className={styles.stageMetaRow}>
                            <div>
                                <strong>Ключи:</strong> {contract.checkoutData.keysReturnMethod}
                                {contract.checkoutData.keysReturnNote ? ` (${contract.checkoutData.keysReturnNote})` : ''}
                            </div>
                            <div>
                                <strong>Фото выезда:</strong> {checkoutPhotosCount} фото
                            </div>
                            {contract.checkoutData.status === 'confirmed' && (
                                <div>
                                    <strong>Возврат залога:</strong>{' '}
                                    <span className={styles.toneSuccess}>
                                        {contract.checkoutData.depositRefundAmount?.toLocaleString('ru-RU') || 0} ₽
                                    </span>
                                </div>
                            )}
                        </div>

                        {contract.checkoutData.status === 'submitted' && (
                            <div className={styles.stageCardAction}>
                                <button
                                    type="button"
                                    onClick={() => setIsCheckoutModalOpen(true)}
                                    className={styles.primaryBtn}
                                >
                                    Проверить фото, счётчики и подтвердить выселение
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {contract.status === 'active' && (
                    <div className={styles.alertSuccess}>
                        Договор найма действует. Заселение подтверждено, период проживания открыт.
                    </div>
                )}

                {contract.status === 'completed' && (
                    <div className={styles.alertNeutral}>
                        Договор найма завершён. Наниматель выехал, взаиморасчёты и возврат залога зафиксированы.
                        {contract.completionData?.note && ` Примечание: ${contract.completionData.note}`}
                    </div>
                )}

                {contract.status === 'terminated' && (
                    <div className={styles.alertError}>
                        <strong>Договор найма досрочно расторгнут.</strong>{' '}
                        {contract.terminationData?.reason && `Причина: ${contract.terminationData.reason}`}
                    </div>
                )}

                {contract.cancellationData && (
                    <div className={styles.alertError}>
                        <strong>
                            {contract.status === 'declined' ? 'Отказ от подписания договора' : 'Заселение отменено'}:
                        </strong>{' '}
                        {contract.cancellationData.reason}
                        {contract.cancellationData.comment && ` (${contract.cancellationData.comment})`}
                    </div>
                )}

                {successMessage && (
                    <div className={styles.alertSuccess}>
                        {successMessage}
                    </div>
                )}

                {error && (
                    <div className={styles.alertError}>
                        {error}
                    </div>
                )}

                {/* Управление цифровым доступом и ключами */}
                {(contract.status === 'fully_signed' || contract.status === 'active' || contract.status === 'completed') && (
                    <HostAccessControlWidget
                        contract={contract}
                        onUpdate={loadData}
                    />
                )}
            </div>

            {/* Юридический документ формата А4 */}
            <ContractDocumentView contract={contract} />

            {/* Модальное окно подписания договора простой электронной подписью */}
            {contract && (
                <ContractSignModal
                    isOpen={isSignModalOpen}
                    onClose={() => setIsSignModalOpen(false)}
                    contract={contract}
                    role="host"
                    onSuccess={(updated) => {
                        setContract(updated);
                        setSuccessMessage('Договор подписан простой электронной подписью (ПЭП).');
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
                    role="host"
                    onSuccess={(updated) => {
                        setContract(updated);
                        setIsCancelModalOpen(false);
                        setSuccessMessage(
                            cancelActionType === 'decline'
                                ? 'Предложение отозвано, отказ от подписания зафиксирован.'
                                : 'Заселение отменено. Цифровые ключи и доступы отозваны.'
                        );
                    }}
                />
            )}

            {/* Модальное окно завершения найма */}
            {contract && (
                <ContractCompleteModal
                    isOpen={isCompleteModalOpen}
                    onClose={() => setIsCompleteModalOpen(false)}
                    contract={contract}
                    onSuccess={(updated) => {
                        setContract(updated);
                        setIsCompleteModalOpen(false);
                        setSuccessMessage('Договор найма завершён. Доступы аннулированы.');
                    }}
                />
            )}

            {/* Модальное окно проверки онлайн-выселения */}
            {contract && contract.checkoutData && (
                <HostCheckoutModal
                    isOpen={isCheckoutModalOpen}
                    onClose={() => setIsCheckoutModalOpen(false)}
                    contract={contract}
                    onSuccess={(updated) => {
                        setContract(updated);
                        setIsCheckoutModalOpen(false);
                        setSuccessMessage('Выселение подтверждено. Договор завершён, залог зафиксирован к возврату.');
                    }}
                />
            )}
        </div>
    );
}
