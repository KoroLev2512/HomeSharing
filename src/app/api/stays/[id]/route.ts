/**
 * Stay Details API — получение полной информации о текущем проживании (Epic 9, §4.3 диплома).
 *
 * GET /api/stays/[id]?token=...
 */

import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { StayManagementService } from '@/shared/lib/stayManagementService';

export async function GET(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const { searchParams } = new URL(req.url);
        const queryToken = searchParams.get('token') || undefined;

        const session = await loadSession();

        const actor = {
            userId: session?.userId,
            email: session?.email,
            token: queryToken,
            isHost: session?.isHost,
            isAdmin: session?.isAdmin,
        };

        const stay = await StayManagementService.getStayDetails(id, actor);

        return NextResponse.json({ stay });
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Ошибка при загрузке информации о проживании';
        const status = message.includes('нет прав') ? 403 : message.includes('не найден') ? 404 : 500;
        return NextResponse.json({ error: message }, { status });
    }
}
