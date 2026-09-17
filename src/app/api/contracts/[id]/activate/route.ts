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
        const session = await loadSession();
        if (!session) return NextResponse.json({ error: 'Требуется авторизация наймодателя' }, { status: 401 });
        if (!session.isHost) return NextResponse.json({ error: 'Доступ разрешён только наймодателю' }, { status: 403 });

        const contract = await ContractsRepo.activateContract(id, session.userId);
        return NextResponse.json({ contract, success: true }, { status: 200 });
    } catch (e) {
        console.error('[POST /api/contracts/[id]/activate error]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось активировать договор';
        const isClientError = msg.includes('не найден') ||
            msg.includes('нет к нему доступа') ||
            msg.includes('Только наймодатель') ||
            msg.includes('только для полностью подписанного');
        return NextResponse.json({ error: msg }, { status: isClientError ? 400 : 500 });
    }
}
