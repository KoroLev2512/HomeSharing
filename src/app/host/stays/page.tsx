import type { Metadata } from 'next';
import { HostStaysDashboard } from '@/layouts/Host/HostStaysDashboard';

export const metadata: Metadata = {
    title: 'Мониторинг активных проживаний | HomeSharing Кабинет арендодателя',
    description: 'Сквозной контроль проживания гостей: статус заселения, онлайн-инспекция, ключи доступа и выселение',
};

export default function HostStaysPage() {
    return <HostStaysDashboard />;
}
