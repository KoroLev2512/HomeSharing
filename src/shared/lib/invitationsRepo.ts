import crypto from 'crypto';
import { createId } from '@paralleldrive/cuid2';
import { getServiceClient } from '@/shared/utils/supabase/service';
import type { IInvitation, IInvitationCreateDraft, InvitationStatus } from '@/shared/types/invitation';
import { sendInvitationEmail } from '@/shared/lib/mailer';
import { RentalEventLog } from '@/shared/lib/rentalEventLog';

interface InvitationRow {
    id: string;
    host_user_id: string;
    listing_id: string;
    tenant_email: string;
    tenant_name: string | null;
    tenant_user_id: string | null;
    role: string;
    status: string;
    token: string;
    start_date: string | null;
    end_date: string | null;
    comment: string | null;
    expires_at: string;
    created_at: string;
    updated_at: string;
    listings?: {
        id: string;
        title: string;
        address: string;
        city: string;
        price: number;
        images: string[] | null;
    } | null;
    host?: {
        id: string;
        name: string | null;
        email: string;
    } | null;
}

const rowToInvitation = (row: InvitationRow): IInvitation => {
    let computedStatus = row.status as InvitationStatus;
    if ((computedStatus === 'pending' || computedStatus === 'opened') && new Date(row.expires_at) < new Date()) {
        computedStatus = 'expired';
    }

    return {
        id: row.id,
        hostUserId: row.host_user_id,
        listingId: row.listing_id,
        tenantEmail: row.tenant_email,
        tenantName: row.tenant_name,
        tenantUserId: row.tenant_user_id,
        role: (row.role as any) || 'tenant',
        status: computedStatus,
        token: row.token,
        startDate: row.start_date,
        endDate: row.end_date,
        comment: row.comment,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        listing: row.listings ? {
            id: row.listings.id,
            title: row.listings.title,
            address: row.listings.address,
            city: row.listings.city,
            price: Number(row.listings.price),
            images: row.listings.images ?? [],
        } : null,
        host: row.host ? {
            id: row.host.id,
            name: row.host.name,
            email: row.host.email,
        } : null,
    };
};

