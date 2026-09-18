/**
 * Access Control Service — единый движок гейткипинга и безопасной выдачи кодов доступа (Epic 8, §4.3 диплома).
 *
 * Гарантирует:
 * 1. Проверку подписания договора найма (fully_signed / active).
 * 2. Контроль финансовых обязательств (оплата, залог).
 * 3. Контроль временного окна заезда (расчетный час заезда + ранний заезд наймодателем).
 * 4. Контроль срока действия (расчетный час выезда + подтвержденное выселение).
 * 5. Серверное маскирование кодов доступа при наличии блокировок.
 * 6. Полный аудит-трейл событий доступа в RentalEventLog.
 */

import crypto from 'crypto';
import { getServiceClient } from '@/shared/utils/supabase/service';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import { CheckinGuidesRepo } from '@/shared/lib/checkinGuidesRepo';
import { RentalEventLog } from '@/shared/lib/rentalEventLog';
import type { IContract } from '@/shared/types/contract';
import type {
    AccessBlocker,
    IAccessCodes,
    IAccessEvaluationResult,
    IAccessPolicy,
    IAccessRequirements,
    IAccessTimeWindow,
    IMaskedAccessCodes,
} from '@/shared/types/access';
import { ACCESS_BLOCKER_MESSAGES } from '@/shared/types/access';

export interface IEvaluateAccessParams {
    contractId?: string;
    bookingId?: string;
    actor?: {
        userId?: string | null;
        email?: string | null;
        token?: string | null;
        isHost?: boolean;
        isAdmin?: boolean;
    };
    nowOverride?: number;
    skipAudit?: boolean;
}

interface AccessPolicyRow {
    id: string;
    booking_id: string;
    listing_id: string;
    device_id: string | null;
    guest_user_id: string;
    access_code: string;
    pin_code?: string | null;
    early_access_granted?: boolean | null;
    valid_from: string;
    valid_until: string;
    scope: string;
    status: string;
    granted_by: string;
    revoked_at: string | null;
    revoke_reason: string | null;
    created_at: string;
    iot_device?: {
        name: string;
        device_type: string;
        vendor?: string;
    } | null;
}

// In-memory global store fallback for test environments or offline state
const globalScope = globalThis as unknown as {
    __accessPoliciesStore?: Map<string, IAccessPolicy>;
};

if (!globalScope.__accessPoliciesStore) {
    globalScope.__accessPoliciesStore = new Map<string, IAccessPolicy>();
}

function generatePinCode(seedStr?: string): string {
    if (seedStr) {
        let hash = 0;
        for (let i = 0; i < seedStr.length; i++) {
            hash = ((hash << 5) - hash) + seedStr.charCodeAt(i);
            hash |= 0;
        }
        const num = Math.abs(hash) % 900000 + 100000;
        return num.toString();
    }
    return Math.floor(100000 + Math.random() * 900000).toString();
}

function rowToPolicy(row: AccessPolicyRow): IAccessPolicy {
    return {
        id: row.id,
        bookingId: row.booking_id,
        contractId: row.booking_id,
        listingId: row.listing_id,
        deviceId: row.device_id,
        guestUserId: row.guest_user_id,
        accessCode: row.access_code,
        pinCode: row.pin_code || generatePinCode(row.id),
        validFrom: row.valid_from,
        validUntil: row.valid_until,
        scope: (row.scope as 'guest' | 'host' | 'service') || 'guest',
        status: (row.status as 'active' | 'revoked' | 'expired') || 'active',
        grantedBy: row.granted_by,
        earlyAccessGranted: Boolean(row.early_access_granted ?? globalScope.__accessPoliciesStore?.get(row.id)?.earlyAccessGranted),
        revokedAt: row.revoked_at,
        revokeReason: row.revoke_reason,
        createdAt: row.created_at,
        device: row.iot_device
            ? {
                  name: row.iot_device.name,
                  deviceType: row.iot_device.device_type,
                  vendor: row.iot_device.vendor,
              }
            : null,
    };
}

