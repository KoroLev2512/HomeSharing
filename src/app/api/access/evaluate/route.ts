/**
 * Access Evaluation API — проверка готовности доступа и безопасная выдача ключей (Epic 8, §4.3).
 *
 * GET /api/access/evaluate?contractId=...&bookingId=...&token=...
 */

import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { AccessControlService } from '@/shared/lib/accessControlService';

export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const contractId = searchParams.get('contractId') || undefined;
        const bookingId = searchParams.get('bookingId') || undefined;
        const queryToken = searchParams.get('token') || undefined;

        if (!contractId && !bookingId) {
            return NextResponse.json(
                { error: 'Параметр contractId или bookingId обязателен' },
                { status: 400 },
            );
        }

        const session = await loadSession();

        const actor = {
            userId: session?.userId,
            email: session?.email,
            token: queryToken,
            isHost: session?.isHost,
            isAdmin: session?.isAdmin,
        };

        const result = await AccessControlService.evaluateAccess({
            contractId,
            bookingId,
            actor,
        });

        return NextResponse.json(result);
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Ошибка при проверке доступа';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
