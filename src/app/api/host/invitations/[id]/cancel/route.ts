import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { InvitationsRepo } from '@/shared/lib/invitationsRepo';

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
    const params = await props.params;
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!session.isHost) return NextResponse.json({ error: 'Host access required' }, { status: 403 });

    try {
        const invitation = await InvitationsRepo.cancel(params.id, session.userId);
        return NextResponse.json({ invitation, success: true }, { status: 200 });
    } catch (e) {
        console.error('[POST /api/host/invitations/[id]/cancel]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось отозвать приглашение';
        const isClientError = msg.includes('договор') ||
            msg.includes('уже') ||
            msg.includes('невозможно') ||
            msg.includes('недоступен') ||
            msg.includes('принято');
        const status = isClientError ? 400 : 500;
        return NextResponse.json({ error: msg }, { status });
    }
}
