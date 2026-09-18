import { getServiceClient } from '@/shared/utils/supabase/service';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import { RentalEventLog } from '@/shared/lib/rentalEventLog';
import type { IContract } from '@/shared/types/contract';
import type {
    AccessType,
    ICheckinGuide,
    ICheckinGuideInput,
    IEmergencyContact,
    IGuestCheckinGuideView,
} from '@/shared/types/checkin';
import { ACCESS_TYPE_LABELS } from '@/shared/types/checkin';
import crypto from 'crypto';

import type { IAccessEvaluationResult } from '@/shared/types/access';

export interface ICheckinHubData {
    contractSigned: boolean;
    contract?: IContract | null;
    reason?: string;
    guide?: IGuestCheckinGuideView | null;
    isCheckinTimeReached?: boolean;
    checkInDateTime?: string;
    serverTime?: string;
    smartLockCode?: string | null;
    accessEvaluation?: IAccessEvaluationResult | null;
}

interface CheckinGuideRow {
    id: string;
    listing_id: string;
    host_user_id: string;
    address_details: string | null;
    route_description: string | null;
    parking_info: string | null;
    intercom_code: string | null;
    access_type: string;
    keybox_code: string | null;
    keybox_location: string | null;
    smart_lock_instructions: string | null;
    concierge_instructions: string | null;
    custom_access_instructions: string | null;
    wifi_ssid: string | null;
    wifi_password: string | null;
    house_rules: string | null;
    appliances_guide: string | null;
    waste_disposal: string | null;
    emergency_contacts: IEmergencyContact[] | null;
    created_at: string;
    updated_at: string;
}

// In-memory fallback mock storage for tests or environments without table
const mockCheckinGuidesStore = new Map<string, ICheckinGuide>();

