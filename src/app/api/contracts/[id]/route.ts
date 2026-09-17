import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { ContractsRepo } from '@/shared/lib/contractsRepo';

export async function GET(
    req: Request,
    props: { params: Promise<{ id: string }> }
) {
    const session = await loadSession();
    const url = new URL(req.url);
    const token = url.searchParams.get('token') || undefined;

    if (!session && !token) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const params = await props.params;
    const id = params.id;

    try {
        const contract = await ContractsRepo.getById(id, session?.userId, token);
        if (!contract) {
            return NextResponse.json({ error: 'Договор не найден' }, { status: 404 });
        }

        // Если просмотр осуществляет арендатор/гость — фиксируем событие
        if (!session?.isHost) {
            void ContractsRepo.logContractViewed(contract.id, session?.userId);
        }

        return NextResponse.json({ contract }, { status: 200 });
    } catch (e) {
        console.error('[GET /api/contracts/[id] error]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось загрузить данные договора';
        const isAccessError = msg.includes('нет доступа');
        return NextResponse.json({ error: msg }, { status: isAccessError ? 403 : 500 });
    }
}

export async function PUT(
    req: Request,
    props: { params: Promise<{ id: string }> }
) {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!session.isHost) return NextResponse.json({ error: 'Host access required' }, { status: 403 });

    const params = await props.params;
    const id = params.id;

    let body: any;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    try {
        const contract = await ContractsRepo.updateDraft(id, session.userId, body);
        return NextResponse.json({ contract, success: true }, { status: 200 });
    } catch (e) {
        console.error('[PUT /api/contracts/[id] error]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось сохранить параметры договора';
        const isClientError = msg.includes('не найден') ||
            msg.includes('недоступно') ||
            msg.includes('позже даты') ||
            msg.includes('отрицательным') ||
            msg.includes('Только наймодатель');
        return NextResponse.json({ error: msg }, { status: isClientError ? 400 : 500 });
    }
}
