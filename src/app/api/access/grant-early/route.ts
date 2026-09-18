/**
 * Grant Early Access API — досрочное открытие доступа гостю владельцем (Epic 8, §4.3).
 *
 * POST /api/access/grant-early
 * Body: { contractId?: string; policyId?: string; note?: string }
 */

import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { AccessControlService } from '@/shared/lib/accessControlService';

export async function POST(req: Request) {
    try {
        const session = await loadSession();
        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = (await req.json()) as {
            contractId?: string;
            policyId?: string;
            note?: string;
        };

        const { contractId, policyId, note } = body;
        if (!contractId && !policyId) {
            return NextResponse.json(
                { error: 'Параметр contractId или policyId обязателен' },
                { status: 400 },
            );
        }

        const result = await AccessControlService.grantEarlyAccess({
            contractId,
            policyId,
            hostUserId: session.userId,
            note,
        });

        return NextResponse.json(result);
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Ошибка при открытии раннего доступа';
        const status = message.includes('только владелец') ? 403 : 400;
        return NextResponse.json({ error: message }, { status });
    }
}
