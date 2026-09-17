import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { ContractsRepo } from '@/shared/lib/contractsRepo';

export async function GET(req: Request) {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');
    const invitationId = searchParams.get('invitationId');

    if (token) {
        try {
            const contract = await ContractsRepo.getByInvitationToken(token);
            return NextResponse.json({ contract }, { status: 200 });
        } catch (e) {
            console.error('[GET /api/contracts by token error]', e);
            return NextResponse.json({ error: 'Не удалось загрузить договор' }, { status: 500 });
        }
    }

    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        if (invitationId) {
            const contract = await ContractsRepo.getByInvitationId(invitationId, session.userId);
            return NextResponse.json({ contract }, { status: 200 });
        }

        const role = searchParams.get('role');
        if (role === 'tenant') {
            const contracts = await ContractsRepo.listByTenant(session.userId, session.email || undefined);
            return NextResponse.json({ contracts }, { status: 200 });
        }

        if (!session.isHost) {
            return NextResponse.json({ error: 'Host access required' }, { status: 403 });
        }

        const contracts = await ContractsRepo.listByHost(session.userId);
        return NextResponse.json({ contracts }, { status: 200 });
    } catch (e) {
        console.error('[GET /api/contracts error]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось загрузить договоры';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}

export async function POST(req: Request) {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!session.isHost) return NextResponse.json({ error: 'Host access required' }, { status: 403 });

    let body: any;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const { invitationId } = body || {};
    if (!invitationId || typeof invitationId !== 'string') {
        return NextResponse.json({ error: 'Не указан идентификатор приглашения' }, { status: 400 });
    }

    try {
        const contract = await ContractsRepo.createOrGetDraftFromInvitation(invitationId, session.userId);
        return NextResponse.json({ contract, success: true }, { status: 201 });
    } catch (e) {
        console.error('[POST /api/contracts error]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось сформировать черновик договора';
        const isClientError = msg.includes('не найдено') || msg.includes('возможно только для принятого') || msg.includes('нет прав');
        return NextResponse.json({ error: msg }, { status: isClientError ? 400 : 500 });
    }
}
