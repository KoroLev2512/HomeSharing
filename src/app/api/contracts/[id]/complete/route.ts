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

        const body = await req.json().catch(() => ({}));
        const { returnDepositConfirmed, note } = body as {
            returnDepositConfirmed?: boolean;
            note?: string;
        };

        const contract = await ContractsRepo.completeContract(
            id,
            session.userId,
            returnDepositConfirmed !== false,
            note?.trim()
        );

        return NextResponse.json({ contract, success: true }, { status: 200 });
    } catch (e) {
        console.error('[POST /api/contracts/[id]/complete error]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось завершить договор найма';
        const isClientError = msg.includes('не найден') ||
            msg.includes('нет к нему доступа') ||
            msg.includes('Только наймодатель') ||
            msg.includes('невозможно для договора');
        return NextResponse.json({ error: msg }, { status: isClientError ? 400 : 500 });
    }
}