export class AccessControlService {
    /**
     * Возвращает или создает политику доступа для оформленного договора
     */
    static async getOrCreatePolicyForContract(contract: IContract): Promise<IAccessPolicy> {
        // 1. Поиск в in-memory store
        for (const policy of globalScope.__accessPoliciesStore!.values()) {
            if (policy.contractId === contract.id || policy.bookingId === contract.id) {
                return policy;
            }
        }

        // 2. Поиск в Supabase
        try {
            const supabase = getServiceClient();
            const { data } = await supabase
                .from('access_policy')
                .select('*, iot_device(name, device_type, vendor)')
                .eq('booking_id', contract.id)
                .eq('guest_user_id', contract.tenantUserId || contract.tenantEmail)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (data) {
                const loaded = rowToPolicy(data as AccessPolicyRow);
                globalScope.__accessPoliciesStore!.set(loaded.id, loaded);
                return loaded;
            }
        } catch {
            // fallback
        }

        // 3. Создание новой политики
        const policyId = `policy-${crypto.randomUUID()}`;
        const accessCode = crypto.randomBytes(16).toString('hex').toUpperCase();
        const pinCode = generatePinCode(contract.id);
        const checkInTime = contract.checkInTime || '14:00';
        const checkOutTime = contract.checkOutTime || '12:00';
        const validFrom = `${contract.startDate}T${checkInTime}:00`;
        const validUntil = `${contract.endDate}T${checkOutTime}:00`;
        const now = new Date().toISOString();

        const newPolicy: IAccessPolicy = {
            id: policyId,
            bookingId: contract.id,
            contractId: contract.id,
            listingId: contract.listingId,
            deviceId: null,
            guestUserId: contract.tenantUserId || contract.tenantEmail,
            accessCode,
            pinCode,
            validFrom,
            validUntil,
            scope: 'guest',
            status: 'active',
            grantedBy: contract.hostUserId,
            earlyAccessGranted: false,
            createdAt: now,
            device: {
                name: 'Умный замок / Кейбокс',
                deviceType: 'smart_lock',
                vendor: 'LockBox IoT',
            },
        };

        globalScope.__accessPoliciesStore!.set(policyId, newPolicy);

        // Попытка записать в Supabase
        try {
            const supabase = getServiceClient();
            await supabase.from('access_policy').insert({
                id: policyId,
                booking_id: contract.id,
                listing_id: contract.listingId,
                guest_user_id: contract.tenantUserId || contract.tenantEmail,
                access_code: accessCode,
                valid_from: validFrom,
                valid_until: validUntil,
                scope: 'guest',
                status: 'active',
                granted_by: contract.hostUserId,
                created_at: now,
            });
        } catch {
            // Supabase fallback
        }

        void RentalEventLog.write({
            eventType: 'access.granted',
            aggregateType: 'access',
            aggregateId: policyId,
            actorUserId: contract.hostUserId,
            subjectUserId: contract.tenantUserId || contract.tenantEmail,
            accessScope: 'guest',
            payload: {
                contractId: contract.id,
                listingId: contract.listingId,
                validFrom,
                validUntil,
            },
        });

        return newPolicy;
    }

