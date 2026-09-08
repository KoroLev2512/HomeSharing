import React from 'react';
import type { Metadata } from 'next';
import { HostInvitationsPage } from '@/layouts/Host/HostInvitations/HostInvitationsPage';

export const metadata: Metadata = {
    title: 'Приглашения жильцов — HomeSharing',
};

export default function HostInvitationsRoute() {
    return <HostInvitationsPage />;
}
