import { NextRequest, NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import type { DepositAction, IDepositDeduction } from '@/shared/types/contract';

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> | { id: string } },
) {
    const session = await loadSession();

    if (!session?.userId) {
        return NextResponse.json(
            { error: 'Требуется авторизация наймодателя' },
            { status: 401 },
        );
    }

    try {
        const resolvedParams = await params;
        const id = resolvedParams.id;
        const body = (await req.json().catch(() => ({}))) as {
            depositAction?: DepositAction;
            depositRefundAmount?: number;
            depositDeductions?: IDepositDeduction[];
            hostComment?: string | null;
        };

        const updatedContract = await ContractsRepo.confirmCheckout(
            id,
            {
                userId: session.userId,
                email: session.email || undefined,
            },
            body,
        );

        return NextResponse.json(
            {
                contract: updatedContract,
                checkoutData: updatedContract.checkoutData,
            },
            { status: 200 },
        );
    } catch (err) {
        console.error('[POST /api/checkout/[id]/confirm error]', err);
        const msg = err instanceof Error ? err.message : 'Не удалось подтвердить выселение';
        const status = msg.includes('только арендодатель')
            ? 403
            : msg.includes('не найден')
            ? 404
            : msg.includes('возможно только') || msg.includes('не может') || msg.includes('еще не отправил')
            ? 400
            : 500;
        return NextResponse.json({ error: msg }, { status });
    }
}
