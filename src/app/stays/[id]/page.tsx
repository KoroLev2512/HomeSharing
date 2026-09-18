import type { Metadata } from 'next';
import { StayDetailsPage } from '@/layouts/Stays/StayDetailsPage';

export const metadata: Metadata = {
    title: 'Памятка проживания и быт жильца | HomeSharing',
    description: 'Единый цифровой центр проживания: Wi-Fi, бытовая техника, правила дома, цифровые ключи и экстренные контакты',
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <StayDetailsPage stayId={id} />;
}