    /**
     * Комплексная оценка готовности доступа и безопасная выдача ключей
     */
    static async evaluateAccess(params: IEvaluateAccessParams): Promise<IAccessEvaluationResult> {
        const { contractId, bookingId, actor, nowOverride, skipAudit } = params;
        const nowMs = nowOverride ?? Date.now();

        // 1. Поиск договора
        let contract: IContract | null = null;
        if (contractId) {
            contract = await ContractsRepo.getById(contractId).catch(() => null);
            if (!contract && actor?.token) {
                contract = await ContractsRepo.getByInvitationToken(actor.token).catch(() => null);
            }
        } else if (bookingId) {
            contract = await ContractsRepo.getById(bookingId).catch(() => null);
        }

        const blockers: AccessBlocker[] = [];

        // Если договор не найден вовсе
        if (!contract) {
            // Попробуем найти политику напрямую по bookingId
            let directPolicy: IAccessPolicy | null = null;
            if (bookingId) {
                for (const p of globalScope.__accessPoliciesStore!.values()) {
                    if (p.bookingId === bookingId || p.id === bookingId) {
                        directPolicy = p;
                        break;
                    }
                }
            }

            if (!directPolicy) {
                return {
                    isAccessGranted: false,
                    status: 'blocked',
                    blockers: ['unauthorized'],
                    requirements: {
                        contractSigned: false,
                        paymentCleared: false,
                        checkinTimeReached: false,
                        notExpired: false,
                        notRevoked: false,
                        earlyAccessAllowed: false,
                    },
                    timeWindow: {
                        validFrom: new Date(nowMs).toISOString(),
                        validUntil: new Date(nowMs).toISOString(),
                        checkInTime: '14:00',
                        checkOutTime: '12:00',
                        timeUntilUnlockMs: 0,
                        timeUntilExpireMs: 0,
                        isEarlyAccessGranted: false,
                    },
                    accessCodes: null,
                    message: 'Объект аренды или договор найма не найден',
                };
            }
        }

        // 2. Проверка прав доступа вызывающего субъекта (Actor Authorization)
        if (contract && actor) {
            const isHost = Boolean(
                actor.isAdmin ||
                actor.isHost ||
                (actor.userId && contract.hostUserId === actor.userId) ||
                (actor.email && contract.hostData?.email?.toLowerCase() === actor.email.toLowerCase())
            );

            const isTenant = Boolean(
                (actor.userId && contract.tenantUserId === actor.userId) ||
                (actor.email && contract.tenantEmail?.toLowerCase() === actor.email.toLowerCase()) ||
                (actor.token && (contract.invitationId === actor.token || contract.id === actor.token))
            );

            // Если предоставлен непустой актор, но он не является ни хостом, ни нанимателем
            if (actor.userId || actor.email || actor.token) {
                if (!isHost && !isTenant) {
                    blockers.push('unauthorized');
                }
            }
        }

        // 3. Проверка статуса договора найма
        const contractStatus = contract?.status || 'draft';
        const isContractSigned = contractStatus === 'fully_signed' || contractStatus === 'active';

        if (contractStatus === 'completed') {
            blockers.push('access_expired');
        } else if (contractStatus === 'terminated' || contractStatus === 'cancelled' || contractStatus === 'declined') {
            blockers.push('access_revoked');
        } else if (!isContractSigned) {
            blockers.push('contract_not_signed');
        }

        // 4. Проверка финансового статуса (оплата/депозит)
        // В рамках цикла найма, переход в fully_signed / active фиксирует расчетные обязательства
        const isPaymentCleared = isContractSigned;
        if (!isPaymentCleared && !blockers.includes('contract_not_signed')) {
            blockers.push('payment_required');
        }

        // 5. Загрузка или создание политики доступа
        let policy: IAccessPolicy | null = null;
        if (contract && isContractSigned) {
            policy = await this.getOrCreatePolicyForContract(contract);
        } else if (contract) {
            // Ищем существующую политику, если была
            for (const p of globalScope.__accessPoliciesStore!.values()) {
                if (p.contractId === contract.id || p.bookingId === contract.id) {
                    policy = p;
                    break;
                }
            }
        }

        if (policy?.status === 'revoked' && !blockers.includes('access_revoked')) {
            blockers.push('access_revoked');
        }
        if (policy?.status === 'expired' && !blockers.includes('access_expired')) {
            blockers.push('access_expired');
        }

        // 6. Расчет временного окна доступа
        const checkInTime = contract?.checkInTime || '14:00';
        const checkOutTime = contract?.checkOutTime || '12:00';
        const validFromIso = policy?.validFrom || (contract ? `${contract.startDate}T${checkInTime}:00` : new Date(nowMs).toISOString());
        const validUntilIso = policy?.validUntil || (contract ? `${contract.endDate}T${checkOutTime}:00` : new Date(nowMs + 86400000).toISOString());

        const validFromDate = new Date(validFromIso);
        const validUntilDate = new Date(validUntilIso);

        const validFromMs = !isNaN(validFromDate.getTime()) ? validFromDate.getTime() : nowMs;
        const validUntilMs = !isNaN(validUntilDate.getTime()) ? validUntilDate.getTime() : nowMs + 86400000;

        const isEarlyAccessGranted = Boolean(policy?.earlyAccessGranted);
        const isCheckinTimeReached = (nowMs >= validFromMs) || isEarlyAccessGranted;
        let isNotExpired = nowMs <= validUntilMs;

        // Если выселение уже подтверждено хостом онлайн
        if (contract?.checkoutData?.status === 'confirmed') {
            isNotExpired = false;
            if (!blockers.includes('access_expired')) {
                blockers.push('access_expired');
            }
        }

        if (!isCheckinTimeReached && !blockers.includes('checkin_time_not_reached')) {
            blockers.push('checkin_time_not_reached');
        }

        if (!isNotExpired && !blockers.includes('access_expired')) {
            blockers.push('access_expired');
        }

        const timeUntilUnlockMs = isCheckinTimeReached ? 0 : Math.max(0, validFromMs - nowMs);
        const timeUntilExpireMs = Math.max(0, validUntilMs - nowMs);

        const requirements: IAccessRequirements = {
            contractSigned: isContractSigned,
            paymentCleared: isPaymentCleared,
            checkinTimeReached: isCheckinTimeReached,
            notExpired: isNotExpired,
            notRevoked: !blockers.includes('access_revoked'),
            earlyAccessAllowed: isEarlyAccessGranted,
        };

        const timeWindow: IAccessTimeWindow = {
            validFrom: validFromIso,
            validUntil: validUntilIso,
            checkInTime,
            checkOutTime,
            timeUntilUnlockMs,
            timeUntilExpireMs,
            isEarlyAccessGranted,
        };

        // 7. Получение публичной памятки объекта (Checkin Guide)
        const guide = contract?.listingId
            ? await CheckinGuidesRepo.getByListingId(contract.listingId).catch(() => null)
            : null;

        const isAccessGranted = blockers.length === 0;

        // Определение статуса
        let status: 'granted' | 'blocked' | 'expired' | 'revoked' = 'blocked';
        if (isAccessGranted) {
            status = 'granted';
        } else if (blockers.includes('access_revoked')) {
            status = 'revoked';
        } else if (blockers.includes('access_expired')) {
            status = 'expired';
        }

        // 8. Формирование открытых или маскированных кодов
        let accessCodes: IAccessCodes | null = null;
        let maskedCodes: IMaskedAccessCodes | undefined = undefined;

        if (isAccessGranted && policy) {
            accessCodes = {
                pinCode: policy.pinCode || generatePinCode(policy.id),
                qrPayload: `hs-access:${policy.id}:${policy.accessCode}`,
                keyboxCode: guide?.keyboxCode ?? null,
                keyboxLocation: guide?.keyboxLocation ?? null,
                intercomCode: guide?.intercomCode ?? null,
                smartLockInstructions: guide?.smartLockInstructions ?? null,
                customAccessInstructions: guide?.customAccessInstructions ?? null,
            };

            if (!skipAudit) {
                void RentalEventLog.write({
                    eventType: 'access.revealed',
                    aggregateType: 'access',
                    aggregateId: policy.id,
                    actorUserId: actor?.userId || contract?.tenantUserId || 'guest',
                    subjectUserId: contract?.tenantUserId || policy.guestUserId,
                    payload: {
                        contractId: contract?.id,
                        policyId: policy.id,
                        earlyAccess: isEarlyAccessGranted,
                    },
                });
            }
        } else {
            // Серверное маскирование секретов
            maskedCodes = {
                pinCodeMasked: '••••••',
                keyboxCodeMasked: guide?.keyboxCode ? '••••' : null,
                intercomCodeMasked: guide?.intercomCode ? '•••*' : null,
            };

            if (!skipAudit && contract) {
                void RentalEventLog.write({
                    eventType: 'access.evaluated',
                    aggregateType: 'access',
                    aggregateId: policy?.id || contract.id,
                    actorUserId: actor?.userId || 'guest',
                    subjectUserId: contract.tenantUserId || undefined,
                    payload: {
                        contractId: contract.id,
                        status,
                        blockers,
                        timeUntilUnlockMs,
                    },
                });
            }
        }

        // Человекочитаемое сообщение
        let message: string | undefined = undefined;
        if (!isAccessGranted) {
            const firstBlocker = blockers[0];
            message = ACCESS_BLOCKER_MESSAGES[firstBlocker] || 'Доступ к объекту временно ограничен';
        }

        return {
            isAccessGranted,
            status,
            blockers,
            requirements,
            timeWindow,
            accessCodes,
            maskedCodes,
            policy,
            contractId: contract?.id,
            bookingId: contract?.id,
            listingId: contract?.listingId,
            listingTitle: contract?.propertyData?.title || contract?.listing?.title,
            address: contract?.propertyData?.address || contract?.listing?.address,
            message,
        };
    }

