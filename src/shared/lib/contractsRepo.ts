import { createId } from '@paralleldrive/cuid2';
import { getServiceClient } from '@/shared/utils/supabase/service';
import type {
    IContract,
    IContractDraftInput,
    IContractPartyData,
    IContractPropertyData,
    IContractSignature,
    IContractCancellation,
    IContractCompletion,
    IContractTermination,
    ICheckinArrival,
    ICheckinInspection,
    IInspectionRoom,
    IInspectionDefect,
    IInspectionMeters,
    ICheckoutReport,
    KeysReturnMethod,
    DepositAction,
    IDepositDeduction,
    ContractStatus,
    LegalMode,
} from '@/shared/types/contract';
import { RentalEventLog } from '@/shared/lib/rentalEventLog';
import {
    sendContractSentForSigningEmail,
    sendContractSigningOtpEmail,
    sendContractPartySignedEmail,
    sendContractFullySignedEmail,
    sendContractDeclinedEmail,
    sendContractMoveInCancelledEmail,
    sendContractActivatedEmail,
    sendContractCompletedEmail,
    sendGuestArrivedEmail,
    sendCheckinInspectionEmail,
    sendGuestCheckoutReportEmail,
    sendCheckoutConfirmedEmail,
} from '@/shared/lib/mailer';

interface ContractRow {
    id: string;
    contract_number: string;
    invitation_id: string | null;
    listing_id: string;
    host_user_id: string;
    tenant_user_id: string | null;
    tenant_email: string;
    status: string;
    host_data: Record<string, any>;
    tenant_data: Record<string, any>;
    property_data: Record<string, any>;
    start_date: string;
    end_date: string;
    check_in_time: string;
    check_out_time: string;
    price: number | string;
    deposit: number | string;
    prepayment: number | string;
    payment_day: number;
    deposit_return_days: number;
    utilities_policy: string;
    utilities_fixed_amount: number | string | null;
    max_guests: number;
    pets_policy: string;
    smoking_policy: string;
    special_conditions: string | null;
    inventory_items: string | null;
    host_signature: IContractSignature | Record<string, any> | null;
    tenant_signature: IContractSignature | Record<string, any> | null;
    cancellation_data?: IContractCancellation | Record<string, any> | null;
    completion_data?: IContractCompletion | Record<string, any> | null;
    termination_data?: IContractTermination | Record<string, any> | null;
    arrival_data?: ICheckinArrival | Record<string, any> | null;
    inspection_data?: ICheckinInspection | Record<string, any> | null;
    checkout_data?: ICheckoutReport | Record<string, any> | null;
    created_at: string;
    updated_at: string;
    listings?: {
        id: string;
        title: string;
        address: string;
        city: string;
        images?: string[];
    } | null;
}

function parsePassportJson(passportRaw: any): Record<string, any> {
    if (typeof passportRaw === 'string' && passportRaw.trim().startsWith('{')) {
        try {
            return JSON.parse(passportRaw);
        } catch {
            return {};
        }
    }
    return {};
}

function buildPartyDataFromUser(user: any, fallbackName?: string, fallbackEmail?: string): IContractPartyData {
    const parsedPassport = parsePassportJson(user?.passport);
    const fullName = [user?.last_name, user?.first_name, user?.middle_name]
        .filter(Boolean)
        .join(' ')
        .trim() || user?.name || fallbackName || '';

    let legalMode: LegalMode = 'individual';
    if (user?.legal_mode === 'ip' || user?.inn_ip) legalMode = 'ip';
    else if (user?.legal_mode === 'ooo' || user?.inn_ooo) legalMode = 'ooo';
    else if (user?.legal_mode === 'self_employed') legalMode = 'self_employed';

    return {
        fullName,
        phone: user?.phone || '',
        email: user?.email || fallbackEmail || '',
        legalMode,
        birthDate: user?.birth_date || parsedPassport.birthDate || '',
        passportSeries: user?.passport_series || parsedPassport.passportSeries || '',
        passportNumber: user?.passport_number || parsedPassport.passportNumber || '',
        passportIssuedBy: user?.passport_issued_by || parsedPassport.passportIssuedBy || '',
        passportIssuedDate: user?.passport_issued_date || parsedPassport.passportIssuedDate || '',
        passportDepartmentCode: user?.passport_department_code || parsedPassport.passportDepartmentCode || '',
        registrationAddress: user?.registration_address || parsedPassport.registrationAddress || '',
        inn: user?.inn_ip || user?.inn_ooo || '',
        kpp: user?.kpp_ooo || '',
    };
}

function rowToContract(row: ContractRow): IContract {
    return {
        id: row.id,
        contractNumber: row.contract_number,
        invitationId: row.invitation_id,
        listingId: row.listing_id,
        hostUserId: row.host_user_id,
        tenantUserId: row.tenant_user_id,
        tenantEmail: row.tenant_email,
        status: row.status as ContractStatus,
        hostData: row.host_data as IContractPartyData,
        tenantData: row.tenant_data as IContractPartyData,
        propertyData: row.property_data as IContractPropertyData,
        startDate: row.start_date,
        endDate: row.end_date,
        checkInTime: row.check_in_time || '14:00',
        checkOutTime: row.check_out_time || '12:00',
        price: Number(row.price),
        deposit: Number(row.deposit),
        prepayment: Number(row.prepayment) || 0,
        paymentDay: row.payment_day || 5,
        depositReturnDays: row.deposit_return_days || 3,
        utilitiesPolicy: (row.utilities_policy as any) || 'included',
        utilitiesFixedAmount: row.utilities_fixed_amount != null ? Number(row.utilities_fixed_amount) : undefined,
        maxGuests: row.max_guests || 1,
        petsPolicy: (row.pets_policy as any) || 'not_allowed',
        smokingPolicy: (row.smoking_policy as any) || 'strictly_forbidden',
        specialConditions: row.special_conditions,
        inventoryItems: row.inventory_items,
        hostSignature: (row.host_signature as IContractSignature) || undefined,
        tenantSignature: (row.tenant_signature as IContractSignature) || undefined,
        cancellationData: (row.cancellation_data as IContractCancellation) || undefined,
        completionData: (row.completion_data as IContractCompletion) || undefined,
        terminationData: (row.termination_data as IContractTermination) || undefined,
        arrivalData: (row.arrival_data as ICheckinArrival) || undefined,
        inspectionData: (row.inspection_data as ICheckinInspection) || undefined,
        checkoutData: (row.checkout_data as ICheckoutReport) || undefined,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        listing: row.listings || undefined,
    };
}

const globalScope = globalThis as unknown as {
    __contractsStore?: Map<string, IContract>;
    __contractOtpStore?: Map<string, { code: string; expiresAt: number; role: 'host' | 'tenant'; email: string }>;
};
if (!globalScope.__contractsStore) {
    globalScope.__contractsStore = new Map();
}
if (!globalScope.__contractOtpStore) {
    globalScope.__contractOtpStore = new Map();
}

// Параллельные запросы на создание черновика по одному приглашению получают один и тот же результат
const draftCreationsInFlight = new Map<string, Promise<IContract>>();

const findContractByInvitation = async (invitationId: string): Promise<IContract | null> => {
    const { data, error } = await getServiceClient()
        .from('contracts')
        .select('*, listings:listing_id(id, title, address, city, images)')
        .eq('invitation_id', invitationId)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
    return !error && data ? rowToContract(data as ContractRow) : null;
};

export class ContractsRepo {
    /**
     * Создает или возвращает существующий черновик договора на основе приглашения
     */
    static async createOrGetDraftFromInvitation(
        invitationId: string,
        hostUserId: string
    ): Promise<IContract> {
        const key = `${invitationId}:${hostUserId}`;
        const inFlight = draftCreationsInFlight.get(key);
        if (inFlight) return inFlight;

        const promise = ContractsRepo.doCreateOrGetDraftFromInvitation(invitationId, hostUserId)
            .finally(() => draftCreationsInFlight.delete(key));
        draftCreationsInFlight.set(key, promise);
        return promise;
    }

