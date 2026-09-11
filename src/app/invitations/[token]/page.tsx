'use client';

import React, { useEffect, useState, use } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { InvitationsService } from '@/shared/lib/invitationsService';
import { MeService } from '@/shared/lib/meService';
import type { IInvitation } from '@/shared/types/invitation';
import styles from './styles.module.scss';

export default function InvitationTokenPage({
    params: paramsPromise,
}: {
    params: Promise<{ token: string }>;
}) {
    const params = use(paramsPromise);
    const token = params.token;
    const { data: session, status: authStatus, update: updateSession } = useSession();

    const [invitation, setInvitation] = useState<IInvitation | null>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [guestRoleActivated, setGuestRoleActivated] = useState(false);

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

    useEffect(() => {
        let cancelled = false;
        InvitationsService.getByToken(token)
            .then((data) => {
                if (!cancelled) {
                    setInvitation(data);
                }
            })
            .catch((err) => {
                if (!cancelled) {
                    setError(err instanceof Error ? err.message : 'Не удалось загрузить данные приглашения');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [token]);

    const handleAction = async (action: 'accept' | 'decline') => {
        setSubmitting(true);
        setError(null);
        try {
            const updated = await InvitationsService.respond(token, action);
            setInvitation(updated);
            if (action === 'accept') {
                setSuccessMessage('Приглашение успешно принято! Теперь помещение доступно в ваших бронированиях.');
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

    if (!invitation) {
        return (
            <div className={styles.wrapper}>
                <div className={styles.card} style={{ padding: '2.5rem', textAlign: 'center' }}>
                    <h2 style={{ margin: '0 0 1rem', color: '#0f172a' }}>Приглашение не найдено</h2>
                    <p style={{ color: '#64748b', margin: '0 0 1.5rem', lineHeight: 1.5 }}>
                        Возможно, ссылка недействительна или была удалена.
                    </p>
                    <Link href="/listings" className={styles.primaryBtn} style={{ margin: '0 auto', display: 'inline-flex' }}>
                        В каталог объектов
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
                            📍 {listing?.city ? `${listing.city}, ` : ''}{listing?.address}
                        </div>
                    </div>

                    <div className={styles.detailsBlock}>
                        <div className={styles.detailRow}>
                            <span>Приглашающий владелец:</span>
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
                            <span>Приглашённый email:</span>
                            <strong>{tenantEmail}</strong>
                        </div>
                        {comment && (
                            <div className={styles.commentQuote}>
                                «{comment}»
                            </div>
                        )}
                    </div>

                    {error && <div className={styles.errorBanner}>{error}</div>}

                    {guestRoleActivated && (
                        <div style={{
                            padding: '0.75rem 1rem',
                            marginBottom: '1rem',
                            borderRadius: '0.5rem',
                            background: '#eff6ff',
                            border: '1px solid #bfdbfe',
                            color: '#1e40af',
                            fontSize: '0.875rem',
                        }}>
                            ℹ️ Для работы с приглашением интерфейс автоматически переключён в сценарий Гостя.
                        </div>
                    )}

                    {/* Состояния приглашения */}
                    {status === 'accepted' && (
                        <div className={`${styles.statusNotice} ${styles.noticeAccepted}`}>
                            <h3>✓ Приглашение принято</h3>
                            <p>
                                {successMessage || 'Вы успешно приняли приглашение. Доступ к помещению и бронированию сохранён в вашем кабинете.'}
                            </p>
                            <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                                <Link href={`/onboarding/guest?invitationToken=${token}`} className={styles.primaryBtn}>
                                    Заполнить данные для договора
                                </Link>
                                <Link href="/bookings" className={styles.secondaryBtn}>
                                    Перейти в мои бронирования
                                </Link>
                            </div>
                        </div>
                    )}

                    {status === 'declined' && (
                        <div className={`${styles.statusNotice} ${styles.noticeDeclined}`}>
                            <h3>Приглашение отклонено</h3>
                            <p>Вы отклонили это предложение. Если это произошло по ошибке, свяжитесь с владельцем для повторной отправки.</p>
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
                            <p>Срок действия приглашения (7 дней) завершился. Пожалуйста, попросите владельца отправить вам приглашение повторно.</p>
                            <div style={{ marginTop: '0.75rem' }}>
                                <Link href="/listings" className={styles.secondaryBtn}>
                                    В каталог помещений
                                </Link>
                            </div>
                        </div>
                    )}

                    {status === 'pending' && (
                        <>
                            {authStatus === 'authenticated' && session?.user ? (
                                <div className={styles.authInfoBox}>
                                    <span>Вы вошли как: <strong>{session.user.email}</strong></span>
                                </div>
                            ) : (
                                <div className={styles.authInfoBox}>
                                    <span>Для привязки к аккаунту рекомендуется войти</span>
                                    <Link href={`/login?callbackUrl=/invitations/${token}`} style={{ color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}>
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
                                    onClick={() => handleAction('decline')}
                                    disabled={submitting}
                                    className={styles.secondaryBtn}
                                >
                                    Отклонить
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
