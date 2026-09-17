import { NextRequest, NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { ContractsRepo } from '@/shared/lib/contractsRepo';

export async function POST(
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
        const body = (await req.json().catch(() => ({}))) as {
            coordinates?: { latitude: number; longitude: number; accuracy?: number } | null;
            note?: string | null;
        };

        const updatedContract = await ContractsRepo.confirmArrival(
            id,
            {
                userId: session?.userId,
                email: session?.email || undefined,
                token,
            },
            {
                coordinates: body.coordinates || null,
                note: body.note || null,
            },
        );

        return NextResponse.json(
            {
                success: true,
                arrivalData: updatedContract.arrivalData,
            },
            { status: 200 },
        );
    } catch (err) {
        console.error('[POST /api/checkin/[id]/arrival error]', err);
        const msg = err instanceof Error ? err.message : 'Не удалось зафиксировать прибытие';
        const status = msg.includes('нет доступа')
            ? 403
            : msg.includes('не найден')
            ? 404
            : msg.includes('доступно только') || msg.includes('только для подписанного')
            ? 400
            : 500;
        return NextResponse.json({ error: msg }, { status });
    }
}
