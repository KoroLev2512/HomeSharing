import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { InvitationsRepo } from '@/shared/lib/invitationsRepo';

export async function GET(req: Request, props: { params: Promise<{ token: string }> }) {
    const params = await props.params;
    const token = params.token;

    if (!token) {
        return NextResponse.json({ error: 'Токен приглашения отсутствует' }, { status: 400 });
    }

    try {
        const invitation = await InvitationsRepo.getByToken(token);
        if (!invitation) {
            return NextResponse.json({ error: 'Приглашение не найдено' }, { status: 404 });
        }
        return NextResponse.json({ invitation }, { status: 200 });
    } catch (e) {
        console.error('[GET /api/invitations/[token]]', e);
        return NextResponse.json({ error: 'Ошибка при загрузке данных приглашения' }, { status: 500 });
    }
}

export async function POST(req: Request, props: { params: Promise<{ token: string }> }) {
    const params = await props.params;
    const token = params.token;

    if (!token) {
        return NextResponse.json({ error: 'Токен приглашения отсутствует' }, { status: 400 });
    }

    let body: any;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const action = body?.action; // 'accept' | 'decline'
    if (action !== 'accept' && action !== 'decline') {
        return NextResponse.json({ error: 'Действие должно быть accept или decline' }, { status: 400 });
    }

    const session = await loadSession();

    try {
        if (action === 'accept') {
            const invitation = await InvitationsRepo.accept(token, session?.userId || null);
            return NextResponse.json({ invitation, success: true, message: 'Приглашение успешно принято' }, { status: 200 });
        } else {
            const invitation = await InvitationsRepo.decline(token);
            return NextResponse.json({ invitation, success: true, message: 'Приглашение отклонено' }, { status: 200 });
        }
    } catch (e) {
        console.error('[POST /api/invitations/[token]]', e);
        const msg = e instanceof Error ? e.message : 'Не удалось обработать ответ на приглашение';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
