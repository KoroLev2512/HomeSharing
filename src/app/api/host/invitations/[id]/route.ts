import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { InvitationsRepo } from '@/shared/lib/invitationsRepo';

export async function GET(
    _req: Request,
    props: { params: Promise<{ id: string }> }
) {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!session.isHost) return NextResponse.json({ error: 'Host access required' }, { status: 403 });

    const params = await props.params;
    const id = params.id;

    if (!id) {
        return NextResponse.json({ error: 'ID приглашения не указан' }, { status: 400 });
    }

    try {
        const invitation = await InvitationsRepo.getById(id, session.userId);
        if (!invitation) {
            return NextResponse.json({ error: 'Приглашение не найдено' }, { status: 404 });
        }
        return NextResponse.json({ invitation }, { status: 200 });
    } catch (e) {
        console.error('[GET /api/host/invitations/[id]]', e);
        return NextResponse.json({ error: 'Не удалось загрузить данные приглашения' }, { status: 500 });
    }
}
