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
        const { role, code, token } = body as {
            role?: 'host' | 'tenant';
            code?: string;
            token?: string;
        };

        if (!role || (role !== 'host' && role !== 'tenant')) {
            return NextResponse.json({ error: 'Необходимо указать корректную роль (host или tenant)' }, { status: 400 });
        }

        if (!code || typeof code !== 'string' || !code.trim()) {
            return NextResponse.json({ error: 'Необходимо ввести код подтверждения' }, { status: 400 });
        }

        const session = await loadSession();

        // Проверка авторизации стороны
        if (role === 'host') {
            if (!session) return NextResponse.json({ error: 'Требуется авторизация наймодателя' }, { status: 401 });
            if (!session.isHost) return NextResponse.json({ error: 'Доступ разрешён только наймодателю' }, { status: 403 });
        }

        if (role === 'tenant' && !session && !token) {
            return NextResponse.json({ error: 'Необходимо войти в систему или предоставить токен приглашения' }, { status: 401 });
        }

        // Извлечение IP и User-Agent для доказательной базы ПЭП
        const forwardedFor = req.headers.get('x-forwarded-for');
        const ipAddress = forwardedFor ? forwardedFor.split(',')[0].trim() : '127.0.0.1';
        const userAgent = req.headers.get('user-agent') || 'HomeSharing Web PEP Client';

        const contract = await ContractsRepo.signContract(
            id,
            role,
            code.trim(),
            session?.userId,
            ipAddress,
            userAgent,
            token
        );

        return NextResponse.json({ contract, success: true }, { status: 200 });
    } catch (e) {
        console.error('[POST /api/contracts/[id]/sign error]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось подписать договор';
        const isClientError = msg.includes('не найден') ||
            msg.includes('нет к нему доступа') ||
            msg.includes('уже подписал') ||
            msg.includes('Неверный код') ||
            msg.includes('истёк срок') ||
            msg.includes('Невозможно подписать');
        return NextResponse.json({ error: msg }, { status: isClientError ? 400 : 500 });
    }
}