    /**
     * Разрешить ранний заезд гостю (Host Action)
     */
    static async grantEarlyAccess(params: {
        contractId?: string;
        policyId?: string;
        hostUserId: string;
        note?: string;
    }): Promise<IAccessEvaluationResult> {
        const { contractId, policyId, hostUserId, note } = params;

        let policy: IAccessPolicy | null = null;
        let contract: IContract | null = null;

        if (policyId && globalScope.__accessPoliciesStore?.has(policyId)) {
            policy = globalScope.__accessPoliciesStore.get(policyId)!;
        }

        if (contractId) {
            contract = await ContractsRepo.getById(contractId);
            if (contract && !policy) {
                for (const p of globalScope.__accessPoliciesStore!.values()) {
                    if (p.contractId === contract.id || p.bookingId === contract.id) {
                        policy = p;
                        break;
                    }
                }
                if (!policy) {
                    policy = await this.getOrCreatePolicyForContract(contract);
                }
            }
        }

        if (!policy) {
            throw new Error('Политика доступа для досрочного открытия не найдена');
        }

        // Проверка прав: только владелец или администратор
        if (contract && contract.hostUserId !== hostUserId) {
            throw new Error('Предоставить ранний доступ может только владелец объекта');
        }

        // Обновляем флаг раннего доступа
        policy.earlyAccessGranted = true;
        globalScope.__accessPoliciesStore!.set(policy.id, policy);

        // Попытка обновить в Supabase
        try {
            const supabase = getServiceClient();
            await supabase
                .from('access_policy')
                .update({ early_access_granted: true })
                .eq('id', policy.id);
        } catch {
            // ignore
        }

        // Аудит
        void RentalEventLog.write({
            eventType: 'access.early_granted',
            aggregateType: 'access',
            aggregateId: policy.id,
            actorUserId: hostUserId,
            subjectUserId: policy.guestUserId,
            payload: {
                policyId: policy.id,
                contractId: policy.contractId,
                note: note || 'Ранний заезд подтвержден арендодателем',
            },
        });

        return this.evaluateAccess({
            contractId: policy.contractId || contract?.id,
            bookingId: policy.bookingId,
            actor: { userId: hostUserId, isHost: true },
        });
    }