    private static async doCreateOrGetDraftFromInvitation(
        invitationId: string,
        hostUserId: string
    ): Promise<IContract> {
        const supabase = getServiceClient();

        // 1. Проверяем существующий контракт по данному приглашению в БД или памяти
        try {
            const existingContract = await findContractByInvitation(invitationId);
            if (existingContract) {
                return existingContract;
            }
        } catch {
            // Игнорируем ошибку обращения к таблице в Supabase, проверяем локальное хранилище
        }

        const memExisting = Array.from(globalScope.__contractsStore!.values()).find(
            (c) => c.invitationId === invitationId && c.hostUserId === hostUserId
        );
        if (memExisting) {
            return memExisting;
        }

        // 2. Загружаем данные приглашения
        const { data: inv, error: invError } = await supabase
            .from('invitations')
            .select('*, listings:listing_id(id, title, address, city, price, images, property_type, area, rooms)')
            .eq('id', invitationId)
            .eq('host_user_id', hostUserId)
            .maybeSingle();

        if (invError || !inv) {
            throw new Error('Приглашение не найдено или у вас нет прав на его использование');
        }

        if (inv.status !== 'accepted') {
            throw new Error(`Оформление договора возможно только для принятого приглашения (текущий статус: ${inv.status})`);
        }

        // 3. Загружаем профиль владельца (Host)
        const { data: hostUser } = await supabase
            .from('User')
            .select('*')
            .eq('id', hostUserId)
            .maybeSingle();

        // 4. Загружаем профиль арендатора (Tenant), если он зарегистрирован
        let tenantUser: any = null;
        if (inv.tenant_user_id) {
            const { data: tUser } = await supabase
                .from('User')
                .select('*')
                .eq('id', inv.tenant_user_id)
                .maybeSingle();
            tenantUser = tUser;
        }

        const hostData = buildPartyDataFromUser(hostUser, 'Владелец помещения');
        const tenantData = buildPartyDataFromUser(tenantUser, inv.tenant_name || '', inv.tenant_email);

        const listing = inv.listings;
        const propertyData: IContractPropertyData = {
            title: listing?.title || 'Жилое помещение',
            city: listing?.city || '',
            address: listing?.address || '',
            propertyType: listing?.property_type || 'Квартира',
            area: listing?.area || '',
            rooms: listing?.rooms || '',
            images: listing?.images || [],
        };

        const year = new Date().getFullYear();
        const randomNum = Math.floor(10000 + Math.random() * 90000);
        const contractNumber = `HS-${year}-${randomNum}`;

        const newContractId = createId();
        const now = new Date().toISOString();

        const insertPayload = {
            id: newContractId,
            contract_number: contractNumber,
            invitation_id: invitationId,
            listing_id: inv.listing_id,
            host_user_id: hostUserId,
            tenant_user_id: inv.tenant_user_id || null,
            tenant_email: inv.tenant_email,
            status: 'draft',
            host_data: hostData,
            tenant_data: tenantData,
            property_data: propertyData,
            start_date: inv.start_date || new Date().toISOString().split('T')[0],
            end_date: inv.end_date || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
            check_in_time: '14:00',
            check_out_time: '12:00',
            price: inv.price != null ? Number(inv.price) : Number(listing?.price || 0),
            deposit: inv.deposit != null ? Number(inv.deposit) : 0,
            prepayment: inv.prepayment != null ? Number(inv.prepayment) : 0,
            payment_day: 5,
            deposit_return_days: 3,
            utilities_policy: 'included',
            utilities_fixed_amount: 0,
            max_guests: 1,
            pets_policy: 'not_allowed',
            smoking_policy: 'strictly_forbidden',
            special_conditions: inv.comment || null,
            inventory_items: null,
            created_at: now,
            updated_at: now,
        };

        let contractResult: IContract | null = null;
        try {
            const { data: created, error: createError } = await supabase
                .from('contracts')
                .insert(insertPayload)
                .select('*, listings:listing_id(id, title, address, city, images)')
                .single();

            if (!createError && created) {
                contractResult = rowToContract(created as ContractRow);
            } else if (createError?.code === '23505') {
                // Уникальный индекс по invitation_id: черновик уже создан параллельным запросом
                const existing = await findContractByInvitation(invitationId);
                if (existing) return existing;
            }
        } catch (e) {
            console.warn('[ContractsRepo.createOrGetDraftFromInvitation Supabase insert failed, falling back to memory]', e);
        }

        if (!contractResult) {
            // В случае отсутствия таблицы в БД или ошибки сети сохраняем в памяти
            contractResult = {
                id: newContractId,
                contractNumber,
                invitationId,
                listingId: inv.listing_id,
                hostUserId,
                tenantUserId: inv.tenant_user_id || null,
                tenantEmail: inv.tenant_email,
                status: 'draft',
                hostData,
                tenantData,
                propertyData,
                startDate: insertPayload.start_date,
                endDate: insertPayload.end_date,
                checkInTime: insertPayload.check_in_time,
                checkOutTime: insertPayload.check_out_time,
                price: insertPayload.price,
                deposit: insertPayload.deposit,
                prepayment: insertPayload.prepayment,
                paymentDay: insertPayload.payment_day,
                depositReturnDays: insertPayload.deposit_return_days,
                utilitiesPolicy: insertPayload.utilities_policy as any,
                utilitiesFixedAmount: insertPayload.utilities_fixed_amount,
                maxGuests: insertPayload.max_guests,
                petsPolicy: insertPayload.pets_policy as any,
                smokingPolicy: insertPayload.smoking_policy as any,
                specialConditions: insertPayload.special_conditions,
                inventoryItems: insertPayload.inventory_items,
                createdAt: now,
                updatedAt: now,
                listing: listing ? {
                    id: listing.id,
                    title: listing.title,
                    address: listing.address,
                    city: listing.city,
                    images: listing.images,
                } : undefined,
            };
            globalScope.__contractsStore!.set(newContractId, contractResult);
        }

        // Фиксация события в RentalEventLog
        try {
            void RentalEventLog.write({
                eventType: 'contract.draft_created',
                aggregateType: 'contract',
                aggregateId: newContractId,
                actorUserId: hostUserId,
                payload: {
                    invitationId,
                    contractNumber,
                    listingId: inv.listing_id,
                },
            });
        } catch {}

        return contractResult;
    }

    /**
     * Получение договора по ID с проверкой прав доступа (по userId или токену приглашения)
     */
    static async getById(id: string, userId?: string, invitationToken?: string): Promise<IContract | null> {
        const supabase = getServiceClient();

        let tokenInvitationId: string | null = null;
        let tokenEmail: string | null = null;
        if (invitationToken) {
            try {
                const { data: inv } = await supabase
                    .from('invitations')
                    .select('id, tenant_email')
                    .eq('token', invitationToken)
                    .maybeSingle();
                if (inv) {
                    tokenInvitationId = inv.id;
                    tokenEmail = inv.tenant_email?.toLowerCase();
                }
            } catch {}
        }

        try {
            const { data, error } = await supabase
                .from('contracts')
                .select('*, listings:listing_id(id, title, address, city, images)')
                .eq('id', id)
                .maybeSingle();

            if (!error && data) {
                const row = data as ContractRow;

                // Проверка прав доступа
                let hasAccess = false;
                if (tokenInvitationId && (row.invitation_id === tokenInvitationId || (tokenEmail && row.tenant_email.toLowerCase() === tokenEmail))) {
                    hasAccess = true;
                } else if (userId) {
                    if (row.host_user_id === userId || row.tenant_user_id === userId) {
                        hasAccess = true;
                    } else {
                        const { data: user } = await supabase.from('User').select('email').eq('id', userId).maybeSingle();
                        if (user && user.email.toLowerCase() === row.tenant_email.toLowerCase()) {
                            hasAccess = true;
                        }
                    }
                }

                if (!hasAccess && (userId || invitationToken)) {
                    throw new Error('У вас нет доступа к данному договору');
                }

                return rowToContract(row);
            }
        } catch (e) {
            if (e instanceof Error && e.message === 'У вас нет доступа к данному договору') throw e;
        }

        const memContract = globalScope.__contractsStore!.get(id);
        if (memContract) {
            let hasAccess = false;
            if (tokenInvitationId && (memContract.invitationId === tokenInvitationId || (tokenEmail && memContract.tenantEmail.toLowerCase() === tokenEmail))) {
                hasAccess = true;
            } else if (invitationToken && (memContract.invitationId === invitationToken || (tokenEmail && memContract.tenantEmail.toLowerCase() === tokenEmail))) {
                hasAccess = true;
            } else if (userId) {
                if (memContract.hostUserId === userId || memContract.tenantUserId === userId) {
                    hasAccess = true;
                }
            }

            if (!hasAccess && (userId || invitationToken)) {
                throw new Error('У вас нет доступа к данному договору');
            }
            return memContract;
        }

        return null;
    }

    /**
     * Получение договора по токену приглашения
     */
    static async getByInvitationToken(token: string): Promise<IContract | null> {
        const supabase = getServiceClient();
        let invitationId: string | null = null;
        let tenantEmail: string | null = null;

        try {
            const { data: inv } = await supabase
                .from('invitations')
                .select('id, tenant_email')
                .eq('token', token)
                .maybeSingle();
            if (inv) {
                invitationId = inv.id;
                tenantEmail = inv.tenant_email?.toLowerCase();
            }
        } catch {}

        if (invitationId) {
            try {
                const { data } = await supabase
                    .from('contracts')
                    .select('*, listings:listing_id(id, title, address, city, images)')
                    .eq('invitation_id', invitationId)
                    .maybeSingle();
                if (data) return rowToContract(data as ContractRow);
            } catch {}

            const memContract = Array.from(globalScope.__contractsStore!.values()).find(
                (c) => c.invitationId === invitationId || (tenantEmail && c.tenantEmail.toLowerCase() === tenantEmail)
            );
            if (memContract) return memContract;
        }

        // Поиск по fallback токену в памяти
        const memDirect = Array.from(globalScope.__contractsStore!.values()).find(
            (c) => c.invitationId === token
        );
        if (memDirect) return memDirect;

        return null;
    }

    /**
     * Фиксация события просмотра договора нанимателем
     */
    static async logContractViewed(contractId: string, actorUserId?: string): Promise<void> {
        try {
            void RentalEventLog.write({
                eventType: 'contract.viewed',
                aggregateType: 'contract',
                aggregateId: contractId,
                actorUserId: actorUserId || 'guest',
                payload: {
                    contractId,
                    viewedAt: new Date().toISOString(),
                },
            });
        } catch {}
    }

    /**
     * Получение договора по ID приглашения
     */
    static async getByInvitationId(invitationId: string, userId: string): Promise<IContract | null> {
        const supabase = getServiceClient();

        try {
            const { data, error } = await supabase
                .from('contracts')
                .select('*, listings:listing_id(id, title, address, city, images)')
                .eq('invitation_id', invitationId)
                .maybeSingle();

            if (!error && data) {
                const row = data as ContractRow;
                if (row.host_user_id !== userId && row.tenant_user_id !== userId) {
                    const { data: user } = await supabase.from('User').select('email').eq('id', userId).maybeSingle();
                    if (!user || user.email.toLowerCase() !== row.tenant_email.toLowerCase()) {
                        return null;
                    }
                }
                return rowToContract(row);
            }
        } catch {}

        const memContract = Array.from(globalScope.__contractsStore!.values()).find(
            (c) => c.invitationId === invitationId
        );
        if (memContract) {
            if (memContract.hostUserId !== userId && memContract.tenantUserId !== userId) {
                return null;
            }
            return memContract;
        }

        return null;
    }

