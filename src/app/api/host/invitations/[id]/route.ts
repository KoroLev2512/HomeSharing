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

export async function PATCH(
    req: Request,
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

    let body: any;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';

    try {
        const invitation = await InvitationsRepo.update(id, session.userId, body, baseUrl);
        return NextResponse.json({ invitation, success: true }, { status: 200 });
    } catch (e) {
        console.error('[PATCH /api/host/invitations/[id]]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось обновить приглашение';
        const isClientError = msg.includes('невозможно') ||
            msg.includes('недоступно') ||
            msg.includes('уже') ||
            msg.includes('Дата') ||
            msg.includes('Стоимость') ||
            msg.includes('Размер') ||
            msg.includes('договор');
        const status = isClientError ? 400 : 500;
        return NextResponse.json({ error: msg }, { status });
    }
}

