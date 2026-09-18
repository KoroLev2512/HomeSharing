import type { Metadata } from 'next';
import { GuestAccessPage } from '@/layouts/Bookings/GuestAccessPage';

export const metadata: Metadata = { title: 'Цифровой доступ и ключи | HomeSharing' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <GuestAccessPage bookingId={id} />;
}