    /**
     * Обновление параметров черновика договора владельцем
     */
    static async updateDraft(
        id: string,
        hostUserId: string,
        input: IContractDraftInput
    ): Promise<IContract> {
        const supabase = getServiceClient();

        const existing = await this.getById(id, hostUserId);
        if (!existing) {
            throw new Error('Договор не найден');
        }

        if (existing.hostUserId !== hostUserId) {
            throw new Error('Только наймодатель (владелец) может редактировать параметры договора');
        }

        if (existing.status !== 'draft' && existing.status !== 'generated') {
            throw new Error(`Редактирование параметров недоступно для договора в статусе "${existing.status}"`);
        }

        // Валидация дат
        const startDate = input.startDate || existing.startDate;
        const endDate = input.endDate || existing.endDate;
        if (new Date(endDate) <= new Date(startDate)) {
            throw new Error('Дата окончания аренды (выезда) должна быть позже даты начала (заезда)');
        }

        // Валидация финансовых условий
        if (input.price !== undefined && input.price < 0) {
            throw new Error('Размер арендной платы не может быть отрицательным');
        }
        if (input.deposit !== undefined && input.deposit < 0) {
            throw new Error('Размер залога не может быть отрицательным');
        }
        if (input.prepayment !== undefined && input.prepayment < 0) {
            throw new Error('Размер предоплаты не может быть отрицательным');
        }

        const updatedHostData = {
            ...existing.hostData,
            ...(input.hostData || {}),
        };

        const updatedTenantData = {
            ...existing.tenantData,
            ...(input.tenantData || {}),
        };

        const updatedPropertyData = {
            ...existing.propertyData,
            ...(input.propertyData || {}),
        };

        const updatePayload: Record<string, any> = {
            updated_at: new Date().toISOString(),
            host_data: updatedHostData,
            tenant_data: updatedTenantData,
            property_data: updatedPropertyData,
            start_date: startDate,
            end_date: endDate,
        };

        if (input.checkInTime !== undefined) updatePayload.check_in_time = input.checkInTime;
        if (input.checkOutTime !== undefined) updatePayload.check_out_time = input.checkOutTime;
        if (input.price !== undefined) updatePayload.price = input.price;
        if (input.deposit !== undefined) updatePayload.deposit = input.deposit;
        if (input.prepayment !== undefined) updatePayload.prepayment = input.prepayment;
        if (input.paymentDay !== undefined) updatePayload.payment_day = input.paymentDay;
        if (input.depositReturnDays !== undefined) updatePayload.deposit_return_days = input.depositReturnDays;
        if (input.utilitiesPolicy !== undefined) updatePayload.utilities_policy = input.utilitiesPolicy;
        if (input.utilitiesFixedAmount !== undefined) updatePayload.utilities_fixed_amount = input.utilitiesFixedAmount;
        if (input.maxGuests !== undefined) updatePayload.max_guests = input.maxGuests;
        if (input.petsPolicy !== undefined) updatePayload.pets_policy = input.petsPolicy;
        if (input.smokingPolicy !== undefined) updatePayload.smoking_policy = input.smokingPolicy;
        if (input.specialConditions !== undefined) updatePayload.special_conditions = input.specialConditions;
        if (input.inventoryItems !== undefined) updatePayload.inventory_items = input.inventoryItems;

        let updatedContract: IContract | null = null;
        try {
            const { data, error } = await supabase
                .from('contracts')
                .update(updatePayload)
                .eq('id', id)
                .eq('host_user_id', hostUserId)
                .select('*, listings:listing_id(id, title, address, city, images)')
                .single();

            if (!error && data) {
                updatedContract = rowToContract(data as ContractRow);
            }
        } catch (e) {
            console.warn('[ContractsRepo.updateDraft Supabase failed, falling back to memory]', e);
        }

        if (!updatedContract) {
            updatedContract = {
                ...existing,
                ...updatePayload,
                hostData: updatedHostData,
                tenantData: updatedTenantData,
                propertyData: updatedPropertyData,
                startDate,
                endDate,
                price: input.price !== undefined ? input.price : existing.price,
                deposit: input.deposit !== undefined ? input.deposit : existing.deposit,
                prepayment: input.prepayment !== undefined ? input.prepayment : existing.prepayment,
                paymentDay: input.paymentDay !== undefined ? input.paymentDay : existing.paymentDay,
                depositReturnDays: input.depositReturnDays !== undefined ? input.depositReturnDays : existing.depositReturnDays,
                utilitiesPolicy: input.utilitiesPolicy !== undefined ? input.utilitiesPolicy : existing.utilitiesPolicy,
                utilitiesFixedAmount: input.utilitiesFixedAmount !== undefined ? input.utilitiesFixedAmount : existing.utilitiesFixedAmount,
                maxGuests: input.maxGuests !== undefined ? input.maxGuests : existing.maxGuests,
                petsPolicy: input.petsPolicy !== undefined ? input.petsPolicy : existing.petsPolicy,
                smokingPolicy: input.smokingPolicy !== undefined ? input.smokingPolicy : existing.smokingPolicy,
                specialConditions: input.specialConditions !== undefined ? input.specialConditions : existing.specialConditions,
                inventoryItems: input.inventoryItems !== undefined ? input.inventoryItems : existing.inventoryItems,
                updatedAt: updatePayload.updated_at,
            };
            globalScope.__contractsStore!.set(id, updatedContract);
        }

        // Фиксация в RentalEventLog
        try {
            void RentalEventLog.write({
                eventType: 'contract.parameters_updated',
                aggregateType: 'contract',
                aggregateId: id,
                actorUserId: hostUserId,
                payload: {
                    contractId: id,
                    contractNumber: existing.contractNumber,
                },
            });
        } catch {}

        return updatedContract;
    }

    /**
     * Список договоров владельца
     */
    static async listByHost(hostUserId: string): Promise<IContract[]> {
        const supabase = getServiceClient();

        let dbList: IContract[] = [];
        try {
            const { data, error } = await supabase
                .from('contracts')
                .select('*, listings:listing_id(id, title, address, city, images)')
                .eq('host_user_id', hostUserId)
                .order('created_at', { ascending: false });

            if (!error && data) {
                dbList = data.map((row) => rowToContract(row as ContractRow));
            }
        } catch {}

        const memList = Array.from(globalScope.__contractsStore!.values()).filter(
            (c) => c.hostUserId === hostUserId && !dbList.some((d) => d.id === c.id)
        );

        return [...dbList, ...memList];
    }

    /**
     * Список договоров нанимателя
     */
    static async listByTenant(tenantUserId: string, email?: string): Promise<IContract[]> {
        const supabase = getServiceClient();

        let dbList: IContract[] = [];
        try {
            let query = supabase
                .from('contracts')
                .select('*, listings:listing_id(id, title, address, city, images)')
                .order('created_at', { ascending: false });

            if (tenantUserId && email) {
                query = query.or(`tenant_user_id.eq.${tenantUserId},tenant_email.ilike.${email}`);
            } else if (tenantUserId) {
                query = query.eq('tenant_user_id', tenantUserId);
            } else if (email) {
                query = query.ilike('tenant_email', email);
            }

            const { data, error } = await query;
            if (!error && data) {
                dbList = data.map((row) => rowToContract(row as ContractRow));
            }
        } catch {}

        const memList = Array.from(globalScope.__contractsStore!.values()).filter(
            (c) =>
                ((tenantUserId && c.tenantUserId === tenantUserId) ||
                (email && c.tenantEmail.toLowerCase() === email.toLowerCase())) &&
                !dbList.some((d) => d.id === c.id)
        );

        return [...dbList, ...memList];
    }

    /**
     * Валидация полноты параметров для генерации и отправки договора
     */
    static validateReadiness(contract: IContract): void {
        if (!contract.hostData?.fullName?.trim()) {
            throw new Error('Не указано ФИО наймодателя');
        }
        if (!contract.hostData?.passportSeries?.trim() || !contract.hostData?.passportNumber?.trim()) {
            throw new Error('Не указаны паспортные данные наймодателя (серия и номер)');
        }
        if (!contract.tenantData?.fullName?.trim()) {
            throw new Error('Не указано ФИО нанимателя');
        }
        if (!contract.propertyData?.address?.trim()) {
            throw new Error('Не указан адрес жилого помещения');
        }
        if (!contract.startDate || !contract.endDate) {
            throw new Error('Не указаны даты начала и окончания найма');
        }
        if (new Date(contract.endDate) <= new Date(contract.startDate)) {
            throw new Error('Дата окончания найма (выезда) должна быть позже даты начала (заезда)');
        }
        if (contract.price <= 0) {
            throw new Error('Размер арендной платы должен быть больше нуля');
        }
    }

    /**
     * Формирование договора найма (перевод в статус 'generated')
     */
    static async generateContract(id: string, hostUserId: string): Promise<IContract> {
        const contract = await this.getById(id, hostUserId);
        if (!contract) {
            throw new Error('Договор не найден');
        }
        if (contract.hostUserId !== hostUserId) {
            throw new Error('Только наймодатель (владелец) может сформировать договор');
        }
        if (contract.status !== 'draft' && contract.status !== 'generated') {
            throw new Error(`Формирование договора недоступно для договора в статусе "${contract.status}"`);
        }

        this.validateReadiness(contract);

        const now = new Date().toISOString();
        const updatePayload: Record<string, any> = {
            status: 'generated',
            updated_at: now,
        };

        const supabase = getServiceClient();
        let updatedContract: IContract | null = null;
        try {
            const { data, error } = await supabase
                .from('contracts')
                .update(updatePayload)
                .eq('id', id)
                .eq('host_user_id', hostUserId)
                .select('*, listings:listing_id(id, title, address, city, images)')
                .single();

            if (!error && data) {
                updatedContract = rowToContract(data as ContractRow);
            }
        } catch (e) {
            console.warn('[ContractsRepo.generateContract Supabase failed, falling back to memory]', e);
        }

        const finalContract: IContract = updatedContract ?? {
            ...contract,
            status: 'generated',
            updatedAt: now,
        };
        globalScope.__contractsStore!.set(id, finalContract);

        try {
            void RentalEventLog.write({
                eventType: 'contract.generated',
                aggregateType: 'contract',
                aggregateId: id,
                actorUserId: hostUserId,
                payload: {
                    contractId: id,
                    contractNumber: contract.contractNumber,
                },
            });
        } catch {}

        return finalContract;
    }

