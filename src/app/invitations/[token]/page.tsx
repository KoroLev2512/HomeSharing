'use client';

import React, { useEffect, useState, useCallback, use } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { InvitationsService } from '@/shared/lib/invitationsService';
import { ContractsService } from '@/shared/lib/contractsService';
import { MeService } from '@/shared/lib/meService';
import type { IInvitation } from '@/shared/types/invitation';
import type { IContract } from '@/shared/types/contract';
import styles from './styles.module.scss';

export default function InvitationTokenPage({
    params: paramsPromise,
}: {
    params: Promise<{ token: string }>;
}) {
    const params = use(paramsPromise);
    const token = params.token;
    const router = useRouter();
    const { data: session, status: authStatus, update: updateSession } = useSession();

    const [invitation, setInvitation] = useState<IInvitation | null>(null);
    const [contract, setContract] = useState<IContract | null>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [guestRoleActivated, setGuestRoleActivated] = useState(false);
    const [showDeclineConfirm, setShowDeclineConfirm] = useState(false);

    // UC-4.3 & UC-4.4: При переходе по ссылке приглашения автоматически активируется сценарий Гостя
    useEffect(() => {
        if (authStatus === 'authenticated' && session?.user) {
            const currentRole = session.user.activeRole || (session.user.isHost ? 'host' : 'guest');
            if (currentRole !== 'guest') {
                MeService.switchActiveRole('guest')
                    .then(async () => {
                        setGuestRoleActivated(true);
                        await updateSession?.({
                            user: {
                                ...session.user,
                                activeRole: 'guest',
                            },
                        });
                    })
                    .catch((err) => {
                        console.warn('[Invitations] Failed to auto-activate guest role:', err);
                    });
            }
        }
    }, [authStatus, session?.user, updateSession]);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await InvitationsService.getByToken(token);
            setInvitation(data);
            if (data?.status === 'accepted') {
                try {
                    const linkedContract = await ContractsService.getByInvitationToken(token);
                    setContract(linkedContract);
                } catch {
                    // Contract may not be created yet by the host
                }
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить данные приглашения');
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const handleAction = async (action: 'accept' | 'decline') => {
        setSubmitting(true);
        setError(null);
        try {
            const updated = await InvitationsService.respond(token, action);
            setInvitation(updated);
            if (action === 'accept') {
                setSuccessMessage('Приглашение успешно принято. Переводим к оформлению договора...');
                // UC-11.2: Перевод пользователя на следующий шаг оформления (онбординг гостя)
                setTimeout(() => {
                    router.push(`/onboarding/guest?invitationToken=${token}`);
                }, 1200);
            } else {
                setSuccessMessage('Вы отклонили приглашение.');
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка при обработке запроса');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className={styles.wrapper}>
                <div className={styles.card} style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                    Загрузка приглашения...
                </div>
            </div>
        );
    }

    if (error && !invitation) {
        return (
            <div className={styles.wrapper}>
                <div className={styles.card} style={{ padding: '2.5rem', textAlign: 'center' }}>
                    <h2 style={{ margin: '0 0 1rem', color: '#0f172a', fontSize: '1.25rem' }}>Ошибка загрузки приглашения</h2>
                    <p style={{ color: '#dc2626', margin: '0 0 1.5rem', lineHeight: 1.5 }}>
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={() => void loadData()}
                        className={styles.retryBtn}
                    >
                        Повторить попытку
                    </button>
                </div>
            </div>
        );
    }

    if (!invitation) {
        return (
            <div className={styles.wrapper}>
                <div className={styles.card} style={{ padding: '2.5rem', textAlign: 'center' }}>
                    <h2 style={{ margin: '0 0 1rem', color: '#0f172a' }}>Приглашение недоступно</h2>
                    <p style={{ color: '#64748b', margin: '0 0 1.5rem', lineHeight: 1.5 }}>
                        Возможно, ссылка недействительна, срок её действия завершился или она была удалена владельцем.
                    </p>
                    <Link href="/listings" className={styles.primaryBtn} style={{ margin: '0 auto', display: 'inline-flex' }}>
                        В каталог помещений
                    </Link>
                </div>
            </div>
        );
    }

    const { listing, host, status, startDate, endDate, comment, role, tenantEmail } = invitation;
    const cover = listing?.images?.[0] || '/rooms/room.png';
    const datesText = startDate && endDate
        ? `${startDate} — ${endDate}`
        : startDate
        ? `с ${startDate}`
        : 'По согласованию';

    // Финансовые показатели
    const price = invitation.price ?? listing?.price ?? 0;
    const deposit = invitation.deposit ?? 0;
    const prepayment = invitation.prepayment ?? 0;
    const totalAmount = price + deposit;

    const isActionable = status === 'pending' || status === 'opened';

    return (
        <div className={styles.wrapper}>
            <div className={styles.card}>
                <div className={styles.coverContainer}>
                    <Image
                        src={cover}
                        alt={listing?.title || 'Помещение'}
                        fill
                        style={{ objectFit: 'cover' }}
                        priority
                    />
                </div>

                <div className={styles.content}>
                    <div className={styles.header}>
                        <h1 className={styles.title}>{listing?.title || 'Объект недвижимости'}</h1>
                        <div className={styles.address}>
                            {listing?.city ? `${listing.city}, ` : ''}{listing?.address || 'Адрес не указан'}
                        </div>
                    </div>

                    {/* Основные детали проживания */}
                    <div className={styles.detailsBlock}>
                        <div className={styles.detailRow}>
                            <span>Владелец:</span>
                            <strong>{host?.name || 'Владелец помещения'}</strong>
                        </div>
                        <div className={styles.detailRow}>
                            <span>Даты проживания:</span>
                            <strong>{datesText}</strong>
                        </div>
                        <div className={styles.detailRow}>
                            <span>Роль:</span>
                            <strong>{role === 'guest' ? 'Гость' : 'Арендатор'}</strong>
                        </div>
                        <div className={styles.detailRow}>
                            <span>Email арендатора:</span>
                            <strong>{tenantEmail}</strong>
                        </div>
                    </div>

                    {/* Финансовые условия */}
                    <div className={styles.pricingBlock}>
                        <div className={styles.pricingRow}>
                            <span>Стоимость проживания:</span>
                            <strong>{price > 0 ? `${price.toLocaleString('ru-RU')} ₽ / месяц` : '—'}</strong>
                        </div>
                        <div className={styles.pricingRow}>
                            <span>Залог:</span>
                            <strong>{deposit > 0 ? `${deposit.toLocaleString('ru-RU')} ₽` : 'Без залога'}</strong>
                        </div>
                        <div className={styles.pricingRow}>
                            <span>Предоплата:</span>
                            <strong>{prepayment > 0 ? `${prepayment.toLocaleString('ru-RU')} ₽` : 'Без предоплаты'}</strong>
                        </div>
                        <div className={styles.totalRow}>
                            <span>Итоговая стоимость:</span>
                            <strong>{totalAmount > 0 ? `${totalAmount.toLocaleString('ru-RU')} ₽` : '0 ₽'}</strong>
                        </div>
                    </div>

                    {/* Комментарий владельца */}
                    {comment && (
                        <div className={styles.commentBlock}>
                            <span className={styles.commentLabel}>Комментарий владельца:</span>
                            <div className={styles.commentQuote}>
                                «{comment}»
                            </div>
                        </div>
                    )}

                    {error && <div className={styles.errorBanner}>{error}</div>}

                    {invitation.updatedAt && invitation.updatedAt !== invitation.createdAt && (
                        <div className={styles.roleInfoBanner} style={{ borderColor: '#cbd5e1', background: '#f8fafc', color: '#334155' }}>
                            Условия приглашения были обновлены владельцем {new Date(invitation.updatedAt).toLocaleDateString('ru-RU')}. Ниже представлены актуальные параметры проживания.
                        </div>
                    )}

                    {guestRoleActivated && (
                        <div className={styles.roleInfoBanner}>
                            Для работы с приглашением интерфейс автоматически переключён в сценарий Гостя.
                        </div>
                    )}

                    {/* Состояния и статусы приглашения */}
                    {status === 'accepted' && (
                        <div className={`${styles.statusNotice} ${styles.noticeAccepted}`}>
                            <h3>Приглашение принято</h3>
                            <p>
                                {successMessage || (contract 
                                    ? 'Договор найма сформирован владельцем и готов к ознакомлению.' 
                                    : 'Вы успешно приняли приглашение. Теперь вы можете заполнить данные для договора аренды.')}
                            </p>
                            <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                                {contract ? (
                                    <Link href={`/contracts/${contract.id}?token=${token}`} className={styles.primaryBtn}>
                                        Просмотреть договор найма →
                                    </Link>
                                ) : (
                                    <Link href={`/onboarding/guest?invitationToken=${token}`} className={styles.primaryBtn}>
                                        Заполнить данные для договора
                                    </Link>
                                )}
                                <Link href="/bookings" className={styles.secondaryBtn}>
                                    В мои бронирования
                                </Link>
                            </div>
                        </div>
                    )}

                    {status === 'declined' && (
                        <div className={`${styles.statusNotice} ${styles.noticeDeclined}`}>
                            <h3>Приглашение отклонено</h3>
                            <p>Вы отказались от этого предложения. Процесс оформления проживания прекращён.</p>
                            <div style={{ marginTop: '0.75rem' }}>
                                <Link href="/listings" className={styles.secondaryBtn}>
                                    В каталог помещений
                                </Link>
                            </div>
                        </div>
                    )}

                    {status === 'cancelled' && (
                        <div className={`${styles.statusNotice} ${styles.noticeCancelled}`}>
                            <h3>Приглашение отозвано</h3>
                            <p>Владелец отменил это приглашение. Ссылка более недействительна.</p>
                            <div style={{ marginTop: '0.75rem' }}>
                                <Link href="/listings" className={styles.secondaryBtn}>
                                    В каталог помещений
                                </Link>
                            </div>
                        </div>
                    )}

                    {status === 'expired' && (
                        <div className={`${styles.statusNotice} ${styles.noticeExpired}`}>
                            <h3>Срок действия ссылки истёк</h3>
                            <p>Срок действия приглашения завершился. Пожалуйста, обратитесь к владельцу для отправки нового приглашения.</p>
                            <div style={{ marginTop: '0.75rem' }}>
                                <Link href="/listings" className={styles.secondaryBtn}>
                                    В каталог помещений
                                </Link>
                            </div>
                        </div>
                    )}

                    {/* Действия при активном приглашении */}
                    {isActionable && (
                        <>
                            {authStatus === 'authenticated' && session?.user ? (
                                <div className={styles.authInfoBox}>
                                    <span>Вы вошли как: <strong>{session.user.email}</strong></span>
                                </div>
                            ) : (
                                <div className={styles.authInfoBox}>
                                    <span>Для привязки к аккаунту рекомендуется войти</span>
                                    <Link href={`/login?callbackUrl=/invitations/${token}`} style={{ color: '#0f172a', fontWeight: 600, textDecoration: 'underline' }}>
                                        Войти
                                    </Link>
                                </div>
                            )}

                            <div className={styles.actions}>
                                <button
                                    type="button"
                                    onClick={() => handleAction('accept')}
                                    disabled={submitting}
                                    className={styles.primaryBtn}
                                >
                                    {submitting ? 'Обработка...' : 'Принять приглашение'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowDeclineConfirm(true)}
                                    disabled={submitting}
                                    className={styles.secondaryBtn}
                                >
                                    Отказаться
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* Модальное окно подтверждения отказа (UC-12.1, UC-12.2) */}
            {showDeclineConfirm && (
                <div
                    className={styles.modalOverlay}
                    onClick={() => !submitting && setShowDeclineConfirm(false)}
                >
                    <div
                        className={styles.modalCard}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 className={styles.modalTitle}>Подтверждение отказа</h3>
                        <p className={styles.modalText}>
                            Вы уверены, что хотите отказаться от приглашения? После подтверждения отказ станет необратимым, и вы не сможете продолжить оформление проживания.
                        </p>
                        <div className={styles.modalActions}>
                            <button
                                type="button"
                                onClick={() => setShowDeclineConfirm(false)}
                                disabled={submitting}
                                className={styles.modalSecondaryBtn}
                            >
                                Отмена
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    setShowDeclineConfirm(false);
                                    await handleAction('decline');
                                }}
                                disabled={submitting}
                                className={styles.modalDangerBtn}
                            >
                                {submitting ? 'Обработка...' : 'Подтвердить отказ'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

