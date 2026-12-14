'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ContractsService } from '@/shared/lib/contractsService';
import { CONTRACT_STATUS_LABELS, type IContract } from '@/shared/types/contract';
import { ContractForm } from '@/widgets/Contract/ContractForm';
import { PageLoader } from '@/shared/ui/PageLoader';
import styles from './styles.module.scss';

function ContractNewContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const invitationId = searchParams.get('invitationId');

    const [contract, setContract] = useState<IContract | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    const initDraft = useCallback(async () => {
        if (!invitationId) {
            setError('Не указан идентификатор принятого приглашения.');
            setLoading(false);
            return;
        }

        setLoading(true);
        setError(null);
        try {
            const draft = await ContractsService.createOrGetDraft(invitationId);
            setContract(draft);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось инициализировать черновик договора');
        } finally {
            setLoading(false);
        }
    }, [invitationId]);

    // StrictMode в dev вызывает эффект дважды — не создаём черновик повторно для того же приглашения
    const initializedFor = useRef<string | null>(null);
    useEffect(() => {
        if (initializedFor.current === invitationId) return;
        initializedFor.current = invitationId;
        void initDraft();
    }, [initDraft, invitationId]);

    if (loading) {
        return (
            <div className={styles.container}>
                <PageLoader label="Подготовка параметров договора..." />
            </div>
        );
    }

    if (error || !contract) {
        return (
            <div className={styles.container}>
                <div className={styles.errorCard}>
                    <h2 className={styles.errorTitle}>Не удалось открыть оформление договора</h2>
                    <p className={styles.errorText}>{error || 'Не удалось загрузить договор'}</p>
                    <div className={styles.errorActions}>
                        {invitationId && (
                            <button type="button" className={styles.primaryBtn} onClick={() => void initDraft()}>
                                Повторить попытку
                            </button>
                        )}
                        <Link href="/host/invitations" className={styles.secondaryBtn}>
                            К списку приглашений
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const backUrl = contract.invitationId
        ? `/host/invitations/${contract.invitationId}`
        : '/host/invitations';

    return (
        <div className={styles.container}>
            <div className={styles.topRow}>
                <Link href={backUrl} className={styles.secondaryBtn}>
                    К приглашению #{contract.invitationId?.slice(0, 8) || ''}
                </Link>
            </div>

            <header className={styles.header}>
                <div className={styles.titleCol}>
                    <div className={styles.titleRow}>
                        <h1 className={styles.title}>
                            {contract.contractNumber ? `Договор ${contract.contractNumber}` : 'Параметры договора'}
                        </h1>
                        <span className={`${styles.badge} ${styles.badgeDraft}`}>
                            {CONTRACT_STATUS_LABELS[contract.status] || contract.status}
                        </span>
                    </div>
                    <p className={styles.subtitle}>
                        Проверьте и заполните параметры договора найма перед формированием печатной формы
                    </p>
                </div>
            </header>

            <div className={styles.metaInfoBar}>
                <div className={styles.metaItem}>
                    <span>Помещение:</span>
                    <strong>{contract.propertyData?.title || 'Помещение'}</strong>
                </div>
                <div className={styles.metaItem}>
                    <span>Наниматель:</span>
                    <strong>{contract.tenantData?.fullName || contract.tenantEmail}</strong>
                </div>
                {contract.invitationId && (
                    <div className={styles.metaItem}>
                        <Link href={`/host/invitations/${contract.invitationId}`} className={styles.metaLink}>
                            Карточка приглашения
                        </Link>
                    </div>
                )}
            </div>

            <ContractForm
                contract={contract}
                onSaveSuccess={(updated) => {
                    setContract(updated);
                }}
                onNext={(updated) => {
                    router.push(`/host/contracts/${updated.id}`);
                }}
            />
        </div>
    );
}

export default function HostContractNewPage() {
    return (
        <Suspense
            fallback={
                <div className={styles.container}>
                    <PageLoader label="Загрузка..." />
                </div>
            }
        >
            <ContractNewContent />
        </Suspense>
    );
}