    /**
     * Отправка сформированного договора на подписание нанимателю
     */
    static async sendForSigning(id: string, hostUserId: string, baseUrl: string): Promise<IContract> {
        const contract = await this.getById(id, hostUserId);
        if (!contract) {
            throw new Error('Договор не найден');
        }
        if (contract.hostUserId !== hostUserId) {
            throw new Error('Только наймодатель (владелец) может отправить договор на подписание');
        }
        if (contract.status !== 'draft' && contract.status !== 'generated') {
            throw new Error(`Отправка договора на подписание недоступна для договора в статусе "${contract.status}"`);
        }

        this.validateReadiness(contract);

        const now = new Date().toISOString();
        const updatePayload: Record<string, any> = {
            status: 'pending_signatures',
            updated_at: now,
        };

        const supabase = getServiceClient();
        let updatedContract: IContract | null = null;
        try {
            const { data, error } = await supabase
                .from('contracts')
                .update(updatePayload)
                .eq('id', id)
                .eq('host_user_id', hostUserId)
                .select('*, listings:listing_id(id, title, address, city, images)')
                .single();

            if (!error && data) {
                updatedContract = rowToContract(data as ContractRow);
            }
        } catch (e) {
            console.warn('[ContractsRepo.sendForSigning Supabase failed, falling back to memory]', e);
        }

        const finalContract: IContract = updatedContract ?? {
            ...contract,
            status: 'pending_signatures',
            updatedAt: now,
        };
        globalScope.__contractsStore!.set(id, finalContract);

        try {
            void RentalEventLog.write({
                eventType: 'contract.sent_for_signing',
                aggregateType: 'contract',
                aggregateId: id,
                actorUserId: hostUserId,
                payload: {
                    contractId: id,
                    contractNumber: contract.contractNumber,
                    tenantEmail: contract.tenantEmail,
                },
            });
        } catch {}

        // Отправка email нанимателю
        if (contract.tenantEmail) {
            const viewLink = `${baseUrl}/contracts/${contract.id}`;
            void sendContractSentForSigningEmail(contract.tenantEmail, {
                contractNumber: contract.contractNumber,
                propertyTitle: contract.propertyData?.title || 'Жилое помещение',
                address: contract.propertyData?.address || '',
                hostName: contract.hostData?.fullName || 'Наймодатель',
                viewLink,
                price: contract.price,
                startDate: contract.startDate,
                endDate: contract.endDate,
            });
        }

        return finalContract;
    }

    /**
     * Запрос проверочного кода (OTP) для простой электронной подписи (ПЭП)
     */
    static async sendSigningOtp(
        contractId: string,
        role: 'host' | 'tenant',
        actorUserId?: string,
        invitationToken?: string
    ): Promise<{ success: boolean; email: string }> {
        const contract = await this.getById(contractId, actorUserId, invitationToken);
        if (!contract) {
            throw new Error('Договор не найден или у вас нет к нему доступа');
        }

        if (contract.status === 'draft') {
            throw new Error('Договор еще находится на стадии черновика и не сформирован');
        }

        if (contract.status === 'fully_signed') {
            throw new Error('Договор уже полностью подписан обеими сторонами');
        }

        if (contract.status === 'declined' || contract.status === 'cancelled') {
            throw new Error('Договор отклонён или отменён');
        }

        if (role === 'host' && contract.hostSignature) {
            throw new Error('Наймодатель уже подписал данный договор');
        }

        if (role === 'tenant' && contract.tenantSignature) {
            throw new Error('Наниматель уже подписал данный договор');
        }

        const targetEmail = role === 'host' ? contract.hostData?.email : (contract.tenantData?.email || contract.tenantEmail);
        if (!targetEmail) {
            throw new Error(`Не указан email для стороны: ${role === 'host' ? 'наймодатель' : 'наниматель'}`);
        }

        // Генерируем 6-значный код
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = Date.now() + 10 * 60 * 1000; // 10 минут

        const otpKey = `${contractId}:${role}`;
        globalScope.__contractOtpStore!.set(otpKey, {
            code,
            expiresAt,
            role,
            email: targetEmail.toLowerCase(),
        });

        // Отправка email с кодом
        void sendContractSigningOtpEmail(targetEmail, {
            contractNumber: contract.contractNumber,
            code,
            role,
        });

        return { success: true, email: targetEmail };
    }

    /**
     * Подписание договора найма простой электронной подписью (ПЭП по 63-ФЗ)
     */
    static async signContract(
        contractId: string,
        role: 'host' | 'tenant',
        code: string,
        actorUserId?: string,
        ipAddress?: string,
        userAgent?: string,
        invitationToken?: string
    ): Promise<IContract> {
        const contract = await this.getById(contractId, actorUserId, invitationToken);
        if (!contract) {
            throw new Error('Договор не найден или у вас нет к нему доступа');
        }

        const allowedStatuses: ContractStatus[] = ['pending_signatures', 'signed_by_host', 'signed_by_tenant', 'generated'];
        if (!allowedStatuses.includes(contract.status)) {
            throw new Error(`Невозможно подписать договор в текущем статусе: ${contract.status}`);
        }

        if (role === 'host' && contract.hostSignature) {
            throw new Error('Наймодатель уже подписал данный договор');
        }
        if (role === 'tenant' && contract.tenantSignature) {
            throw new Error('Наниматель уже подписал данный договор');
        }

        // Верификация проверочного кода
        const trimmedCode = (code || '').trim();
        const isDev = process.env.NODE_ENV !== 'production';
        const isDevMasterCode = isDev && trimmedCode === '123456';

        const otpKey = `${contractId}:${role}`;
        const storedOtp = globalScope.__contractOtpStore!.get(otpKey);

        let codeValid = false;
        if (isDevMasterCode) {
            codeValid = true;
        } else if (storedOtp) {
            if (Date.now() <= storedOtp.expiresAt && storedOtp.code === trimmedCode) {
                codeValid = true;
                globalScope.__contractOtpStore!.delete(otpKey);
            }
        }

        if (!codeValid) {
            throw new Error('Неверный код подтверждения или истёк срок его действия (10 минут)');
        }

        // Формирование штампа ПЭП
        const now = new Date().toISOString();
        const signerName = role === 'host'
            ? (contract.hostData?.fullName || 'Наймодатель')
            : (contract.tenantData?.fullName || 'Наниматель');
        const signerEmail = role === 'host' ? contract.hostData?.email : (contract.tenantData?.email || contract.tenantEmail);
        const signerPhone = role === 'host' ? contract.hostData?.phone : contract.tenantData?.phone;

        const certCode = Math.random().toString(36).substring(2, 7).toUpperCase();
        const signature: IContractSignature = {
            signedAt: now,
            signerName,
            signerEmail,
            signerPhone,
            signerRole: role,
            signerUserId: actorUserId || null,
            signatureType: 'pep',
            verificationCode: isDevMasterCode ? 'DEV-123456' : `${trimmedCode.slice(0, 2)}**${trimmedCode.slice(-2)}`,
            ipAddress: ipAddress || '127.0.0.1',
            userAgent: userAgent || 'HomeSharing Web PEP Signing Service',
            certificateInfo: `ПЭП-${role.toUpperCase()}-${contract.contractNumber}-${certCode}`,
        };

        // Определение следующего статуса
        let newStatus: ContractStatus;
        let hostSig = contract.hostSignature;
        let tenantSig = contract.tenantSignature;

        if (role === 'host') {
            hostSig = signature;
            newStatus = tenantSig ? 'fully_signed' : 'signed_by_host';
        } else {
            tenantSig = signature;
            newStatus = hostSig ? 'fully_signed' : 'signed_by_tenant';
        }

        const supabase = getServiceClient();
        let updatedContract: IContract | null = null;

        try {
            const { data, error } = await supabase
                .from('contracts')
                .update({
                    status: newStatus,
                    host_signature: hostSig,
                    tenant_signature: tenantSig,
                    updated_at: now,
                })
                .eq('id', contractId)
                .select('*, listings:listing_id(id, title, address, city, images)')
                .single();

            if (!error && data) {
                updatedContract = rowToContract(data as ContractRow);
            }
        } catch (e) {
            console.warn('[ContractsRepo.signContract Supabase failed, falling back to memory]', e);
        }

        const finalContract: IContract = updatedContract ?? {
            ...contract,
            status: newStatus,
            hostSignature: hostSig,
            tenantSignature: tenantSig,
            updatedAt: now,
        };
        globalScope.__contractsStore!.set(contractId, finalContract);

        // Логирование событий
        try {
            const eventType = newStatus === 'fully_signed'
                ? 'contract.fully_signed'
                : (role === 'host' ? 'contract.signed_by_host' : 'contract.signed_by_tenant');

            void RentalEventLog.write({
                eventType,
                aggregateType: 'contract',
                aggregateId: contractId,
                actorUserId: actorUserId || (role === 'host' ? contract.hostUserId : (contract.tenantUserId || 'tenant')),
                payload: {
                    contractId,
                    contractNumber: contract.contractNumber,
                    role,
                    certificateInfo: signature.certificateInfo,
                    signedAt: now,
                    status: newStatus,
                },
            });

            if (newStatus === 'fully_signed') {
                void RentalEventLog.write({
                    eventType: 'contract.signed',
                    aggregateType: 'contract',
                    aggregateId: contractId,
                    actorUserId: actorUserId || 'system',
                    payload: {
                        contractId,
                        contractNumber: contract.contractNumber,
                        signedAt: now,
                    },
                });
            }
        } catch {}

        // Отправка email-уведомлений
        const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
        const viewLink = `${baseUrl}/contracts/${contract.id}`;

        if (newStatus === 'fully_signed') {
            // Уведомляем обе стороны
            const propertyTitle = contract.propertyData?.title || 'Жилое помещение';
            if (contract.hostData?.email) {
                void sendContractFullySignedEmail(contract.hostData.email, {
                    contractNumber: contract.contractNumber,
                    propertyTitle,
                    viewLink: `${baseUrl}/host/contracts/${contract.id}`,
                });
            }
            const tenantEmailToSend = contract.tenantData?.email || contract.tenantEmail;
            if (tenantEmailToSend) {
                void sendContractFullySignedEmail(tenantEmailToSend, {
                    contractNumber: contract.contractNumber,
                    propertyTitle,
                    viewLink,
                });
            }
        } else {
            // Уведомляем вторую сторону о факте подписания
            const counterpartEmail = role === 'host'
                ? (contract.tenantData?.email || contract.tenantEmail)
                : contract.hostData?.email;
            const targetLink = role === 'host' ? viewLink : `${baseUrl}/host/contracts/${contract.id}`;
            if (counterpartEmail) {
                void sendContractPartySignedEmail(counterpartEmail, {
                    contractNumber: contract.contractNumber,
                    signerRole: role,
                    signerName,
                    viewLink: targetLink,
                });
            }
        }

        return finalContract;
    }