export class InvitationsRepo {
    static async create(
        draft: IInvitationCreateDraft,
        hostUserId: string,
        hostName: string,
        baseUrl: string,
    ): Promise<IInvitation> {
        const supabase = getServiceClient();

        // 1. Проверяем, что помещение принадлежит данному владельцу
        const { data: listing, error: listingError } = await supabase
            .from('listings')
            .select('id, title, address, city, price, images')
            .eq('id', draft.listingId)
            .eq('user_id', hostUserId)
            .maybeSingle();

        if (listingError || !listing) {
            throw new Error('Помещение не найдено или у вас нет прав на его управление');
        }

        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(); // 7 дней
        const invitationId = createId();

        const insertPayload = {
            id: invitationId,
            host_user_id: hostUserId,
            listing_id: draft.listingId,
            tenant_email: draft.tenantEmail.toLowerCase().trim(),
            tenant_name: draft.tenantName?.trim() || null,
            role: draft.role || 'tenant',
            status: 'pending',
            token,
            start_date: draft.startDate || null,
            end_date: draft.endDate || null,
            comment: draft.comment?.trim() || null,
            expires_at: expiresAt,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        const { data: createdRow, error: insertError } = await supabase
            .from('invitations')
            .insert(insertPayload)
            .select('*, listings:listing_id(id, title, address, city, price, images)')
            .single();

        if (insertError || !createdRow) {
            console.error('[INVITATIONS_CREATE_ERROR]', insertError);
            throw new Error('Не удалось создать приглашение в базе данных');
        }

        // Фиксация события в аудит-журнале
        void RentalEventLog.write({
            eventType: 'invitation.created',
            aggregateType: 'invitation',
            aggregateId: invitationId,
            actorUserId: hostUserId,
            payload: {
                listingId: draft.listingId,
                tenantEmail: draft.tenantEmail,
                startDate: draft.startDate,
                endDate: draft.endDate,
            },
        });

        // Отправка email
        const inviteLink = `${baseUrl}/invitations/${token}`;
        void sendInvitationEmail(draft.tenantEmail.trim(), {
            propertyTitle: listing.title,
            address: `${listing.city}, ${listing.address}`,
            inviteLink,
            hostName: hostName || 'Владелец помещения',
            role: draft.role,
            startDate: draft.startDate,
            endDate: draft.endDate,
            comment: draft.comment,
        });

        return rowToInvitation(createdRow as InvitationRow);
    }

    static async listByHost(hostUserId: string, statusFilter?: string): Promise<IInvitation[]> {
        const supabase = getServiceClient();
        let query = supabase
            .from('invitations')
            .select('*, listings:listing_id(id, title, address, city, price, images)')
            .eq('host_user_id', hostUserId)
            .order('created_at', { ascending: false });

        if (statusFilter && statusFilter !== 'all') {
            query = query.eq('status', statusFilter);
        }

        const { data, error } = await query;
        if (error) {
            console.error('[INVITATIONS_LIST_ERROR]', error);
            // Если таблица ещё не создана, отдаём пустой массив
            return [];
        }

        return (data ?? []).map((row) => rowToInvitation(row as InvitationRow));
    }

    static async listByTenant(email: string, userId?: string): Promise<IInvitation[]> {
        const supabase = getServiceClient();
        const normalizedEmail = email.toLowerCase().trim();
        let query = supabase
            .from('invitations')
            .select('*, listings:listing_id(id, title, address, city, price, images), host:host_user_id(id, name, email)')
            .or(`tenant_email.eq.${normalizedEmail}${userId ? `,tenant_user_id.eq.${userId}` : ''}`)
            .order('created_at', { ascending: false });

        const { data, error } = await query;
        if (error) {
            console.error('[INVITATIONS_TENANT_LIST_ERROR]', error);
            return [];
        }

        return (data ?? []).map((row) => rowToInvitation(row as InvitationRow));
    }

    static async getById(id: string, hostUserId: string): Promise<IInvitation | null> {
        const supabase = getServiceClient();
        const { data, error } = await supabase
            .from('invitations')
            .select('*, listings:listing_id(id, title, address, city, price, images), host:host_user_id(id, name, email)')
            .eq('id', id)
            .eq('host_user_id', hostUserId)
            .maybeSingle();

        if (error || !data) return null;
        return rowToInvitation(data as InvitationRow);
    }

    static async getByToken(token: string): Promise<IInvitation | null> {
        const supabase = getServiceClient();
        const { data, error } = await supabase
            .from('invitations')
            .select('*, listings:listing_id(id, title, address, city, price, images), host:host_user_id(id, name, email)')
            .eq('token', token)
            .maybeSingle();

        if (error || !data) return null;

        // Если статус pending и срок не истёк — фиксируем открытие приглашения
        if (data.status === 'pending' && new Date(data.expires_at) >= new Date()) {
            const now = new Date().toISOString();
            await supabase
                .from('invitations')
                .update({ status: 'opened', updated_at: now })
                .eq('id', data.id);
            data.status = 'opened';
            data.updated_at = now;

            void RentalEventLog.write({
                eventType: 'invitation.opened',
                aggregateType: 'invitation',
                aggregateId: data.id,
                actorUserId: data.tenant_email,
                payload: {
                    listingId: data.listing_id,
                    openedAt: now,
                },
            });
        }

        return rowToInvitation(data as InvitationRow);
    }

    static async resend(id: string, hostUserId: string, baseUrl: string): Promise<IInvitation> {
        const supabase = getServiceClient();
        const { data: inv, error: findError } = await supabase
            .from('invitations')
            .select('*, listings:listing_id(id, title, address, city, price, images), host:host_user_id(id, name, email)')
            .eq('id', id)
            .eq('host_user_id', hostUserId)
            .maybeSingle();

        if (findError || !inv) {
            throw new Error('Приглашение не найдено');
        }

        const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const { data: updated, error: updateError } = await supabase
            .from('invitations')
            .update({
                expires_at: newExpiresAt,
                status: 'pending',
                updated_at: new Date().toISOString(),
            })
            .eq('id', id)
            .select('*, listings:listing_id(id, title, address, city, price, images), host:host_user_id(id, name, email)')
            .single();

        if (updateError || !updated) {
            throw new Error('Не удалось обновить приглашение');
        }

        void RentalEventLog.write({
            eventType: 'invitation.resent',
            aggregateType: 'invitation',
            aggregateId: id,
            actorUserId: hostUserId,
            payload: { tenantEmail: inv.tenant_email },
        });

        const inviteLink = `${baseUrl}/invitations/${inv.token}`;
        void sendInvitationEmail(inv.tenant_email, {
            propertyTitle: inv.listings?.title || 'Объект недвижимости',
            address: inv.listings ? `${inv.listings.city}, ${inv.listings.address}` : '',
            inviteLink,
            hostName: inv.host?.name || 'Владелец помещения',
            role: inv.role,
            startDate: inv.start_date,
            endDate: inv.end_date,
            comment: inv.comment,
        });

        return rowToInvitation(updated as InvitationRow);
    }

    static async cancel(id: string, hostUserId: string): Promise<IInvitation> {
        const supabase = getServiceClient();
        const { data, error } = await supabase
            .from('invitations')
            .update({
                status: 'cancelled',
                updated_at: new Date().toISOString(),
            })
            .eq('id', id)
            .eq('host_user_id', hostUserId)
            .select('*, listings:listing_id(id, title, address, city, price, images)')
            .maybeSingle();

        if (error || !data) {
            throw new Error('Не удалось отменить приглашение');
        }

        void RentalEventLog.write({
            eventType: 'invitation.cancelled',
            aggregateType: 'invitation',
            aggregateId: id,
            actorUserId: hostUserId,
            payload: { invitationId: id },
        });

        return rowToInvitation(data as InvitationRow);
    }

    static async accept(token: string, tenantUserId?: string | null): Promise<IInvitation> {
        const supabase = getServiceClient();
        const existing = await this.getByToken(token);
        if (!existing) throw new Error('Приглашение не найдено');

        if (existing.status !== 'pending' && existing.status !== 'opened') {
            throw new Error(`Приглашение не может быть принято (текущий статус: ${existing.status})`);
        }

        const now = new Date().toISOString();
        const updatePayload: Record<string, any> = {
            status: 'accepted',
            updated_at: now,
        };
        if (tenantUserId) {
            updatePayload.tenant_user_id = tenantUserId;
        }

        const { data, error } = await supabase
            .from('invitations')
            .update(updatePayload)
            .eq('token', token)
            .select('*, listings:listing_id(id, title, address, city, price, images), host:host_user_id(id, name, email)')
            .single();

        if (error || !data) {
            throw new Error('Не удалось обновить статус приглашения');
        }

        // Обновляем статус помещения на 'occupied'
        if (existing.listingId) {
            await supabase
                .from('listings')
                .update({ status: 'occupied' })
                .eq('id', existing.listingId);
        }

        // Записываем событие в аудит-журнал
        void RentalEventLog.write({
            eventType: 'invitation.accepted',
            aggregateType: 'invitation',
            aggregateId: existing.id,
            actorUserId: tenantUserId || existing.tenantEmail,
            payload: {
                listingId: existing.listingId,
                tenantUserId,
                acceptedAt: now,
            },
        });

        return rowToInvitation(data as InvitationRow);
    }

    static async decline(token: string): Promise<IInvitation> {
        const supabase = getServiceClient();
        const existing = await this.getByToken(token);
        if (!existing) throw new Error('Приглашение не найдено');

        if (existing.status !== 'pending' && existing.status !== 'opened') {
            throw new Error(`Приглашение не может быть отклонено (текущий статус: ${existing.status})`);
        }

        const now = new Date().toISOString();
        const { data, error } = await supabase
            .from('invitations')
            .update({
                status: 'declined',
                updated_at: now,
            })
            .eq('token', token)
            .select('*, listings:listing_id(id, title, address, city, price, images), host:host_user_id(id, name, email)')
            .single();

        if (error || !data) {
            throw new Error('Не удалось отклонить приглашение');
        }

        void RentalEventLog.write({
            eventType: 'invitation.declined',
            aggregateType: 'invitation',
            aggregateId: existing.id,
            actorUserId: existing.tenantEmail,
            payload: {
                listingId: existing.listingId,
                declinedAt: now,
            },
        });

        return rowToInvitation(data as InvitationRow);
    }
}
