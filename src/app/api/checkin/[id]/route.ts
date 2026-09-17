import { NextRequest, NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { CheckinGuidesRepo } from '@/shared/lib/checkinGuidesRepo';

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> | { id: string } },
) {
    const session = await loadSession();
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token') || undefined;

    if (!session && !token) {
        return NextResponse.json(
            { error: 'Требуется авторизация или персональный токен заселения' },
            { status: 401 },
        );
    }

    try {
        const resolvedParams = await params;
        const id = resolvedParams.id;

        const data = await CheckinGuidesRepo.getCheckinHubData(id, {
            userId: session?.userId,
            email: session?.email || undefined,
            isHost: session?.isHost,
            token,
        });

        return NextResponse.json(data, { status: 200 });
    } catch (err) {
        console.error('[GET /api/checkin/[id] error]', err);
        const msg = err instanceof Error ? err.message : 'Не удалось загрузить данные заселения';
        const status = msg.includes('нет доступа')
            ? 403
            : msg.includes('не найден')
            ? 404
            : 500;
        return NextResponse.json({ error: msg }, { status });
    }
}