    /**
     * Отказ от подписания договора найма (до завершения двустороннего подписания)
     */
    static async declineContract(
        contractId: string,
        role: 'host' | 'tenant',
        reason: string,
        comment?: string,
        actorUserId?: string,
        invitationToken?: string
    ): Promise<IContract> {
        const contract = await this.getById(contractId, actorUserId, invitationToken);
        if (!contract) {
            throw new Error('Договор не найден или у вас нет к нему доступа');
        }

        if (contract.status === 'fully_signed') {
            throw new Error('Договор уже полностью подписан обеими сторонами. Для расторжения используйте отмену заселения');
        }

        if (contract.status === 'declined') {
            throw new Error('Отказ от подписания уже зафиксирован ранее');
        }

        if (contract.status === 'cancelled') {
            throw new Error('Договор уже отменён');
        }

        const now = new Date().toISOString();
        const cancellationData: IContractCancellation = {
            cancelledAt: now,
            cancelledByRole: role,
            cancelledByUserId: actorUserId || null,
            reason: reason || 'Отказ от заключения договора',
            comment: comment || null,
            stage: 'pre_signing',
        };

        const supabase = getServiceClient();
        let updatedContract: IContract | null = null;

        try {
            const { data, error } = await supabase
                .from('contracts')
                .update({
                    status: 'declined',
                    cancellation_data: cancellationData,
                    updated_at: now,
                })
                .eq('id', contractId)
                .select('*, listings:listing_id(id, title, address, city, images)')
                .single();

            if (!error && data) {
                updatedContract = rowToContract(data as ContractRow);
            }
        } catch (e) {
            console.warn('[ContractsRepo.declineContract Supabase failed, falling back to memory]', e);
        }

        const finalContract: IContract = updatedContract ?? {
            ...contract,
            status: 'declined',
            cancellationData,
            updatedAt: now,
        };
        globalScope.__contractsStore!.set(contractId, finalContract);

        // Синхронизация статуса связанного приглашения (если есть)
        if (contract.invitationId) {
            try {
                const invStatus = role === 'host' ? 'cancelled' : 'declined';
                await supabase
                    .from('invitations')
                    .update({ status: invStatus, updated_at: now })
                    .eq('id', contract.invitationId);
            } catch {}
        }

        // Логирование в RentalEventLog
        try {
            void RentalEventLog.write({
                eventType: 'contract.declined',
                aggregateType: 'contract',
                aggregateId: contractId,
                actorUserId: actorUserId || (role === 'host' ? contract.hostUserId : (contract.tenantUserId || 'guest')),
                payload: {
                    contractId,
                    contractNumber: contract.contractNumber,
                    role,
                    reason,
                    comment: comment || null,
                    declinedAt: now,
                },
            });

            void RentalEventLog.write({
                eventType: 'contract.rejected',
                aggregateType: 'contract',
                aggregateId: contractId,
                actorUserId: actorUserId || 'guest',
                payload: {
                    contractId,
                    contractNumber: contract.contractNumber,
                    reason,
                },
            });
        } catch {}

        // Отправка email контрагенту
        const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
        const counterpartEmail = role === 'host'
            ? (contract.tenantData?.email || contract.tenantEmail)
            : contract.hostData?.email;
        const targetLink = role === 'host'
            ? `${baseUrl}/contracts/${contract.id}`
            : `${baseUrl}/host/contracts/${contract.id}`;
        const declinerName = role === 'host'
            ? (contract.hostData?.fullName || 'Наймодатель')
            : (contract.tenantData?.fullName || 'Наниматель');

        if (counterpartEmail) {
            void sendContractDeclinedEmail(counterpartEmail, {
                contractNumber: contract.contractNumber,
                propertyTitle: contract.propertyData?.title || 'Жилое помещение',
                declinerRole: role,
                declinerName,
                reason,
                comment,
                viewLink: targetLink,
            });
        }

        return finalContract;
    }

    /**
     * Отмена заселения после полного подписания договора (до даты заезда)
     */
    static async cancelMoveIn(
        contractId: string,
        role: 'host' | 'tenant',
        reason: string,
        comment?: string,
        actorUserId?: string,
        invitationToken?: string
    ): Promise<IContract> {
        const contract = await this.getById(contractId, actorUserId, invitationToken);
        if (!contract) {
            throw new Error('Договор не найден или у вас нет к нему доступа');
        }

        if (contract.status !== 'fully_signed') {
            throw new Error(`Отмена заселения возможна только для полностью подписанного договора. Текущий статус: ${contract.status}`);
        }

        // Проверка: дата заезда еще не наступила (с учетом checkInTime)
        const checkInDateTimeStr = `${contract.startDate}T${contract.checkInTime || '14:00'}:00`;
        const checkInDate = new Date(checkInDateTimeStr);
        if (!isNaN(checkInDate.getTime()) && Date.now() > checkInDate.getTime()) {
            throw new Error('Срок заселения уже наступил. Отмена заселения невозможна, примените процедуру выезда или расторжения');
        }

        const now = new Date().toISOString();
        const cancellationData: IContractCancellation = {
            cancelledAt: now,
            cancelledByRole: role,
            cancelledByUserId: actorUserId || null,
            reason: reason || 'Отмена заселения по соглашению сторон',
            comment: comment || null,
            stage: 'post_signing',
        };

        const supabase = getServiceClient();
        let updatedContract: IContract | null = null;

        try {
            const { data, error } = await supabase
                .from('contracts')
                .update({
                    status: 'cancelled',
                    cancellation_data: cancellationData,
                    updated_at: now,
                })
                .eq('id', contractId)
                .select('*, listings:listing_id(id, title, address, city, images)')
                .single();

            if (!error && data) {
                updatedContract = rowToContract(data as ContractRow);
            }
        } catch (e) {
            console.warn('[ContractsRepo.cancelMoveIn Supabase failed, falling back to memory]', e);
        }

        const finalContract: IContract = updatedContract ?? {
            ...contract,
            status: 'cancelled',
            cancellationData,
            updatedAt: now,
        };
        globalScope.__contractsStore!.set(contractId, finalContract);

        // Отзыв цифровых ключей / политик доступа в умные замки (IoT)
        try {
            if (contract.tenantUserId) {
                await supabase
                    .from('access_policy')
                    .update({
                        status: 'revoked',
                        revoked_at: now,
                        revoke_reason: `contract_move_in_cancelled: ${reason}`,
                    })
                    .eq('guest_user_id', contract.tenantUserId)
                    .eq('status', 'active');
            }
        } catch (err) {
            console.warn('[ContractsRepo.cancelMoveIn] Failed to revoke IoT access policy:', err);
        }

        // Логирование в RentalEventLog
        try {
            void RentalEventLog.write({
                eventType: 'contract.move_in_cancelled',
                aggregateType: 'contract',
                aggregateId: contractId,
                actorUserId: actorUserId || (role === 'host' ? contract.hostUserId : (contract.tenantUserId || 'guest')),
                payload: {
                    contractId,
                    contractNumber: contract.contractNumber,
                    role,
                    reason,
                    comment: comment || null,
                    cancelledAt: now,
                },
            });

            void RentalEventLog.write({
                eventType: 'contract.cancelled',
                aggregateType: 'contract',
                aggregateId: contractId,
                actorUserId: actorUserId || 'system',
                payload: {
                    contractId,
                    contractNumber: contract.contractNumber,
                    reason,
                },
            });
        } catch {}

        // Отправка email обеим сторонам
        const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
        const cancellerName = role === 'host'
            ? (contract.hostData?.fullName || 'Наймодатель')
            : (contract.tenantData?.fullName || 'Наниматель');
        const propertyTitle = contract.propertyData?.title || 'Жилое помещение';

        if (contract.hostData?.email) {
            void sendContractMoveInCancelledEmail(contract.hostData.email, {
                contractNumber: contract.contractNumber,
                propertyTitle,
                cancellerRole: role,
                cancellerName,
                reason,
                comment,
                viewLink: `${baseUrl}/host/contracts/${contract.id}`,
            });
        }

        const tenantEmailToSend = contract.tenantData?.email || contract.tenantEmail;
        if (tenantEmailToSend) {
            void sendContractMoveInCancelledEmail(tenantEmailToSend, {
                contractNumber: contract.contractNumber,
                propertyTitle,
                cancellerRole: role,
                cancellerName,
                reason,
                comment,
                viewLink: `${baseUrl}/contracts/${contract.id}`,
            });
        }

        return finalContract;
    }

