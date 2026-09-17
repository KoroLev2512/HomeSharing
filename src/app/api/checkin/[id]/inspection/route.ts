import { NextRequest, NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import type { IInspectionRoom, IInspectionDefect, IInspectionMeters } from '@/shared/types/contract';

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
            propertyTitle: contract.propertyData?.title,
            arrivalData: contract.arrivalData || null,
            inspectionData: contract.inspectionData || null,
        });
    } catch (err) {
        console.error('[GET /api/checkin/[id]/inspection error]', err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : 'Не удалось загрузить акт осмотра' },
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
            { error: 'Требуется авторизация или персональный токен заселения' },
            { status: 401 },
        );
    }

    try {
        const resolvedParams = await params;
        const id = resolvedParams.id;
        const body = (await req.json().catch(() => ({}))) as {
            roomsPhotos?: IInspectionRoom[];
            metersData?: IInspectionMeters | null;
            defects?: IInspectionDefect[];
            generalComment?: string | null;
        };

        const updatedContract = await ContractsRepo.saveInspection(
            id,
            {
                userId: session?.userId,
                email: session?.email || undefined,
                token,
            },
            {
                roomsPhotos: body.roomsPhotos || [],
                metersData: body.metersData || null,
                defects: body.defects || [],
                generalComment: body.generalComment || null,
            },
        );

        return NextResponse.json(
            {
                success: true,
                inspectionData: updatedContract.inspectionData,
            },
            { status: 200 },
        );
    } catch (err) {
        console.error('[POST /api/checkin/[id]/inspection error]', err);
        const msg = err instanceof Error ? err.message : 'Не удалось сохранить акт фотофиксации';
        const status = msg.includes('нет доступа')
            ? 403
            : msg.includes('не найден')
            ? 404
            : msg.includes('необходимо') || msg.includes('только для подписанного') || msg.includes('прикрепить')
            ? 400
            : 500;
        return NextResponse.json({ error: msg }, { status });
    }
}
