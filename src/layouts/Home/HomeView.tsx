"use client";

import React from 'react';
import { useSession } from 'next-auth/react';
import { ListingsBoard } from '@/layouts/Listings/ListingsBoard';
import { HostCommandCenter } from '@/layouts/Home/HostCommandCenter';
import { GuestCommandCenter } from '@/layouts/Home/GuestCommandCenter';
import type { IListingsResponse } from '@/shared/types/listing';

interface Props {
    initialListings?: IListingsResponse;
}

export const HomeView: React.FC<Props> = ({ initialListings }) => {
    const { data: session, status } = useSession();

    if (status === 'loading') {
        return (
            <div style={{ maxWidth: '80rem', margin: '0 auto', padding: '3rem 1.5rem', color: '#64748b', textAlign: 'center' }}>
                Загрузка центра управления...
            </div>
        );
    }

    // Если пользователь не авторизован — показываем привычный публичный каталог объявлений
    if (status === 'unauthenticated' || !session?.user) {
        return <ListingsBoard initialData={initialListings} />;
    }

    // Если авторизован владелец (арендодатель)
    if (session.user.isHost) {
        return <HostCommandCenter userName={session.user.name} />;
    }

    // Если авторизован гость (арендатор)
    return <GuestCommandCenter userName={session.user.name} userEmail={session.user.email} />;
};