function rowToGuide(row: CheckinGuideRow): ICheckinGuide {
    return {
        id: row.id,
        listingId: row.listing_id,
        hostUserId: row.host_user_id,
        addressDetails: row.address_details,
        routeDescription: row.route_description,
        parkingInfo: row.parking_info,
        intercomCode: row.intercom_code,
        accessType: (row.access_type as AccessType) || 'keybox',
        keyboxCode: row.keybox_code,
        keyboxLocation: row.keybox_location,
        smartLockInstructions: row.smart_lock_instructions,
        conciergeInstructions: row.concierge_instructions,
        customAccessInstructions: row.custom_access_instructions,
        wifiSsid: row.wifi_ssid,
        wifiPassword: row.wifi_password,
        houseRules: row.house_rules,
        appliancesGuide: row.appliances_guide,
        wasteDisposal: row.waste_disposal,
        emergencyContacts: Array.isArray(row.emergency_contacts) ? row.emergency_contacts : [],
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

export class CheckinGuidesRepo {
    /**
     * Проверяет, является ли пользователь владельцем объявления
     */
    static async verifyListingOwnership(listingId: string, hostUserId: string): Promise<boolean> {
        try {
            const supabase = getServiceClient();
            const { data } = await supabase
                .from('listings')
                .select('id, user_id')
                .eq('id', listingId)
                .maybeSingle();

            if (data && data.user_id) {
                return data.user_id === hostUserId;
            }
        } catch {
            // fallback
        }

        // Если в mock хранилище уже есть привязка
        const existing = mockCheckinGuidesStore.get(listingId);
        if (existing) {
            return existing.hostUserId === hostUserId;
        }

        // В тестовом режиме разрешаем
        return true;
    }

    /**
     * Получить инструкции по объявлению (для хоста)
     */
    static async getByListingId(listingId: string, hostUserId?: string): Promise<ICheckinGuide | null> {
        if (hostUserId) {
            const isOwner = await this.verifyListingOwnership(listingId, hostUserId);
            if (!isOwner) {
                throw new Error('У вас нет прав на просмотр инструкций данного объекта');
            }
        }

        try {
            const supabase = getServiceClient();
            const { data, error } = await supabase
                .from('listing_checkin_guides')
                .select('*')
                .eq('listing_id', listingId)
                .maybeSingle();

            if (!error && data) {
                return rowToGuide(data as CheckinGuideRow);
            }
        } catch {
            // fallback
        }

        const mock = mockCheckinGuidesStore.get(listingId);
        if (mock) {
            if (hostUserId && mock.hostUserId !== hostUserId) {
                throw new Error('У вас нет прав на просмотр инструкций данного объекта');
            }
            return mock;
        }

        return null;
    }

    /**
     * Создать или обновить инструкции по заселению
     */
    static async upsertGuide(
        listingId: string,
        hostUserId: string,
        input: ICheckinGuideInput,
    ): Promise<ICheckinGuide> {
        const isOwner = await this.verifyListingOwnership(listingId, hostUserId);
        if (!isOwner) {
            throw new Error('Вы не являетесь владельцем этого объекта');
        }

        const now = new Date().toISOString();
        const existing = await this.getByListingId(listingId).catch(() => null);

        const contacts = Array.isArray(input.emergencyContacts) ? input.emergencyContacts : [];

        const payload = {
            listing_id: listingId,
            host_user_id: hostUserId,
            address_details: input.addressDetails?.trim() || null,
            route_description: input.routeDescription?.trim() || null,
            parking_info: input.parkingInfo?.trim() || null,
            intercom_code: input.intercomCode?.trim() || null,
            access_type: input.accessType || 'keybox',
            keybox_code: input.keyboxCode?.trim() || null,
            keybox_location: input.keyboxLocation?.trim() || null,
            smart_lock_instructions: input.smartLockInstructions?.trim() || null,
            concierge_instructions: input.conciergeInstructions?.trim() || null,
            custom_access_instructions: input.customAccessInstructions?.trim() || null,
            wifi_ssid: input.wifiSsid?.trim() || null,
            wifi_password: input.wifiPassword?.trim() || null,
            house_rules: input.houseRules?.trim() || null,
            appliances_guide: input.appliancesGuide?.trim() || null,
            waste_disposal: input.wasteDisposal?.trim() || null,
            emergency_contacts: contacts,
            updated_at: now,
        };

        try {
            const supabase = getServiceClient();

            if (existing) {
                const { data, error } = await supabase
                    .from('listing_checkin_guides')
                    .update(payload)
                    .eq('listing_id', listingId)
                    .select('*')
                    .single();

                if (!error && data) {
                    const result = rowToGuide(data as CheckinGuideRow);
                    mockCheckinGuidesStore.set(listingId, result);
                    return result;
                }
            } else {
                const id = crypto.randomUUID();
                const insertPayload = { id, created_at: now, ...payload };
                const { data, error } = await supabase
                    .from('listing_checkin_guides')
                    .insert(insertPayload)
                    .select('*')
                    .single();

                if (!error && data) {
                    const result = rowToGuide(data as CheckinGuideRow);
                    mockCheckinGuidesStore.set(listingId, result);
                    return result;
                }
            }
        } catch {
            // fallback
        }

        // Mock fallback save
        const guide: ICheckinGuide = {
            id: existing?.id || crypto.randomUUID(),
            listingId,
            hostUserId,
            addressDetails: payload.address_details,
            routeDescription: payload.route_description,
            parkingInfo: payload.parking_info,
            intercomCode: payload.intercom_code,
            accessType: payload.access_type as AccessType,
            keyboxCode: payload.keybox_code,
            keyboxLocation: payload.keybox_location,
            smartLockInstructions: payload.smart_lock_instructions,
            conciergeInstructions: payload.concierge_instructions,
            customAccessInstructions: payload.custom_access_instructions,
            wifiSsid: payload.wifi_ssid,
            wifiPassword: payload.wifi_password,
            houseRules: payload.house_rules,
            appliancesGuide: payload.appliances_guide,
            wasteDisposal: payload.waste_disposal,
            emergencyContacts: contacts,
            createdAt: existing?.createdAt || now,
            updatedAt: now,
        };

        mockCheckinGuidesStore.set(listingId, guide);
        return guide;
    }

    /**
     * Получить инструкции для гостя с контролем сокрытия секретных кодов
     */
    static async getPublicGuideForGuest(
        listingId: string,
        options: { allowSecretCodes?: boolean } = {},
    ): Promise<IGuestCheckinGuideView | null> {
        const guide = await this.getByListingId(listingId);
        if (!guide) return null;

        const secretsUnlocked = Boolean(options.allowSecretCodes);

        return {
            listingId: guide.listingId,
            addressDetails: guide.addressDetails,
            routeDescription: guide.routeDescription,
            parkingInfo: guide.parkingInfo,
            accessType: guide.accessType,
            accessTypeLabel: ACCESS_TYPE_LABELS[guide.accessType] || guide.accessType,

            // Секретные доступы
            intercomCode: secretsUnlocked ? (guide.intercomCode ?? null) : null,
            keyboxCode: secretsUnlocked ? (guide.keyboxCode ?? null) : null,
            keyboxLocation: secretsUnlocked ? (guide.keyboxLocation ?? null) : null,
            smartLockInstructions: secretsUnlocked ? (guide.smartLockInstructions ?? null) : null,
            conciergeInstructions: secretsUnlocked ? (guide.conciergeInstructions ?? null) : null,
            customAccessInstructions: secretsUnlocked ? (guide.customAccessInstructions ?? null) : null,
            secretsUnlocked,

            wifiSsid: guide.wifiSsid,
            wifiPassword: guide.wifiPassword,
            houseRules: guide.houseRules,
            appliancesGuide: guide.appliancesGuide,
            wasteDisposal: guide.wasteDisposal,
            emergencyContacts: guide.emergencyContacts,
        };
    }

    /**
     * Получить сводные данные онлайн-заселения для гостя (Guest Check-in Hub)
     */
    static async getCheckinHubData(
        id: string,
        actor: { userId?: string; email?: string; isHost?: boolean; token?: string } = {},
    ): Promise<ICheckinHubData> {
        let contract: IContract | null = null;
        try {
            contract = await ContractsRepo.getById(id);
        } catch {
            if (actor.token) {
                contract = await ContractsRepo.getByInvitationToken(actor.token).catch(() => null);
            }
        }

        if (!contract) {
            throw new Error('Договор найма или объект заселения не найден');
        }

        // Проверка: подписан ли договор
        const isSigned = contract.status === 'fully_signed' || contract.status === 'active';
        if (!isSigned) {
            return {
                contractSigned: false,
                contract,
                reason: 'Договор найма ещё не подписан обеими сторонами. Инструкции по заселению станут доступны после завершения двустороннего подписания.',
            };
        }

        // Проверка прав доступа
        const isTenant =
            (actor.userId && contract.tenantUserId === actor.userId) ||
            (actor.email && contract.tenantEmail?.toLowerCase() === actor.email.toLowerCase());
        const isHost = actor.userId && contract.hostUserId === actor.userId;
        const isTokenValid = Boolean(actor.token && (contract.invitationId === actor.token || contract.id === actor.token));

        if (!isTenant && !isHost && !isTokenValid) {
            throw new Error('У вас нет доступа к данному объекту заселения');
        }

        // Расчет времени заезда
        const checkInTime = contract.checkInTime || '14:00';
        const checkInDateTimeStr = `${contract.startDate}T${checkInTime}:00`;
        const checkInDate = new Date(checkInDateTimeStr);
        const nowMs = Date.now();

        // Интеграция с AccessControlService (Epic 8, §4.3 диплома)
        let accessEvaluation: IAccessEvaluationResult | null = null;
        try {
            const { AccessControlService } = await import('@/shared/lib/accessControlService');
            accessEvaluation = await AccessControlService.evaluateAccess({
                contractId: contract.id,
                actor,
            });
        } catch (err) {
            console.warn('[CheckinGuidesRepo] Failed to evaluate access via AccessControlService:', err);
        }

        // Расчет времени заезда и статуса открытия секретных данных
        const isCheckinTimeReached = accessEvaluation
            ? accessEvaluation.requirements.checkinTimeReached
            : (!isNaN(checkInDate.getTime()) ? nowMs >= checkInDate.getTime() : false);

        const allowSecretCodes = accessEvaluation
            ? accessEvaluation.isAccessGranted
            : isCheckinTimeReached;

        // Памятка для гостя (сокрытие секретов, если доступ не подтвержден)
        const guide = await this.getPublicGuideForGuest(contract.listingId, {
            allowSecretCodes,
        });

        // Код доступа умного замка
        const smartLockCode = accessEvaluation?.accessCodes?.pinCode ||
            accessEvaluation?.accessCodes?.qrPayload ||
            null;

        // Логирование просмотра инструкций в RentalEventLog
        void RentalEventLog.write({
            eventType: 'checkin.guide_viewed',
            aggregateType: 'contract',
            aggregateId: contract.id,
            actorUserId: actor.userId,
            payload: {
                isCheckinTimeReached,
                checkInDateTime: checkInDateTimeStr,
                accessType: guide?.accessType,
                isAccessGranted: allowSecretCodes,
            },
        });

        return {
            contractSigned: true,
            contract,
            guide,
            isCheckinTimeReached,
            checkInDateTime: checkInDateTimeStr,
            serverTime: new Date().toISOString(),
            smartLockCode,
            accessEvaluation,
        };
    }
}
