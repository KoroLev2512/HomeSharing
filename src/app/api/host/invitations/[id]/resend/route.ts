import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { InvitationsRepo } from '@/shared/lib/invitationsRepo';

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
    const params = await props.params;
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!session.isHost) return NextResponse.json({ error: 'Host access required' }, { status: 403 });

    const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';

    try {
        const invitation = await InvitationsRepo.resend(params.id, session.userId, baseUrl);
        return NextResponse.json({ invitation, success: true }, { status: 200 });
    } catch (e) {
        console.error('[POST /api/host/invitations/[id]/resend]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось повторно отправить приглашение';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
