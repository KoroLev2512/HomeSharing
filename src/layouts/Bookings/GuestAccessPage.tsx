'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { IAccessEvaluationResult, IAccessPolicy } from '@/shared/types/access';
import styles from './guestAccess.module.scss';

function formatDateTime(iso: string): string {
    try {
        return new Date(iso).toLocaleString('ru-RU', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return iso;
    }
}

function formatCountdown(ms: number): { hours: string; minutes: string; seconds: string } {
    if (ms <= 0) return { hours: '00', minutes: '00', seconds: '00' };
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return {
        hours: h.toString().padStart(2, '0'),
        minutes: m.toString().padStart(2, '0'),
        seconds: s.toString().padStart(2, '0'),
    };
}

/** Генерирует интерактивный mock-QR SVG на основе кода доступа */
function QRCodeMock({ code }: { code: string }) {
    const size = 11;
    const seed = code.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
    const cells: boolean[][] = Array.from({ length: size }, (_, r) =>
        Array.from({ length: size }, (_, c) => {
            if ((r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3)) return true;
            return ((seed * (r + 1) * (c + 1)) % 7) > 2;
        })
    );

    const cell = 20;
    const padding = 16;
    const svgSize = size * cell + padding * 2;

    return (
        <svg
            width={svgSize}
            height={svgSize}
            viewBox={`0 0 ${svgSize} ${svgSize}`}
            xmlns="http://www.w3.org/2000/svg"
            className={styles.qrSvg}
        >
            <rect width={svgSize} height={svgSize} fill="#ffffff" rx={8} />
            {cells.map((row, r) =>
                row.map((filled, c) =>
                    filled ? (
                        <rect
                            key={`${r}-${c}`}
                            x={padding + c * cell}
                            y={padding + r * cell}
                            width={cell - 1}
                            height={cell - 1}
                            rx={2}
                            fill="#111827"
                        />
                    ) : null
                )
            )}
        </svg>
    );
}

export function GuestAccessPage({ bookingId }: { bookingId: string }) {
    const searchParams = useSearchParams();
    const token = searchParams.get('token') || undefined;

    const [evaluation, setEvaluation] = useState<IAccessEvaluationResult | null>(null);
    const [history, setHistory] = useState<IAccessPolicy[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [countdownMs, setCountdownMs] = useState<number>(0);
    const [copiedField, setCopiedField] = useState<string | null>(null);

    const loadAccessData = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);

            const params = new URLSearchParams();
            if (bookingId) params.set('bookingId', bookingId);
            if (token) params.set('token', token);

            const res = await fetch(`/api/access/evaluate?${params.toString()}`);
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || 'Не удалось проверить статус доступа');
            }

            const data: IAccessEvaluationResult = await res.json();
            setEvaluation(data);
            setCountdownMs(data.timeWindow?.timeUntilUnlockMs || 0);

            // История доступов пользователя
            fetch('/api/access')
                .then((r) => (r.ok ? r.json() : { policies: [] }))
                .then((d) => setHistory(d.policies || []))
                .catch(() => {});
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Ошибка при загрузке данных доступа');
        } finally {
            setLoading(false);
        }
    }, [bookingId, token]);

    useEffect(() => {
        loadAccessData();
    }, [loadAccessData]);

    // Таймер обратного отсчёта.
    // Создаём ОДИН interval при монтировании/изменении начального значения countdownMs.
    // Не передаём countdownMs в deps — иначе интервал пересоздаётся каждую секунду.
    // При revoked/expired таймер не нужен — показывать его бессмысленно.
    const isTimerNeeded = countdownMs > 0 && evaluation?.status !== 'revoked' && evaluation?.status !== 'expired';
    useEffect(() => {
        if (!isTimerNeeded) return;

        const interval = setInterval(() => {
            setCountdownMs((prev) => {
                if (prev <= 1000) {
                    clearInterval(interval);
                    void loadAccessData();
                    return 0;
                }
                return prev - 1000;
            });
        }, 1000);

        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isTimerNeeded, loadAccessData]);

    const handleCopy = (text: string, fieldName: string) => {
        try {
            void navigator.clipboard.writeText(text);
        } catch {
            // clipboard may be unavailable (non-HTTPS or permissions denied)
        }
        setCopiedField(fieldName);
        setTimeout(() => setCopiedField(null), 2000);
    };

    const isGranted = evaluation?.isAccessGranted;
    const requirements = evaluation?.requirements;
    const countdown = formatCountdown(countdownMs);

    return (
        <div className={styles.root}>
            <div className={styles.container}>
                {/* Навигация назад */}
                <div className={styles.topNav}>
                    <Link href="/bookings" className={styles.backLink}>
                        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                            <path
                                d="M11.25 13.5L6.75 9l4.5-4.5"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </svg>
                        Мои бронирования
                    </Link>
                    {evaluation?.contractId && (
                        <Link
                            href={`/contracts/${evaluation.contractId}${token ? `?token=${token}` : ''}`}
                            className={styles.contractLink}
                        >
                            Договор найма →
                        </Link>
                    )}
                </div>

                {/* Заголовок страницы */}
                <header className={styles.header}>
                    <div className={styles.headerTitles}>
                        <h1 className={styles.title}>Цифровой доступ и ключи</h1>
                        <p className={styles.subtitle}>
                            {evaluation?.listingTitle || 'Объект размещения'}
                            {evaluation?.address ? ` · ${evaluation.address}` : ''}
                        </p>
                    </div>

                    {evaluation && (
                        <div
                            className={`${styles.statusBadge} ${
                                isGranted
                                    ? styles.badgeSuccess
                                    : evaluation.status === 'revoked'
                                    ? styles.badgeDanger
                                    : evaluation.status === 'expired'
                                    ? styles.badgeMuted
                                    : styles.badgeWarning
                            }`}
                        >
                            {isGranted
                                ? '● Доступ открыт'
                                : evaluation.status === 'revoked'
                                ? '● Доступ отозван'
                                : evaluation.status === 'expired'
                                ? '● Срок доступа истёк'
                                : '⏳ Ожидает заселения'}
                        </div>
                    )}
                </header>

                {error && <div className={styles.errorBanner}>{error}</div>}

                {loading && !evaluation && (
                    <div className={styles.loadingBox}>
                        <div className={styles.spinner} />
                        <p>Проверка статуса готовности цифрового доступа…</p>
                    </div>
                )}

                {evaluation && (
                    <>
                        {/* 1. Чеклист обязательных условий доступа */}
                        <section className={styles.card}>
                            <h2 className={styles.cardTitle}>Чеклист готовности доступа</h2>
                            <p className={styles.cardDesc}>
                                Доступ к кодам замков открывается автоматически при выполнении всех условий
                                найма (§4.3 диплома).
                            </p>

                            <div className={styles.checklist}>
                                <div
                                    className={`${styles.checkItem} ${
                                        requirements?.contractSigned ? styles.checkPass : styles.checkPending
                                    }`}
                                >
                                    <div className={styles.checkIcon}>
                                        {requirements?.contractSigned ? '✓' : '✕'}
                                    </div>
                                    <div className={styles.checkText}>
                                        <strong>Договор найма</strong>
                                        <span>
                                            {requirements?.contractSigned
                                                ? 'Подписан обеими сторонами'
                                                : 'Ожидает подписания арендатором и владельцем'}
                                        </span>
                                    </div>
                                    {!requirements?.contractSigned && evaluation.contractId && (
                                        <Link
                                            href={`/contracts/${evaluation.contractId}${
                                                token ? `?token=${token}` : ''
                                            }`}
                                            className={styles.actionBtnSmall}
                                        >
                                            Подписать
                                        </Link>
                                    )}
                                </div>

                                <div
                                    className={`${styles.checkItem} ${
                                        requirements?.paymentCleared ? styles.checkPass : styles.checkPending
                                    }`}
                                >
                                    <div className={styles.checkIcon}>
                                        {requirements?.paymentCleared ? '✓' : '✕'}
                                    </div>
                                    <div className={styles.checkText}>
                                        <strong>Оплата и залог</strong>
                                        <span>
                                            {requirements?.paymentCleared
                                                ? 'Условия расчётов подтверждены'
                                                : 'Требуется подтверждение платежа'}
                                        </span>
                                    </div>
                                </div>

                                <div
                                    className={`${styles.checkItem} ${
                                        requirements?.checkinTimeReached ? styles.checkPass : styles.checkPending
                                    }`}
                                >
                                    <div className={styles.checkIcon}>
                                        {requirements?.checkinTimeReached ? '✓' : '⏳'}
                                    </div>
                                    <div className={styles.checkText}>
                                        <strong>Расчетный час заселения</strong>
                                        <span>
                                            {requirements?.earlyAccessAllowed
                                                ? 'Предоставлен досрочный ранний заезд владельцем'
                                                : requirements?.checkinTimeReached
                                                ? `Заселение открыто с ${formatDateTime(
                                                      evaluation.timeWindow.validFrom
                                                  )}`
                                                : `Заезд с ${evaluation.timeWindow.checkInTime} (${formatDateTime(
                                                      evaluation.timeWindow.validFrom
                                                  )})`}
                                        </span>
                                    </div>
                                </div>

                                <div
                                    className={`${styles.checkItem} ${
                                        requirements?.notExpired && requirements?.notRevoked
                                            ? styles.checkPass
                                            : styles.checkPending
                                    }`}
                                >
                                    <div className={styles.checkIcon}>
                                        {requirements?.notExpired && requirements?.notRevoked ? '✓' : '✕'}
                                    </div>
                                    <div className={styles.checkText}>
                                        <strong>Срок действия найма</strong>
                                        <span>
                                            {!requirements?.notRevoked
                                                ? 'Доступ отозван арендодателем'
                                                : !requirements?.notExpired
                                                ? 'Срок аренды завершён (выезд оформлен)'
                                                : `Действует до ${formatDateTime(
                                                      evaluation.timeWindow.validUntil
                                                  )} (${evaluation.timeWindow.checkOutTime})`}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* 2. Блок таймера обратного отсчета (если доступ еще заблокирован по времени) */}
                        {!isGranted && countdownMs > 0 && requirements?.contractSigned && (
                            <section className={`${styles.card} ${styles.countdownCard}`}>
                                <div className={styles.countdownHeader}>
                                    <div className={styles.countdownBadge}>До открытия ключей</div>
                                    <h2 className={styles.countdownTitle}>Коды станут доступны через</h2>
                                </div>

                                <div className={styles.timerGrid}>
                                    <div className={styles.timerSegment}>
                                        <span className={styles.timerVal}>{countdown.hours}</span>
                                        <span className={styles.timerLabel}>часов</span>
                                    </div>
                                    <span className={styles.timerColon}>:</span>
                                    <div className={styles.timerSegment}>
                                        <span className={styles.timerVal}>{countdown.minutes}</span>
                                        <span className={styles.timerLabel}>минут</span>
                                    </div>
                                    <span className={styles.timerColon}>:</span>
                                    <div className={styles.timerSegment}>
                                        <span className={styles.timerVal}>{countdown.seconds}</span>
                                        <span className={styles.timerLabel}>секунд</span>
                                    </div>
                                </div>

                                <div className={styles.maskedCodeContainer}>
                                    <div className={styles.maskedIcon}>🔒</div>
                                    <div className={styles.maskedContent}>
                                        <div className={styles.maskedDots}>••••••</div>
                                        <div className={styles.maskedNote}>
                                            PIN-код и QR-ключ будут расшифрованы в расчетный час заезда.
                                        </div>
                                    </div>
                                </div>

                                <div className={styles.earlyTip}>
                                    💡 <strong>Приехали раньше времени?</strong> Напишите или позвоните
                                    владельцу — он может предоставить досрочный ранний заезд одним нажатием в своём
                                    личном кабинете.
                                </div>
                            </section>
                        )}

                        {/* 3. Блок активных цифровых ключей (когда доступ открыт) */}
                        {isGranted && evaluation.accessCodes && (
                            <section className={styles.keysSection}>
                                {/* Карточка 1: Электронный смарт-замок (IoT) */}
                                <div className={`${styles.card} ${styles.smartLockCard}`}>
                                    <div className={styles.cardHeaderFlex}>
                                        <div>
                                            <div className={styles.badgeSuccessSmall}>
                                                🔐 Умный электронный замок
                                            </div>
                                            <h2 className={styles.smartLockTitle}>Электронный PIN-код двери</h2>
                                        </div>
                                    </div>

                                    {evaluation.accessCodes.pinCode && (
                                        <div className={styles.pinWrapper}>
                                            <span className={styles.pinLabel}>Цифровой PIN-код</span>
                                            <div className={styles.pinCodeBox}>
                                                <span className={styles.pinDigits}>
                                                    {evaluation.accessCodes.pinCode.replace(/(\d{3})(\d{3})/, '$1 $2')}
                                                </span>
                                                <button
                                                    type="button"
                                                    className={styles.copyBtn}
                                                    onClick={() =>
                                                        handleCopy(evaluation.accessCodes!.pinCode!, 'pin')
                                                    }
                                                >
                                                    {copiedField === 'pin' ? '✓ Скопировано' : 'Копировать PIN'}
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {evaluation.accessCodes.qrPayload && (
                                        <div className={styles.qrSection}>
                                            <div className={styles.qrWrapper}>
                                                <QRCodeMock code={evaluation.accessCodes.qrPayload} />
                                            </div>
                                            <div className={styles.qrInfo}>
                                                <strong>Оптический QR-ключ</strong>
                                                <p>
                                                    Поднесите экран телефона с QR-кодом к камере считывателя замка
                                                    для моментального открывания двери.
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    {evaluation.accessCodes.smartLockInstructions && (
                                        <div className={styles.instructionBox}>
                                            <strong>Инструкция к замку:</strong>
                                            <p>{evaluation.accessCodes.smartLockInstructions}</p>
                                        </div>
                                    )}
                                </div>

                                {/* Карточка 2: Домофон и подъезд */}
                                {evaluation.accessCodes.intercomCode && (
                                    <div className={styles.card}>
                                        <h2 className={styles.cardTitle}>🚪 Домофон и вход в подъезд</h2>
                                        <div className={styles.codeRow}>
                                            <div className={styles.codeRowLeft}>
                                                <span className={styles.codeRowLabel}>Код домофона</span>
                                                <code className={styles.codeRowVal}>
                                                    {evaluation.accessCodes.intercomCode}
                                                </code>
                                            </div>
                                            <button
                                                type="button"
                                                className={styles.copyBtnOutline}
                                                onClick={() =>
                                                    handleCopy(evaluation.accessCodes!.intercomCode!, 'intercom')
                                                }
                                            >
                                                {copiedField === 'intercom' ? '✓ Скопировано' : 'Копировать'}
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Карточка 3: Мини-сейф (Кейбокс) */}
                                {evaluation.accessCodes.keyboxCode && (
                                    <div className={styles.card}>
                                        <h2 className={styles.cardTitle}>🔑 Мини-сейф для ключей (Кейбокс)</h2>
                                        <div className={styles.codeRow}>
                                            <div className={styles.codeRowLeft}>
                                                <span className={styles.codeRowLabel}>Код от сейфа</span>
                                                <code className={styles.codeRowVal}>
                                                    {evaluation.accessCodes.keyboxCode}
                                                </code>
                                            </div>
                                            <button
                                                type="button"
                                                className={styles.copyBtnOutline}
                                                onClick={() =>
                                                    handleCopy(evaluation.accessCodes!.keyboxCode!, 'keybox')
                                                }
                                            >
                                                {copiedField === 'keybox' ? '✓ Скопировано' : 'Копировать'}
                                            </button>
                                        </div>

                                        {evaluation.accessCodes.keyboxLocation && (
                                            <div className={styles.locationBox}>
                                                📍 <strong>Где находится сейф:</strong>{' '}
                                                {evaluation.accessCodes.keyboxLocation}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Кнопка перехода к онлайн-заселению (Check-in Hub) */}
                                {evaluation.contractId && (
                                    <div className={styles.checkinCtaBox}>
                                        <div>
                                            <h3 className={styles.ctaTitle}>Готовы к заселению?</h3>
                                            <p className={styles.ctaSubtitle}>
                                                Подтвердите прибытие на объект и зафиксируйте состояние жилья в
                                                онлайн-инспекции.
                                            </p>
                                        </div>
                                        <Link
                                            href={`/checkin/${evaluation.contractId}${
                                                token ? `?token=${token}` : ''
                                            }`}
                                            className={styles.primaryButton}
                                        >
                                            Перейти к онлайн-заселению →
                                        </Link>
                                    </div>
                                )}
                            </section>
                        )}

                        {/* 4. История доступов */}
                        {history.length > 0 && (
                            <details className={styles.historyDetails}>
                                <summary className={styles.historySummary}>
                                    История цифровых ключей ({history.length})
                                </summary>
                                <div className={styles.historyList}>
                                    {history.map((p) => (
                                        <div key={p.id} className={styles.historyItem}>
                                            <div className={styles.historyLeft}>
                                                <strong>{p.device?.name || 'Цифровой ключ'}</strong>
                                                <span>
                                                    до {formatDateTime(p.validUntil)} · {p.scope}
                                                </span>
                                            </div>
                                            <span
                                                className={
                                                    p.status === 'active'
                                                        ? styles.histActive
                                                        : p.status === 'revoked'
                                                        ? styles.histRevoked
                                                        : styles.histExpired
                                                }
                                            >
                                                {p.status === 'active'
                                                    ? 'Активен'
                                                    : p.status === 'revoked'
                                                    ? 'Отозван'
                                                    : 'Истёк'}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </details>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
