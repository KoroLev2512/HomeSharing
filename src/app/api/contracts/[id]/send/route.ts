import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { ContractsRepo } from '@/shared/lib/contractsRepo';

export async function POST(
    req: Request,
    props: { params: Promise<{ id: string }> }
) {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!session.isHost) return NextResponse.json({ error: 'Host access required' }, { status: 403 });

    const params = await props.params;
    const id = params.id;

    const url = new URL(req.url);
    const baseUrl = url.origin;

    try {
        const contract = await ContractsRepo.sendForSigning(id, session.userId, baseUrl);
        return NextResponse.json({ contract, success: true }, { status: 200 });
    } catch (e) {
        console.error('[POST /api/contracts/[id]/send error]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось отправить договор на подписание';
        const isClientError = msg.includes('не найден') ||
            msg.includes('недоступно') ||
            msg.includes('Не указано') ||
            msg.includes('Не указаны') ||
            msg.includes('должна быть') ||
            msg.includes('больше нуля') ||
            msg.includes('Только наймодатель');
        return NextResponse.json({ error: msg }, { status: isClientError ? 400 : 500 });
    }
}