    /**
     * Активация договора найма (статус 'active' — жилец заселился, период найма действует)
     */
    static async activateContract(id: string, hostUserId: string): Promise<IContract> {
        const contract = await this.getById(id, hostUserId);
        if (!contract) {
            throw new Error('Договор не найден или у вас нет к нему доступа');
        }

        if (contract.hostUserId !== hostUserId) {
            throw new Error('Только наймодатель может активировать договор найма');
        }

        if (contract.status !== 'fully_signed') {
            throw new Error(`Активация возможна только для полностью подписанного договора. Текущий статус: ${contract.status}`);
        }

        const now = new Date().toISOString();
        const supabase = getServiceClient();
        let updatedContract: IContract | null = null;

        try {
            const { data, error } = await supabase
                .from('contracts')
                .update({
                    status: 'active',
                    updated_at: now,
                })
                .eq('id', id)
                .eq('host_user_id', hostUserId)
                .select('*, listings:listing_id(id, title, address, city, images)')
                .single();

            if (!error && data) {
                updatedContract = rowToContract(data as ContractRow);
            }
        } catch (e) {
            console.warn('[ContractsRepo.activateContract Supabase failed, falling back to memory]', e);
        }

        const finalContract: IContract = updatedContract ?? {
            ...contract,
            status: 'active',
            updatedAt: now,
        };
        globalScope.__contractsStore!.set(id, finalContract);

        // Логирование в RentalEventLog
        try {
            void RentalEventLog.write({
                eventType: 'contract.activated',
                aggregateType: 'contract',
                aggregateId: id,
                actorUserId: hostUserId,
                payload: {
                    contractId: id,
                    contractNumber: contract.contractNumber,
                    activatedAt: now,
                },
            });
        } catch {}

        // Отправка email нанимателю
        const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
        const tenantEmailToSend = contract.tenantData?.email || contract.tenantEmail;
        if (tenantEmailToSend) {
            void sendContractActivatedEmail(tenantEmailToSend, {
                contractNumber: contract.contractNumber,
                propertyTitle: contract.propertyData?.title || 'Жилое помещение',
                viewLink: `${baseUrl}/contracts/${contract.id}`,
            });
        }

        return finalContract;
    }

    /**
     * Завершение договора найма (статус 'completed' — срок найма окончен, залог возвращен)
     */
    static async completeContract(
        id: string,
        hostUserId: string,
        returnDepositConfirmed: boolean = true,
        note?: string
    ): Promise<IContract> {
        const contract = await this.getById(id, hostUserId);
        if (!contract) {
            throw new Error('Договор не найден или у вас нет к нему доступа');
        }

        if (contract.hostUserId !== hostUserId) {
            throw new Error('Только наймодатель может завершить договор найма');
        }

        if (contract.status !== 'active' && contract.status !== 'fully_signed') {
            throw new Error(`Завершение найма невозможно для договора в статусе "${contract.status}"`);
        }

        const now = new Date().toISOString();
        const completionData: IContractCompletion = {
            completedAt: now,
            completedByUserId: hostUserId,
            returnDepositConfirmed,
            note: note || null,
        };

        const supabase = getServiceClient();
        let updatedContract: IContract | null = null;

        try {
            const { data, error } = await supabase
                .from('contracts')
                .update({
                    status: 'completed',
                    completion_data: completionData,
                    updated_at: now,
                })
                .eq('id', id)
                .eq('host_user_id', hostUserId)
                .select('*, listings:listing_id(id, title, address, city, images)')
                .single();

            if (!error && data) {
                updatedContract = rowToContract(data as ContractRow);
            }
        } catch (e) {
            console.warn('[ContractsRepo.completeContract Supabase failed, falling back to memory]', e);
        }

        const finalContract: IContract = updatedContract ?? {
            ...contract,
            status: 'completed',
            completionData,
            updatedAt: now,
        };
        globalScope.__contractsStore!.set(id, finalContract);

        // Отзыв цифровых ключей / политик доступа в умные замки (IoT)
        try {
            if (contract.tenantUserId) {
                await supabase
                    .from('access_policy')
                    .update({
                        status: 'revoked',
                        revoked_at: now,
                        revoke_reason: 'contract_completed',
                    })
                    .eq('guest_user_id', contract.tenantUserId)
                    .eq('status', 'active');
            }
        } catch (err) {
            console.warn('[ContractsRepo.completeContract] Failed to revoke IoT access policy:', err);
        }

        // Логирование в RentalEventLog
        try {
            void RentalEventLog.write({
                eventType: 'contract.completed',
                aggregateType: 'contract',
                aggregateId: id,
                actorUserId: hostUserId,
                payload: {
                    contractId: id,
                    contractNumber: contract.contractNumber,
                    returnDepositConfirmed,
                    completedAt: now,
                },
            });
        } catch {}

        // Отправка email обеим сторонам
        const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
        const propertyTitle = contract.propertyData?.title || 'Жилое помещение';

        if (contract.hostData?.email) {
            void sendContractCompletedEmail(contract.hostData.email, {
                contractNumber: contract.contractNumber,
                propertyTitle,
                returnDepositConfirmed,
                viewLink: `${baseUrl}/host/contracts/${contract.id}`,
            });
        }

        const tenantEmailToSend = contract.tenantData?.email || contract.tenantEmail;
        if (tenantEmailToSend) {
            void sendContractCompletedEmail(tenantEmailToSend, {
                contractNumber: contract.contractNumber,
                propertyTitle,
                returnDepositConfirmed,
                viewLink: `${baseUrl}/contracts/${contract.id}`,
            });
        }

        return finalContract;
    }

    /**
     * Досрочное расторжение договора найма в период проживания (статус 'terminated')
     */
    static async terminateContract(
        id: string,
        role: 'host' | 'tenant',
        reason: string,
        comment?: string,
        actorUserId?: string
    ): Promise<IContract> {
        const contract = await this.getById(id, actorUserId);
        if (!contract) {
            throw new Error('Договор не найден или у вас нет к нему доступа');
        }

        if (contract.status !== 'active' && contract.status !== 'fully_signed') {
            throw new Error(`Досрочное расторжение возможно только для действующего договора. Текущий статус: ${contract.status}`);
        }

        const now = new Date().toISOString();
        const terminationData: IContractTermination = {
            terminatedAt: now,
            terminatedByRole: role,
            terminatedByUserId: actorUserId || null,
            reason: reason || 'Досрочное расторжение по соглашению сторон',
            comment: comment || null,
        };

        const supabase = getServiceClient();
        let updatedContract: IContract | null = null;

        try {
            const { data, error } = await supabase
                .from('contracts')
                .update({
                    status: 'terminated',
                    termination_data: terminationData,
                    updated_at: now,
                })
                .eq('id', id)
                .select('*, listings:listing_id(id, title, address, city, images)')
                .single();

            if (!error && data) {
                updatedContract = rowToContract(data as ContractRow);
            }
        } catch (e) {
            console.warn('[ContractsRepo.terminateContract Supabase failed, falling back to memory]', e);
        }

        const finalContract: IContract = updatedContract ?? {
            ...contract,
            status: 'terminated',
            terminationData,
            updatedAt: now,
        };
        globalScope.__contractsStore!.set(id, finalContract);

        // Отзыв цифровых ключей / политик доступа в умные замки (IoT)
        try {
            if (contract.tenantUserId) {
                await supabase
                    .from('access_policy')
                    .update({
                        status: 'revoked',
                        revoked_at: now,
                        revoke_reason: `contract_terminated: ${reason}`,
                    })
                    .eq('guest_user_id', contract.tenantUserId)
                    .eq('status', 'active');
            }
        } catch (err) {
            console.warn('[ContractsRepo.terminateContract] Failed to revoke IoT access policy:', err);
        }

        // Логирование в RentalEventLog
        try {
            void RentalEventLog.write({
                eventType: 'contract.terminated',
                aggregateType: 'contract',
                aggregateId: id,
                actorUserId: actorUserId || (role === 'host' ? contract.hostUserId : (contract.tenantUserId || 'counterpart')),
                payload: {
                    contractId: id,
                    contractNumber: contract.contractNumber,
                    role,
                    reason,
                    comment: comment || null,
                    terminatedAt: now,
                },
            });
        } catch {}

        return finalContract;
    }

