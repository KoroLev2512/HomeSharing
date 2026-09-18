import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { getServiceClient } from '@/shared/utils/supabase/service';
import { AccessControlService } from '@/shared/lib/accessControlService';

/** PATCH /api/access/[id] — отозвать доступ */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const { reason } = (await req.json()) as { reason?: string };

    const supabase = getServiceClient();

    const { data: policy } = await supabase
        .from('access_policy')
        .select('id, guest_user_id, granted_by, device_id')
        .eq('id', id)
        .maybeSingle();

    if (!policy) return NextResponse.json({ error: 'Политика доступа не найдена' }, { status: 404 });

    // Только хост-создатель или администратор могут отозвать
    if (!session.isAdmin && policy.granted_by !== session.userId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await AccessControlService.revokeAccess({
        policyId: id,
        actorUserId: session.userId,
        reason: reason ?? 'manual_revoke',
    });

    return NextResponse.json({ ok: true });
}
