import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { ContractsRepo } from '@/shared/lib/contractsRepo';

export async function POST(
    req: Request,
    props: { params: Promise<{ id: string }> }
) {
    const params = await props.params;
    const id = params.id;

    try {
        const body = await req.json().catch(() => ({}));
        const { role, reason, comment, token } = body as {
            role?: 'host' | 'tenant';
            reason?: string;
            comment?: string;
            token?: string;
        };

        if (!role || (role !== 'host' && role !== 'tenant')) {
            return NextResponse.json({ error: 'Необходимо указать корректную роль (host или tenant)' }, { status: 400 });
        }

        if (!reason || typeof reason !== 'string' || !reason.trim()) {
            return NextResponse.json({ error: 'Необходимо указать причину отмены заселения' }, { status: 400 });
        }

        const session = await loadSession();

        if (role === 'host') {
            if (!session) return NextResponse.json({ error: 'Требуется авторизация наймодателя' }, { status: 401 });
            if (!session.isHost) return NextResponse.json({ error: 'Доступ разрешён только наймодателю' }, { status: 403 });
        }

        if (role === 'tenant' && !session && !token) {
            return NextResponse.json({ error: 'Необходимо войти в систему или предоставить токен приглашения' }, { status: 401 });
        }

        const contract = await ContractsRepo.cancelMoveIn(
            id,
            role,
            reason.trim(),
            comment?.trim(),
            session?.userId,
            token
        );

        return NextResponse.json({ contract, success: true }, { status: 200 });
    } catch (e) {
        console.error('[POST /api/contracts/[id]/cancel error]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось отменить заселение';
        const isClientError = msg.includes('не найден') ||
            msg.includes('нет к нему доступа') ||
            msg.includes('только для полностью подписанного') ||
            msg.includes('Срок заселения уже наступил') ||
            msg.includes('отменён');
        return NextResponse.json({ error: msg }, { status: isClientError ? 400 : 500 });
    }
}
