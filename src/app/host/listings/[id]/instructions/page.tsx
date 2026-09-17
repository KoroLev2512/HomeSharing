"use client";

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { HostListingsService } from '@/shared/lib/hostListingsService';
import { CheckinGuidesService } from '@/shared/lib/checkinGuidesService';
import type { IListing } from '@/shared/types/listing';
import type { ICheckinGuide } from '@/shared/types/checkin';
import { CheckinGuideForm } from '@/widgets/Checkin/CheckinGuideForm';
import styles from './instructions.module.scss';

export default function HostListingInstructionsPage(props: {
    params: Promise<{ id: string }>;
}) {
    const params = use(props.params);
    const listingId = params.id;

    const [listing, setListing] = useState<IListing | null>(null);
    const [guide, setGuide] = useState<ICheckinGuide | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [listingData, guideData] = await Promise.all([
                HostListingsService.getById(listingId).catch(() => null),
                CheckinGuidesService.getGuide(listingId).catch(() => null),
            ]);

            if (!listingData) {
                throw new Error('Помещение не найдено или у вас нет прав на его редактирование');
            }

            setListing(listingData);
            setGuide(guideData);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось загрузить данные');
        } finally {
            setLoading(false);
        }
    }, [listingId]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    if (loading) {
        return (
            <div className={styles.pageRoot}>
                <div className={styles.loadingBox}>
                    <div className={styles.spinner} />
                    <span>Загрузка инструкций по онлайн-заселению...</span>
                </div>
            </div>
        );
    }

    if (error || !listing) {
        return (
            <div className={styles.pageRoot}>
                <Link href="/host/listings" className={styles.backLink}>
                    ← Вернуться к списку помещений
                </Link>
                <div className={styles.errorBox}>
                    <strong>Ошибка:</strong> {error || 'Не удалось найти объект'}
                </div>
            </div>
        );
    }

    return (
        <div className={styles.pageRoot}>
            <Link href="/host/listings" className={styles.backLink}>
                ← Все мои помещения
            </Link>

            <div className={styles.header}>
                <h1 className={styles.title}>Инструкции по онлайн-заселению</h1>
                <p className={styles.subtitle}>
                    Настройте бесконтактный доступ и памятку проживания для гостей данного объекта.
                </p>
                <div className={styles.listingBadge}>
                    🏠 <span>{listing.title}</span> · <span>{listing.city}, {listing.address}</span>
                </div>
            </div>

            <div className={styles.infoBanner}>
                <span className={styles.bannerIcon}>💡</span>
                <div>
                    <strong>Безопасность и своевременность доступа:</strong>
                    <div>
                        Общая информация (маршрут, правила дома, Wi-Fi) станет доступна гостю заранее после
                        подписания договора. Секретные коды (код домофона, пароль от сейфа для ключей, цифровой ключ)
                        откроются в интерфейсе гостя строго в день заезда ко времени заезда (check-in).
                    </div>
                </div>
            </div>

            <CheckinGuideForm
                listingId={listing.id}
                listingTitle={listing.title}
                listingAddress={`${listing.city}, ${listing.address}`}
                initialGuide={guide}
                onSaved={(updated) => setGuide(updated)}
            />
        </div>
    );
}
