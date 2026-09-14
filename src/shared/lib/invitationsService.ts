import type { IInvitation, IInvitationCreateDraft, IInvitationUpdateDraft } from '@/shared/types/invitation';
import { handle } from '@/shared/lib/bookingsService';

export class InvitationsService {
    static async listHost(status?: string): Promise<IInvitation[]> {
        const url = status && status !== 'all' ? `/api/host/invitations?status=${encodeURIComponent(status)}` : '/api/host/invitations';
        const data = (await handle(await fetch(url))) as { invitations: IInvitation[] };
        return data.invitations;
    }

    static async getHostInvitationById(id: string): Promise<IInvitation> {
        const res = await fetch(`/api/host/invitations/${encodeURIComponent(id)}`);
        const data = (await handle(res)) as { invitation: IInvitation };
        return data.invitation;
    }

    static async getMyInvitations(): Promise<IInvitation[]> {
        const data = (await handle(await fetch('/api/invitations/my'))) as { invitations: IInvitation[] };
        return data.invitations;
    }

    static async create(draft: IInvitationCreateDraft): Promise<IInvitation> {
        const res = await fetch('/api/host/invitations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(draft),
        });
        const data = (await handle(res)) as { invitation: IInvitation };
        return data.invitation;
    }

    static async update(id: string, draft: IInvitationUpdateDraft): Promise<IInvitation> {
        const res = await fetch(`/api/host/invitations/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(draft),
        });
        const data = (await handle(res)) as { invitation: IInvitation };
        return data.invitation;
    }

    static async resend(id: string): Promise<IInvitation> {
        const res = await fetch(`/api/host/invitations/${encodeURIComponent(id)}/resend`, {
            method: 'POST',
        });
        const data = (await handle(res)) as { invitation: IInvitation };
        return data.invitation;
    }

    static async cancel(id: string): Promise<IInvitation> {
        const res = await fetch(`/api/host/invitations/${encodeURIComponent(id)}/cancel`, {
            method: 'POST',
        });
        const data = (await handle(res)) as { invitation: IInvitation };
        return data.invitation;
    }

    static async getByToken(token: string): Promise<IInvitation> {
        const res = await fetch(`/api/invitations/${encodeURIComponent(token)}`);
        const data = (await handle(res)) as { invitation: IInvitation };
        return data.invitation;
    }

    static async respond(token: string, action: 'accept' | 'decline'): Promise<IInvitation> {
        const res = await fetch(`/api/invitations/${encodeURIComponent(token)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action }),
        });
        const data = (await handle(res)) as { invitation: IInvitation };
        return data.invitation;
    }
}
