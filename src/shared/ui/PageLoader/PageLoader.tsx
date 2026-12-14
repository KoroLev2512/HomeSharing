'use client';

import React from 'react';
import styles from './PageLoader.module.scss';

export interface PageLoaderProps {
    label?: string;
    compact?: boolean;
}

export const PageLoader: React.FC<PageLoaderProps> = ({
    label = 'Загрузка...',
    compact = false,
}) => {
    return (
        <div
            className={`${styles.loadingBox} ${compact ? styles.compact : ''}`}
            role="status"
            aria-live="polite"
        >
            <div className={styles.spinner} />
            {label && <span className={styles.label}>{label}</span>}
        </div>
    );
};
