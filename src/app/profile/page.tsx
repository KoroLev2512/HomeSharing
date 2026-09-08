import SettingsPage from '@/app/settings/page';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Профиль пользователя — LockBox',
  description: 'Управление персональными данными, документами и активной ролью профиля',
};

export default function ProfilePage() {
  return <SettingsPage />;
}