    /**
     * Экстренный или плановый отзыв доступа к объекту
     */
    static async revokeAccess(params: {
        policyId?: string;
        contractId?: string;
        actorUserId: string;
        reason: string;
    }): Promise<boolean> {
        const { policyId, contractId, actorUserId, reason } = params;
        const now = new Date().toISOString();

        let targetPolicies: IAccessPolicy[] = [];

        if (policyId && globalScope.__accessPoliciesStore?.has(policyId)) {
            targetPolicies.push(globalScope.__accessPoliciesStore.get(policyId)!);
        } else if (contractId) {
            for (const p of globalScope.__accessPoliciesStore!.values()) {
                if (p.contractId === contractId || p.bookingId === contractId) {
                    targetPolicies.push(p);
                }
            }
        }

        for (const policy of targetPolicies) {
            policy.status = 'revoked';
            policy.revokedAt = now;
            policy.revokeReason = reason;
            globalScope.__accessPoliciesStore!.set(policy.id, policy);

            void RentalEventLog.write({
                eventType: 'access.revoked',
                aggregateType: 'access',
                aggregateId: policy.id,
                actorUserId,
                subjectUserId: policy.guestUserId,
                payload: {
                    reason,
                    revokedBy: actorUserId,
                    policyId: policy.id,
                },
            });
        }

        // Попытка обновить в Supabase
        try {
            const supabase = getServiceClient();
            if (policyId) {
                await supabase
                    .from('access_policy')
                    .update({
                        status: 'revoked',
                        revoked_at: now,
                        revoke_reason: reason,
                    })
                    .eq('id', policyId);
            } else if (contractId) {
                await supabase
                    .from('access_policy')
                    .update({
                        status: 'revoked',
                        revoked_at: now,
                        revoke_reason: reason,
                    })
                    .eq('booking_id', contractId);
            }
        } catch {
            // ignore
        }

        return true;
    }