    /**
     * Подтверждение прибытия гостя на объект (Stage 3)
     */
    static async confirmArrival(
        contractId: string,
        actor: { userId?: string; email?: string; token?: string } = {},
        input?: {
            coordinates?: { latitude: number; longitude: number; accuracy?: number } | null;
            note?: string | null;
        },
    ): Promise<IContract> {
        let contract = await this.getById(contractId).catch(() => null);
        if (!contract && actor.token) {
            contract = await this.getByInvitationToken(actor.token).catch(() => null);
        }

        if (!contract) {
            throw new Error('Договор найма не найден');
        }

        // 1. Проверка статуса: договор должен быть подписан или уже действовать
        if (contract.status !== 'fully_signed' && contract.status !== 'active') {
            throw new Error('Подтверждение прибытия возможно только для подписанного договора найма');
        }

        // 2. Проверка расчетного часа: нельзя подтвердить заезд заранее (если не разрешён ранний заезд)
        const checkInTime = contract.checkInTime || '14:00';
        const checkInDateTimeStr = `${contract.startDate}T${checkInTime}:00`;
        const checkInDate = new Date(checkInDateTimeStr);
        if (!isNaN(checkInDate.getTime()) && Date.now() < checkInDate.getTime()) {
            let earlyAllowed = false;
            try {
                const { AccessControlService } = await import('@/shared/lib/accessControlService');
                const accessEval = await AccessControlService.evaluateAccess({
                    contractId: contract.id,
                    actor: {
                        userId: actor.userId || contract.tenantUserId,
                        email: actor.email || contract.tenantEmail,
                        token: actor.token,
                    },
                    skipAudit: true,
                });
                earlyAllowed = Boolean(accessEval.requirements?.earlyAccessAllowed);
            } catch {
                earlyAllowed = false;
            }
            if (!earlyAllowed) {
                throw new Error(`Подтверждение прибытия доступно только с момента наступления расчетного часа заезда (${checkInTime})`);
            }
        }

        // 3. Проверка прав доступа: наниматель или гость по токену
        const isTenant =
            (actor.userId && contract.tenantUserId === actor.userId) ||
            (actor.email && contract.tenantEmail?.toLowerCase() === actor.email.toLowerCase());
        const isTokenValid = Boolean(
            actor.token && (contract.invitationId === actor.token || contract.id === actor.token),
        );

        if (!isTenant && !isTokenValid) {
            throw new Error('У вас нет доступа к подтверждению прибытия по данному договору');
        }

        // 4. Идемпотентность: если прибытие уже подтверждено, возвращаем существующий договор
        if (contract.arrivalData) {
            return contract;
        }

        const now = new Date().toISOString();
        const arrivalData: ICheckinArrival = {
            arrivedAt: now,
            arrivedByUserId: actor.userId || null,
            arrivedByName: contract.tenantData?.fullName || 'Гость',
            coordinates: input?.coordinates || null,
            note: input?.note?.trim() || null,
        };

        try {
            const supabase = getServiceClient();
            await supabase
                .from('contracts')
                .update({ arrival_data: arrivalData })
                .eq('id', contract.id);
        } catch {}

        const updatedContract: IContract = {
            ...contract,
            arrivalData,
            updatedAt: now,
        };

        if (globalScope.__contractsStore) {
            globalScope.__contractsStore.set(contract.id, updatedContract);
        }

        // Логирование в RentalEventLog
        try {
            void RentalEventLog.write({
                eventType: 'checkin.guest_arrived',
                aggregateType: 'contract',
                aggregateId: contract.id,
                actorUserId: actor.userId || 'guest',
                payload: {
                    contractId: contract.id,
                    contractNumber: contract.contractNumber,
                    arrivedAt: arrivalData.arrivedAt,
                    coordinates: arrivalData.coordinates,
                    note: arrivalData.note,
                },
            });
        } catch {}

        // Отправка email арендодателю
        if (contract.hostData?.email) {
            try {
                void sendGuestArrivedEmail(contract.hostData.email, {
                    contractNumber: contract.contractNumber,
                    propertyTitle: contract.propertyData?.title || 'Жилое помещение',
                    propertyAddress: contract.propertyData?.address || '',
                    tenantName: contract.tenantData?.fullName || 'Наниматель',
                    arrivedAt: arrivalData.arrivedAt,
                    note: arrivalData.note,
                    viewLink: `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/host/contracts/${contract.id}`,
                });
            } catch {}
        }

        return updatedContract;
    }

    /**
     * Сохранение результатов фотофиксации объекта при заезде (Stage 4)
     */
    static async saveInspection(
        contractId: string,
        actor: { userId?: string; email?: string; token?: string } = {},
        input: {
            roomsPhotos: IInspectionRoom[];
            metersData?: IInspectionMeters | null;
            defects?: IInspectionDefect[];
            generalComment?: string | null;
        },
    ): Promise<IContract> {
        let contract = await this.getById(contractId).catch(() => null);
        if (!contract && actor.token) {
            contract = await this.getByInvitationToken(actor.token).catch(() => null);
        }

        if (!contract) {
            throw new Error('Договор найма не найден');
        }

        // 1. Проверка статуса: договор должен быть подписан или уже действовать
        if (contract.status !== 'fully_signed' && contract.status !== 'active') {
            throw new Error('Фотофиксация объекта возможна только для подписанного договора найма');
        }

        // 2. Проверка прибытия: гость должен предварительно подтвердить прибытие
        if (!contract.arrivalData) {
            throw new Error('Перед фотофиксацией необходимо подтвердить прибытие на объект');
        }

        // 3. Проверка прав доступа: наниматель или гость по токену
        const isTenant =
            (actor.userId && contract.tenantUserId === actor.userId) ||
            (actor.email && contract.tenantEmail?.toLowerCase() === actor.email.toLowerCase());
        const isTokenValid = Boolean(
            actor.token && (contract.invitationId === actor.token || contract.id === actor.token),
        );

        if (!isTenant && !isTokenValid) {
            throw new Error('У вас нет доступа к сохранению результатов осмотра по данному договору');
        }

        // 4. Валидация входных данных: должны быть загружены фото
        const totalPhotos =
            (input.roomsPhotos || []).reduce((sum, r) => sum + (r.photoUrls?.length || 0), 0) +
            (input.defects || []).reduce((sum, d) => sum + (d.photoUrls?.length || 0), 0) +
            (input.metersData?.photoUrls?.length || 0);

        if (totalPhotos === 0) {
            throw new Error('Для завершения осмотра необходимо прикрепить хотя бы одну фотографию объекта');
        }

        const now = new Date().toISOString();
        const inspectionData: ICheckinInspection = {
            inspectedAt: now,
            inspectedByUserId: actor.userId || null,
            inspectedByName: contract.tenantData?.fullName || 'Гость',
            roomsPhotos: input.roomsPhotos || [],
            metersData: input.metersData || null,
            defects: input.defects || [],
            generalComment: input.generalComment?.trim() || null,
            status: 'completed',
        };

        try {
            const supabase = getServiceClient();
            await supabase
                .from('contracts')
                .update({ inspection_data: inspectionData })
                .eq('id', contract.id);
        } catch {}

        const updatedContract: IContract = {
            ...contract,
            inspectionData,
            updatedAt: now,
        };

        if (globalScope.__contractsStore) {
            globalScope.__contractsStore.set(contract.id, updatedContract);
        }

        // Фиксация события в аудит-логе RentalEventLog
        try {
            void RentalEventLog.write({
                eventType: 'checkin.inspection_completed',
                aggregateType: 'contract',
                aggregateId: contract.id,
                actorUserId: actor.userId || 'guest',
                payload: {
                    contractId: contract.id,
                    contractNumber: contract.contractNumber,
                    inspectedAt: inspectionData.inspectedAt,
                    photosCount: totalPhotos,
                    roomsCount: inspectionData.roomsPhotos.length,
                    defectsCount: inspectionData.defects?.length || 0,
                    metersData: inspectionData.metersData,
                },
            });
        } catch {}

        // Отправка email уведомления владельцу
        if (contract.hostData?.email) {
            try {
                const metersParts: string[] = [];
                if (inspectionData.metersData?.electricity) metersParts.push(`Э/э: ${inspectionData.metersData.electricity}`);
                if (inspectionData.metersData?.waterCold) metersParts.push(`ХВС: ${inspectionData.metersData.waterCold}`);
                if (inspectionData.metersData?.waterHot) metersParts.push(`ГВС: ${inspectionData.metersData.waterHot}`);
                const metersSummary = metersParts.length > 0 ? metersParts.join(', ') : null;

                void sendCheckinInspectionEmail(contract.hostData.email, {
                    contractNumber: contract.contractNumber,
                    propertyTitle: contract.propertyData?.title || 'Жилое помещение',
                    propertyAddress: contract.propertyData?.address || '',
                    tenantName: contract.tenantData?.fullName || 'Наниматель',
                    inspectedAt: inspectionData.inspectedAt,
                    photosCount: totalPhotos,
                    defectsCount: inspectionData.defects?.length || 0,
                    metersSummary,
                    viewLink: `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/host/contracts/${contract.id}`,
                });
            } catch {}
        }

        return updatedContract;
    }

