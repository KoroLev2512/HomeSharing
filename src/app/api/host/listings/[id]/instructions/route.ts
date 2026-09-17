import { NextRequest, NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { CheckinGuidesRepo } from '@/shared/lib/checkinGuidesRepo';
import type { AccessType, ICheckinGuideInput } from '@/shared/types/checkin';

const VALID_ACCESS_TYPES: AccessType[] = ['smart_lock', 'keybox', 'concierge', 'custom'];

export async function GET(
    _req: NextRequest,
    { params }: { params: Promise<{ id: string }> | { id: string } },
) {
    const session = await loadSession();
    if (!session) {
        return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });
    }

    if (!session.isHost && !session.isAdmin) {
        return NextResponse.json({ error: 'Доступ разрешен только арендодателям' }, { status: 403 });
    }

    try {
        const resolvedParams = await params;
        const listingId = resolvedParams.id;
        const guide = await CheckinGuidesRepo.getByListingId(listingId, session.userId);
        return NextResponse.json({ guide }, { status: 200 });
    } catch (err) {
        console.error('[GET /api/host/listings/[id]/instructions error]', err);
        const msg = err instanceof Error ? err.message : 'Не удалось загрузить инструкции';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}

export async function PUT(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> | { id: string } },
) {
    const session = await loadSession();
    if (!session) {
        return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });
    }

    if (!session.isHost && !session.isAdmin) {
        return NextResponse.json({ error: 'Доступ разрешен только арендодателям' }, { status: 403 });
    }

    try {
        const resolvedParams = await params;
        const listingId = resolvedParams.id;
        const body = (await req.json()) as ICheckinGuideInput;

        if (!body.accessType || !VALID_ACCESS_TYPES.includes(body.accessType)) {
            return NextResponse.json(
                { error: 'Необходимо указать корректный тип доступа (умный замок, сейф, консьерж или индивидуальный)' },
                { status: 400 },
            );
        }

        const guide = await CheckinGuidesRepo.upsertGuide(listingId, session.userId, body);
        return NextResponse.json({ guide }, { status: 200 });
    } catch (err) {
        console.error('[PUT /api/host/listings/[id]/instructions error]', err);
        const msg = err instanceof Error ? err.message : 'Не удалось сохранить инструкции';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
