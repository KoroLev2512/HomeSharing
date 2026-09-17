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
        const { role, token } = body as { role?: 'host' | 'tenant'; token?: string };

        if (!role || (role !== 'host' && role !== 'tenant')) {
            return NextResponse.json({ error: 'Необходимо указать корректную роль (host или tenant)' }, { status: 400 });
        }

        const session = await loadSession();

        // Если наймодатель — требуется авторизация
        if (role === 'host') {
            if (!session) return NextResponse.json({ error: 'Требуется авторизация наймодателя' }, { status: 401 });
            if (!session.isHost) return NextResponse.json({ error: 'Доступ разрешён только наймодателю' }, { status: 403 });
        }

        // Если наниматель без сессии — требуется токен приглашения
        if (role === 'tenant' && !session && !token) {
            return NextResponse.json({ error: 'Необходимо войти в систему или предоставить токен приглашения' }, { status: 401 });
        }

        const result = await ContractsRepo.sendSigningOtp(
            id,
            role,
            session?.userId,
            token
        );

        return NextResponse.json({ success: true, email: result.email }, { status: 200 });
    } catch (e) {
        console.error('[POST /api/contracts/[id]/otp error]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось отправить код подтверждения';
        const isClientError = msg.includes('не найден') ||
            msg.includes('нет к нему доступа') ||
            msg.includes('уже подписал') ||
            msg.includes('черновика') ||
            msg.includes('отклонён');
        return NextResponse.json({ error: msg }, { status: isClientError ? 400 : 500 });
    }
}
