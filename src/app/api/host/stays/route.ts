/**
 * Host Stays Monitoring API — список активных проживаний для владельца (Epic 9, §4.3 диплома).
 *
 * GET /api/host/stays?filter=all|living|upcoming|checkout_pending|completed
 */

import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { StayManagementService } from '@/shared/lib/stayManagementService';
import type { IHostStayFilter } from '@/shared/types/stay';

export async function GET(req: Request) {
    try {
        const session = await loadSession();
        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!session.isHost && !session.isAdmin) {
            return NextResponse.json({ error: 'Доступ разрешен только наймодателям' }, { status: 403 });
        }

        const { searchParams } = new URL(req.url);
        const filter = (searchParams.get('filter') as IHostStayFilter) || 'all';

        const stays = await StayManagementService.listHostStays(session.userId, filter);

        return NextResponse.json({ stays });
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Ошибка при загрузке списка проживаний';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