    /**
     * Подача отчета о выселении гостем (Epic 10, Stage 1)
     */
    static async submitCheckoutReport(
        contractId: string,
        actor: { userId?: string; email?: string; token?: string } = {},
        input: {
            roomsPhotos: IInspectionRoom[];
            metersData?: IInspectionMeters | null;
            keysReturnMethod: KeysReturnMethod;
            keysReturnNote?: string | null;
            guestComment?: string | null;
        },
    ): Promise<IContract> {
        let contract = await this.getById(contractId).catch(() => null);
        if (!contract && actor.token) {
            contract = await this.getByInvitationToken(actor.token).catch(() => null);
        }

        if (!contract) {
            throw new Error('Договор найма не найден');
        }

        // 1. Проверка статуса: договор должен быть действующим или полностью подписанным
        if (contract.status !== 'active' && contract.status !== 'fully_signed') {
            throw new Error('Оформление выселения возможно только для действующего договора найма');
        }

        // 2. Проверка прав доступа: наниматель или гость по токену
        const isTenant =
            (actor.userId && contract.tenantUserId === actor.userId) ||
            (actor.email && contract.tenantEmail?.toLowerCase() === actor.email.toLowerCase());
        const isTokenValid = Boolean(
            actor.token && (contract.invitationId === actor.token || contract.id === actor.token),
        );

        if (!isTenant && !isTokenValid) {
            throw new Error('У вас нет доступа к отправке отчета о выселении по данному договору');
        }

        // 3. Запрет повторного изменения, если отчет уже подтвержден владельцем
        if (contract.checkoutData?.status === 'confirmed') {
            throw new Error('Отчет о выселении уже подтвержден арендодателем');
        }

        // 4. Валидация способа передачи ключей
        const validKeyMethods: KeysReturnMethod[] = ['keybox', 'left_inside', 'concierge', 'in_person'];
        if (!input.keysReturnMethod || !validKeyMethods.includes(input.keysReturnMethod)) {
            throw new Error('Укажите корректный способ возврата ключей');
        }

        // 5. Валидация фотографий: хотя бы 1 фото помещений или счетчиков
        const totalPhotos =
            (input.roomsPhotos || []).reduce((sum, r) => sum + (r.photoUrls?.length || 0), 0) +
            (input.metersData?.photoUrls?.length || 0);

        if (totalPhotos === 0) {
            throw new Error('Для завершения отчета необходимо прикрепить хотя бы одну фотографию состояния жилья');
        }

        const now = new Date().toISOString();
        const checkoutData: ICheckoutReport = {
            submittedAt: now,
            submittedByUserId: actor.userId || null,
            submittedByName: contract.tenantData?.fullName || 'Гость',
            roomsPhotos: input.roomsPhotos || [],
            metersData: input.metersData || null,
            keysReturnMethod: input.keysReturnMethod,
            keysReturnNote: input.keysReturnNote?.trim() || null,
            guestComment: input.guestComment?.trim() || null,
            status: 'submitted',
        };

        try {
            const supabase = getServiceClient();
            await supabase
                .from('contracts')
                .update({ checkout_data: checkoutData })
                .eq('id', contract.id);
        } catch {}

        const updatedContract: IContract = {
            ...contract,
            checkoutData,
            updatedAt: now,
        };

        if (globalScope.__contractsStore) {
            globalScope.__contractsStore.set(contract.id, updatedContract);
        }

        // Фиксация в аудит-логе RentalEventLog
        try {
            void RentalEventLog.write({
                eventType: 'checkout.report_submitted',
                aggregateType: 'checkout',
                aggregateId: contract.id,
                actorUserId: actor.userId || 'guest',
                payload: {
                    contractId: contract.id,
                    contractNumber: contract.contractNumber,
                    submittedAt: checkoutData.submittedAt,
                    photosCount: totalPhotos,
                    roomsCount: checkoutData.roomsPhotos.length,
                    metersData: checkoutData.metersData,
                    keysReturnMethod: checkoutData.keysReturnMethod,
                    keysReturnNote: checkoutData.keysReturnNote,
                },
            });
        } catch {}

        // Отправка email арендодателю
        if (contract.hostData?.email) {
            try {
                const metersParts: string[] = [];
                if (checkoutData.metersData?.electricity) metersParts.push(`Э/э: ${checkoutData.metersData.electricity}`);
                if (checkoutData.metersData?.waterCold) metersParts.push(`ХВС: ${checkoutData.metersData.waterCold}`);
                if (checkoutData.metersData?.waterHot) metersParts.push(`ГВС: ${checkoutData.metersData.waterHot}`);
                const metersSummary = metersParts.length > 0 ? metersParts.join(', ') : null;

                void sendGuestCheckoutReportEmail(contract.hostData.email, {
                    contractNumber: contract.contractNumber,
                    propertyTitle: contract.propertyData?.title || 'Жилое помещение',
                    propertyAddress: contract.propertyData?.address || '',
                    tenantName: contract.tenantData?.fullName || 'Наниматель',
                    submittedAt: checkoutData.submittedAt,
                    photosCount: totalPhotos,
                    keysReturnMethod: checkoutData.keysReturnMethod,
                    keysReturnNote: checkoutData.keysReturnNote,
                    metersSummary,
                    guestComment: checkoutData.guestComment,
                    viewLink: `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/contracts/${contract.id}`,
                });
            } catch {}
        }

        return updatedContract;
    }

    /**
     * Подтверждение выселения наймодателем (Epic 10, Stage 2)
     */
    static async confirmCheckout(
        contractId: string,
        actor: { userId?: string; email?: string } = {},
        input: {
            depositAction?: DepositAction;
            depositRefundAmount?: number;
            depositDeductions?: IDepositDeduction[];
            hostComment?: string | null;
        } = {},
    ): Promise<IContract> {
        const contract = await this.getById(contractId);
        if (!contract) {
            throw new Error('Договор найма не найден');
        }

        // 1. Проверка прав: подтверждать выселение может только наймодатель
        const isHost =
            (actor.userId && contract.hostUserId === actor.userId) ||
            (actor.email && contract.hostData?.email?.toLowerCase() === actor.email.toLowerCase());

        if (!isHost) {
            throw new Error('Подтверждать выселение может только арендодатель (наймодатель)');
        }

        // 2. Идемпотентность / защита от повторного подтверждения
        if (contract.checkoutData?.status === 'confirmed') {
            return contract;
        }

        // 3. Проверка отчета гостя: отчет должен быть предварительно подан
        if (!contract.checkoutData) {
            throw new Error('Гость еще не отправил отчет о выселении');
        }

        // 4. Проверка статуса: договор должен быть active (или fully_signed)
        if (contract.status !== 'active' && contract.status !== 'fully_signed') {
            throw new Error('Подтверждение выселения возможно только для действующего договора найма');
        }

        // 5. Валидация сумм залога
        const contractDeposit = contract.deposit || 0;
        let refundAmount = contractDeposit;

        if (input.depositRefundAmount !== undefined) {
            if (input.depositRefundAmount < 0) {
                throw new Error('Сумма возврата залога не может быть отрицательной');
            }
            if (input.depositRefundAmount > contractDeposit) {
                throw new Error(
                    `Сумма возврата залога (${input.depositRefundAmount} ₽) не может превышать сумму залога по договору (${contractDeposit} ₽)`,
                );
            }
            refundAmount = input.depositRefundAmount;
        } else if (input.depositDeductions && input.depositDeductions.length > 0) {
            const totalDeductions = input.depositDeductions.reduce((sum, d) => sum + (d.amount || 0), 0);
            refundAmount = Math.max(0, contractDeposit - totalDeductions);
        }

        const now = new Date().toISOString();
        const updatedCheckoutData: ICheckoutReport = {
            ...contract.checkoutData,
            status: 'confirmed',
            confirmedAt: now,
            confirmedByUserId: actor.userId || null,
            confirmedByName: contract.hostData?.fullName || 'Наймодатель',
            depositAction:
                input.depositAction ||
                (refundAmount === contractDeposit
                    ? 'full_refund'
                    : refundAmount === 0
                    ? 'withheld'
                    : 'partial_refund'),
            depositRefundAmount: refundAmount,
            depositDeductions: input.depositDeductions || [],
            hostComment: input.hostComment?.trim() || null,
        };

        const completionData: IContractCompletion = {
            completedAt: now,
            completedByUserId: actor.userId || null,
            returnDepositConfirmed: refundAmount > 0,
            depositReturned: refundAmount > 0,
            depositReturnAmount: refundAmount,
            note: input.hostComment?.trim() || 'Выселение подтверждено наймодателем онлайн',
        };

        try {
            const supabase = getServiceClient();
            await supabase
                .from('contracts')
                .update({
                    status: 'completed',
                    checkout_data: updatedCheckoutData,
                    completion_data: completionData,
                    updated_at: now,
                })
                .eq('id', contract.id);
        } catch {}

        const updatedContract: IContract = {
            ...contract,
            status: 'completed',
            checkoutData: updatedCheckoutData,
            completionData,
            updatedAt: now,
        };

        if (globalScope.__contractsStore) {
            globalScope.__contractsStore.set(contract.id, updatedContract);
        }

        // Истечение цифровых ключей доступа при подтвержденном выселении (Epic 8)
        try {
            const { AccessControlService } = await import('@/shared/lib/accessControlService');
            await AccessControlService.expireAccessForContract(contract.id, 'checkout_confirmed');
        } catch (err) {
            console.warn('[ContractsRepo.confirmCheckout] Failed to expire access policy:', err);
        }

        // Логирование событий в аудит-логе
        try {
            void RentalEventLog.write({
                eventType: 'checkout.confirmed',
                aggregateType: 'checkout',
                aggregateId: contract.id,
                actorUserId: actor.userId || 'host',
                payload: {
                    contractId: contract.id,
                    contractNumber: contract.contractNumber,
                    confirmedAt: now,
                    depositRefundAmount: refundAmount,
                    depositDeductions: updatedCheckoutData.depositDeductions,
                    hostComment: updatedCheckoutData.hostComment,
                },
            });

            void RentalEventLog.write({
                eventType: 'checkout.completed',
                aggregateType: 'checkout',
                aggregateId: contract.id,
                actorUserId: actor.userId || 'host',
                payload: {
                    contractId: contract.id,
                    contractNumber: contract.contractNumber,
                    completedAt: now,
                },
            });

            void RentalEventLog.write({
                eventType: 'contract.completed',
                aggregateType: 'contract',
                aggregateId: contract.id,
                actorUserId: actor.userId || 'host',
                payload: {
                    contractId: contract.id,
                    contractNumber: contract.contractNumber,
                    completedAt: now,
                    depositReturnAmount: refundAmount,
                    note: completionData.note,
                },
            });
        } catch {}

        // Отправка email нанимателю
        if (contract.tenantEmail) {
            try {
                void sendCheckoutConfirmedEmail(contract.tenantEmail, {
                    contractNumber: contract.contractNumber,
                    propertyTitle: contract.propertyData?.title || 'Жилое помещение',
                    propertyAddress: contract.propertyData?.address || '',
                    tenantName: contract.tenantData?.fullName || 'Наниматель',
                    confirmedAt: now,
                    depositRefundAmount: refundAmount,
                    depositDeductions: updatedCheckoutData.depositDeductions,
                    hostComment: updatedCheckoutData.hostComment,
                    viewLink: `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/contracts/${contract.id}`,
                });
            } catch {}
        }

        return updatedContract;
    }
}
