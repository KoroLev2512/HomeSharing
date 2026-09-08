import React from 'react';
import type { Metadata } from 'next';
import { HomeView } from '@/layouts/Home/HomeView';
import { ListingsRepo } from '@/shared/lib/listingsRepo';
import type { IListingsResponse } from '@/shared/types/listing';

export const metadata: Metadata = {
    title: 'Главная — HomeSharing',
    description: 'Центр управления проживанием, заселением и арендой недвижимости.',
};

export default async function HomePage() {
    let initialData: IListingsResponse | undefined;
    try {
        initialData = await ListingsRepo.list({ sort: 'new', page: 1, perPage: 12 });
    } catch {
        // Если БД недоступна — клиент загрузит данные сам
    }

    return <HomeView initialListings={initialData} />;
}
