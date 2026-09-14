import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { InvitationsRepo } from '@/shared/lib/invitationsRepo';
import type { IInvitationCreateDraft } from '@/shared/types/invitation';

export async function GET(req: Request) {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!session.isHost) return NextResponse.json({ error: 'Host access required' }, { status: 403 });

    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || undefined;

    try {
        const invitations = await InvitationsRepo.listByHost(session.userId, status);
        return NextResponse.json({ invitations }, { status: 200 });
    } catch (e) {
        console.error('[GET /api/host/invitations]', e);
        return NextResponse.json({ error: 'Failed to load invitations' }, { status: 500 });
    }
}

export async function POST(req: Request) {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!session.isHost) return NextResponse.json({ error: 'Host access required' }, { status: 403 });

    let body: any;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const { listingId, tenantEmail, tenantName, role, startDate, endDate, comment, price, deposit, prepayment } = body || {};

    if (!listingId || typeof listingId !== 'string') {
        return NextResponse.json({ error: 'Выберите объект недвижимости' }, { status: 400 });
    }

    if (!tenantEmail || typeof tenantEmail !== 'string' || !tenantEmail.includes('@')) {
        return NextResponse.json({ error: 'Укажите корректный email приглашаемого жильца' }, { status: 400 });
    }

    const draft: IInvitationCreateDraft = {
        listingId,
        tenantEmail: tenantEmail.trim().toLowerCase(),
        tenantName: typeof tenantName === 'string' ? tenantName.trim() : undefined,
        role: role === 'guest' ? 'guest' : 'tenant',
        startDate: startDate || null,
        endDate: endDate || null,
        comment: comment || null,
        price: typeof price === 'number' ? price : price ? Number(price) : undefined,
        deposit: typeof deposit === 'number' ? deposit : deposit ? Number(deposit) : undefined,
        prepayment: typeof prepayment === 'number' ? prepayment : prepayment ? Number(prepayment) : undefined,
    };

    const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';

    try {
        const invitation = await InvitationsRepo.create(draft, session.userId, 'Владелец', baseUrl);
        return NextResponse.json({ invitation }, { status: 201 });
    } catch (e) {
        console.error('[POST /api/host/invitations]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось создать приглашение';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
