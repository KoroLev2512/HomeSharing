export type InvitationStatus = 'draft' | 'pending' | 'opened' | 'accepted' | 'declined' | 'cancelled' | 'expired';

export const INVITATION_STATUS_LABELS: Record<InvitationStatus, string> = {
    draft: 'Черновик',
    pending: 'Отправлено',
    opened: 'Открыто',
    accepted: 'Принято',
    declined: 'Отклонено',
    cancelled: 'Отозвано',
    expired: 'Истекло',
};

export type InvitationRole = 'tenant' | 'guest';

export interface IInvitationStatusHistoryItem {
    id: string;
    eventType: string;
    title: string;
    occurredAt: string;
    description?: string;
    actorUserId?: string | null;
}

export interface IInvitation {
    id: string;
    hostUserId: string;
    listingId: string;
    tenantEmail: string;
    tenantName?: string | null;
    tenantUserId?: string | null;
    role: InvitationRole;
    status: InvitationStatus;
    token: string;
    startDate?: string | null;
    endDate?: string | null;
    comment?: string | null;
    price?: number | null;
    deposit?: number | null;
    prepayment?: number | null;
    contractSigned?: boolean;
    history?: IInvitationStatusHistoryItem[];
    expiresAt: string;
    createdAt: string;
    updatedAt: string;
    listing?: {
        id: string;
        title: string;
        address: string;
        city: string;
        price: number;
        images?: string[];
    } | null;
    host?: {
        id: string;
        name: string | null;
        email: string;
    } | null;
}

export interface IInvitationCreateDraft {
    listingId: string;
    tenantEmail: string;
    tenantName?: string;
    role?: InvitationRole;
    startDate?: string | null;
    endDate?: string | null;
    comment?: string | null;
    price?: number | null;
    deposit?: number | null;
    prepayment?: number | null;
}

export interface IInvitationUpdateDraft {
    tenantName?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    comment?: string | null;
    price?: number | null;
    deposit?: number | null;
    prepayment?: number | null;
}