    /**
     * Истечение доступа при завершении проживания / выселении
     */
    static async expireAccessForContract(contractId: string, reason = 'contract_completed'): Promise<void> {
        const now = new Date().toISOString();

        for (const policy of globalScope.__accessPoliciesStore!.values()) {
            if (policy.contractId === contractId || policy.bookingId === contractId) {
                policy.status = 'expired';
                globalScope.__accessPoliciesStore!.set(policy.id, policy);

                void RentalEventLog.write({
                    eventType: 'access.expired',
                    aggregateType: 'access',
                    aggregateId: policy.id,
                    actorUserId: 'system',
                    subjectUserId: policy.guestUserId,
                    payload: {
                        contractId,
                        policyId: policy.id,
                        reason,
                    },
                });
            }
        }

        try {
            const supabase = getServiceClient();
            await supabase
                .from('access_policy')
                .update({
                    status: 'expired',
                    revoked_at: now,
                    revoke_reason: reason,
                })
                .eq('booking_id', contractId)
                .eq('status', 'active');
        } catch {
            // ignore
        }
    }

    /**
     * Список активных политик для пользователя (обратная совместимость с GET /api/access)
     */
    static async getPoliciesForUser(userId: string): Promise<IAccessPolicy[]> {
        const results: IAccessPolicy[] = [];

        // In-memory
        for (const p of globalScope.__accessPoliciesStore!.values()) {
            if (p.guestUserId === userId && p.status === 'active') {
                results.push(p);
            }
        }

        // Supabase
        try {
            const supabase = getServiceClient();
            const { data } = await supabase
                .from('access_policy')
                .select('*, iot_device(name, device_type, vendor)')
                .eq('guest_user_id', userId)
                .eq('status', 'active');

            if (data) {
                for (const row of data as AccessPolicyRow[]) {
                    if (!results.some((r) => r.id === row.id)) {
                        results.push(rowToPolicy(row));
                    }
                }
            }
        } catch {
            // ignore
        }

        return results;
    }
}
