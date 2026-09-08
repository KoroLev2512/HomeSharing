import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { InvitationsRepo } from '@/shared/lib/invitationsRepo';
import { getServiceClient } from '@/shared/utils/supabase/service';

export async function GET() {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const supabase = getServiceClient();
        const { data: user } = await supabase
            .from('User')
            .select('email')
            .eq('id', session.userId)
            .maybeSingle();

        const email = user?.email || '';
        if (!email) {
            return NextResponse.json({ invitations: [] }, { status: 200 });
        }

        const invitations = await InvitationsRepo.listByTenant(email, session.userId);
        return NextResponse.json({ invitations }, { status: 200 });
    } catch (e) {
        console.error('[GET /api/invitations/my]', e);
        return NextResponse.json({ error: 'Failed to load user invitations' }, { status: 500 });
    }
}
