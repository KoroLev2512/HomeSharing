import crypto from 'crypto';
import { createId } from '@paralleldrive/cuid2';
import { getServiceClient } from '@/shared/utils/supabase/service';
import type { IInvitation, IInvitationCreateDraft, IInvitationStatusHistoryItem, InvitationStatus } from '@/shared/types/invitation';
import { sendInvitationEmail, sendInvitationDeclinedEmail } from '@/shared/lib/mailer';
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
    price?: number | string | null;
    deposit?: number | string | null;
    prepayment?: number | string | null;
    contract_signed?: boolean | null;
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

    const listingPrice = row.listings ? Number(row.listings.price) : 0;
    const finalPrice = row.price !== undefined && row.price !== null ? Number(row.price) : listingPrice;
    const finalDeposit = row.deposit !== undefined && row.deposit !== null ? Number(row.deposit) : listingPrice;
    const finalPrepayment = row.prepayment !== undefined && row.prepayment !== null ? Number(row.prepayment) : 0;
    const contractSigned = Boolean(row.contract_signed);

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
        price: finalPrice,
        deposit: finalDeposit,
        prepayment: finalPrepayment,
        contractSigned,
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

        const insertPayload: Record<string, any> = {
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
            price: draft.price ?? Number(listing.price),
            deposit: draft.deposit ?? Number(listing.price),
            prepayment: draft.prepayment ?? 0,
            contract_signed: false,
            expires_at: expiresAt,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        let createdRow: any = null;
        let insertError: any = null;

        const res = await supabase
            .from('invitations')
            .insert(insertPayload)
            .select('*, listings:listing_id(id, title, address, city, price, images)')
            .maybeSingle();

        createdRow = res.data;
        insertError = res.error;

        // Если в БД ещё нет новых колонок — повторяем вставку без них
        if (insertError) {
            delete insertPayload.price;
            delete insertPayload.deposit;
            delete insertPayload.prepayment;
            delete insertPayload.contract_signed;

            const retryRes = await supabase
                .from('invitations')
                .insert(insertPayload)
                .select('*, listings:listing_id(id, title, address, city, price, images)')
                .single();

            createdRow = retryRes.data;
            insertError = retryRes.error;
        }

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
        const inv = rowToInvitation(data as InvitationRow);

        // Загружаем историю изменений статусов из аудит-журнала RentalEventLog
        try {
            const rawEvents = await RentalEventLog.getByAggregate('invitation', id, 100);
            const history: IInvitationStatusHistoryItem[] = rawEvents
                .map((ev) => {
                    let title = 'Событие приглашения';
                    let description = '';
                    switch (ev.event_type) {
                        case 'invitation.created':
                            title = 'Приглашение создано и отправлено';
                            description = `Отправлено на email ${inv.tenantEmail}`;
                            break;
                        case 'invitation.opened':
                            title = 'Приглашение открыто арендатором';
                            description = 'Арендатор перешёл по ссылке приглашения';
                            break;
                        case 'invitation.resent':
                            title = 'Приглашение отправлено повторно';
                            description = 'Срок действия приглашения продлён на 7 дней';
                            break;
                        case 'invitation.accepted':
                            title = 'Приглашение принято';
                            description = 'Арендатор подтвердил участие и принял условия';
                            break;
                        case 'invitation.declined':
                            title = 'Приглашение отклонено';
                            description = 'Арендатор отклонил приглашение';
                            break;
                        case 'invitation.cancelled':
                            title = 'Приглашение отозвано владельцем';
                            description = 'Ссылка заблокирована, действие приглашения прекращено';
                            break;
                        default:
                            title = ev.event_type;
                            break;
                    }

                    return {
                        id: ev.id,
                        eventType: ev.event_type,
                        title,
                        occurredAt: ev.occurred_at,
                        description,
                        actorUserId: ev.actor_user_id,
                    };
                })
                .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

            // Если записей в аудит-журнале ещё нет, формируем стартовое событие о создании
            if (history.length === 0) {
                history.push({
                    id: `initial-${inv.id}`,
                    eventType: 'invitation.created',
                    title: 'Приглашение создано и отправлено',
                    occurredAt: inv.createdAt,
                    description: `Отправлено на email ${inv.tenantEmail}`,
                    actorUserId: inv.hostUserId,
                });
            }

            inv.history = history;
        } catch (e) {
            console.error('[InvitationsRepo.getById history error]', e);
            inv.history = [];
        }

        return inv;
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

        // 1. Проверяем существование приглашения и статус договора
        const existing = await this.getById(id, hostUserId);
        if (!existing) {
            throw new Error('Приглашение не найдено');
        }

        if (existing.status === 'cancelled') {
            throw new Error('Приглашение уже отозвано');
        }

        // Ограничение: после подписания договора отзыв недоступен!
        if (existing.contractSigned) {
            throw new Error('Невозможно отозвать приглашение: договор аренды уже подписан');
        }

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
            throw new Error('Не удалось отозвать приглашение');
        }

        void RentalEventLog.write({
            eventType: 'invitation.cancelled',
            aggregateType: 'invitation',
            aggregateId: id,
            actorUserId: hostUserId,
            payload: { invitationId: id, tenantEmail: existing.tenantEmail },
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

        // 1. Фиксация в аудит-журнале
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

        // 2. Уведомление владельца в системе
        try {
            await supabase.from('notifications').insert({
                user_id: existing.hostUserId,
                type: 'invitation_declined',
                title: 'Отказ от приглашения',
                body: `Арендатор ${existing.tenantName || existing.tenantEmail} отказался от приглашения`,
                link: `/host/invitations/${existing.id}`,
            });
        } catch (notifErr) {
            console.warn('[InvitationsRepo.decline] Failed to create in-app notification for host:', notifErr);
        }

        // 3. Email-уведомление владельцу
        if (existing.host?.email) {
            const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
            void sendInvitationDeclinedEmail(existing.host.email, {
                propertyTitle: existing.listing?.title || 'Объект недвижимости',
                tenantName: existing.tenantName,
                tenantEmail: existing.tenantEmail,
                hostName: existing.host?.name || 'Владелец помещения',
                invitationUrl: `${baseUrl}/host/invitations/${existing.id}`,
            });
        }

        return rowToInvitation(data as InvitationRow);
    }
}
