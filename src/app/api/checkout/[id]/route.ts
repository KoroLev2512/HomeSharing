import { NextRequest, NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import type { IInspectionRoom, IInspectionMeters, KeysReturnMethod } from '@/shared/types/contract';

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> | { id: string } },
) {
    const session = await loadSession();
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token') || undefined;

    if (!session && !token) {
        return NextResponse.json(
            { error: 'Требуется авторизация или персональный токен договора' },
            { status: 401 },
        );
    }

    try {
        const resolvedParams = await params;
        const id = resolvedParams.id;

        let contract = await ContractsRepo.getById(id).catch(() => null);
        if (!contract && token) {
            contract = await ContractsRepo.getByInvitationToken(token).catch(() => null);
        }

        if (!contract) {
            return NextResponse.json({ error: 'Договор найма не найден' }, { status: 404 });
        }

        const isTenant =
            (session?.userId && contract.tenantUserId === session.userId) ||
            (session?.email && contract.tenantEmail?.toLowerCase() === session.email.toLowerCase());
        const isHost = session?.userId && contract.hostUserId === session.userId;
        const isTokenValid = Boolean(
            token && (contract.invitationId === token || contract.id === token),
        );

        if (!isTenant && !isHost && !isTokenValid) {
            return NextResponse.json({ error: 'У вас нет доступа к данному договору' }, { status: 403 });
        }

        return NextResponse.json({
            contractId: contract.id,
            contractNumber: contract.contractNumber,
            status: contract.status,
            startDate: contract.startDate,
            endDate: contract.endDate,
            checkInTime: contract.checkInTime,
            checkOutTime: contract.checkOutTime,
            propertyData: contract.propertyData,
            arrivalData: contract.arrivalData || null,
            inspectionData: contract.inspectionData || null,
            checkoutData: contract.checkoutData || null,
        });
    } catch (err) {
        console.error('[GET /api/checkout/[id] error]', err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : 'Не удалось загрузить данные выселения' },
            { status: 500 },
        );
    }
}

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> | { id: string } },
) {
    const session = await loadSession();
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token') || undefined;

    if (!session && !token) {
        return NextResponse.json(
            { error: 'Требуется авторизация или персональный токен договора' },
            { status: 401 },
        );
    }

    try {
        const resolvedParams = await params;
        const id = resolvedParams.id;
        const body = (await req.json().catch(() => ({}))) as {
            roomsPhotos?: IInspectionRoom[];
            metersData?: IInspectionMeters | null;
            keysReturnMethod?: KeysReturnMethod;
            keysReturnNote?: string | null;
            guestComment?: string | null;
        };

        if (!body.keysReturnMethod) {
            return NextResponse.json(
                { error: 'Укажите способ возврата ключей' },
                { status: 400 },
            );
        }

        const updatedContract = await ContractsRepo.submitCheckoutReport(
            id,
            {
                userId: session?.userId,
                email: session?.email || undefined,
                token,
            },
            {
                roomsPhotos: body.roomsPhotos || [],
                metersData: body.metersData || null,
                keysReturnMethod: body.keysReturnMethod,
                keysReturnNote: body.keysReturnNote || null,
                guestComment: body.guestComment || null,
            },
        );

        return NextResponse.json(updatedContract.checkoutData, { status: 200 });
    } catch (err) {
        console.error('[POST /api/checkout/[id] error]', err);
        const msg = err instanceof Error ? err.message : 'Не удалось сохранить отчет о выселении';
        const status = msg.includes('нет доступа')
            ? 403
            : msg.includes('не найден')
            ? 404
            : msg.includes('возможна только') || msg.includes('Укажите') || msg.includes('прикрепить')
            ? 400
            : 500;
        return NextResponse.json({ error: msg }, { status });
    }
}
