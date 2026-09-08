import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { HostListingsRepo } from '@/shared/lib/hostListingsRepo';
import type { ListingStatus } from '@/shared/types/listing';

const VALID_STATUSES: ListingStatus[] = ['active', 'occupied', 'maintenance', 'archived', 'draft'];

export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
    const params = await props.params;
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!session.isHost) return NextResponse.json({ error: 'Host access required' }, { status: 403 });

    let body: any;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const status = body?.status as ListingStatus;
    if (!status || !VALID_STATUSES.includes(status)) {
        return NextResponse.json(
            { error: `Недопустимый статус. Доступные: ${VALID_STATUSES.join(', ')}` },
            { status: 400 },
        );
    }

    try {
        const updated = await HostListingsRepo.setStatus(params.id, session.userId, status);
        if (!updated) {
            return NextResponse.json({ error: 'Объявление не найдено или нет прав' }, { status: 404 });
        }
        return NextResponse.json({ listing: updated }, { status: 200 });
    } catch (e) {
        console.error('[PATCH /api/host/listings/[id]/status]', e);
        return NextResponse.json({ error: 'Не удалось обновить статус объявления' }, { status: 500 });
    }
}
