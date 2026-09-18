/**
 * Stay Management Service — сервис управления проживанием и мониторинга жильцов (Epic 9, §4.3 диплома).
 *
 * Предоставляет:
 * 1. Полную информацию о проживании для гостя (Wi-Fi, бытовая техника, правила дома, контакты, прогресс).
 * 2. Мониторинг всех проживаний для владельца (статусы договора, прибытия, инспекции, ключей, выселения).
 * 3. Расчет этапов проживания и прогресс-бара по расчетным часам.
 * 4. Фиксацию просмотров памятки и взаимодействия в RentalEventLog.
 */

import { ContractsRepo } from '@/shared/lib/contractsRepo';
import { CheckinGuidesRepo } from '@/shared/lib/checkinGuidesRepo';
import { AccessControlService } from '@/shared/lib/accessControlService';
import { RentalEventLog } from '@/shared/lib/rentalEventLog';
import type { IContract } from '@/shared/types/contract';
import type {
    IHostStayFilter,
    IHostStayMonitoringItem,
    IStayDetails,
    IStayProgress,
    StayStage,
} from '@/shared/types/stay';
import { STAY_STAGE_LABELS } from '@/shared/types/stay';

export function calculateStayProgress(contract: IContract, nowMs: number): IStayProgress {
    const checkInTime = contract.checkInTime || '14:00';
    const checkOutTime = contract.checkOutTime || '12:00';

    const startMs = new Date(`${contract.startDate}T${checkInTime}:00`).getTime();
    const endMs = new Date(`${contract.endDate}T${checkOutTime}:00`).getTime();

    const totalMs = Math.max(1000, endMs - startMs);
    const totalDays = Math.max(1, Math.round(totalMs / (1000 * 3600 * 24)));

    const todayStr = new Date(nowMs).toISOString().split('T')[0];
    const isCheckinDay = contract.startDate === todayStr;
    const isCheckoutDay = contract.endDate === todayStr;

    let daysElapsed = 0;
    let daysRemaining = totalDays;
    let percentComplete = 0;

    if (nowMs < startMs) {
        daysElapsed = 0;
        daysRemaining = totalDays;
        percentComplete = 0;
    } else if (nowMs >= endMs) {
        daysElapsed = totalDays;
        daysRemaining = 0;
        percentComplete = 100;
    } else {
        const elapsedMs = nowMs - startMs;
        daysElapsed = Math.min(totalDays, Math.max(1, Math.floor(elapsedMs / (1000 * 3600 * 24)) + 1));
        daysRemaining = Math.max(0, totalDays - daysElapsed);
        percentComplete = Math.min(100, Math.round((elapsedMs / totalMs) * 100));
    }

    // Определение текущей стадии
    let currentStage: StayStage = 'upcoming';
    if (contract.status === 'terminated' || contract.status === 'declined' || contract.status === 'cancelled') {
        currentStage = 'cancelled';
    } else if (contract.status === 'completed' || contract.checkoutData?.status === 'confirmed') {
        currentStage = 'completed';
    } else if (contract.checkoutData?.status === 'submitted') {
        currentStage = 'checkout_submitted';
    } else if (isCheckoutDay || nowMs >= endMs) {
        currentStage = 'checkout_due';
    } else if (contract.arrivalData?.arrivedAt && contract.inspectionData?.status === 'completed') {
        currentStage = 'living';
    } else if (contract.arrivalData?.arrivedAt) {
        currentStage = 'arrived';
    } else if (nowMs >= startMs || isCheckinDay) {
        currentStage = 'checkin_ready';
    } else {
        currentStage = 'upcoming';
    }

    return {
        totalDays,
        daysElapsed,
        daysRemaining,
        percentComplete,
        currentStage,
        stageLabel: STAY_STAGE_LABELS[currentStage],
        isCheckinDay,
        isCheckoutDay,
    };
}

export class StayManagementService {
    /**
     * Получить подробную информацию о проживании для гостя
     */
    static async getStayDetails(
        contractId: string,
        actor: {
            userId?: string | null;
            email?: string | null;
            token?: string | null;
            isHost?: boolean;
            isAdmin?: boolean;
        } = {},
        nowOverride?: number,
        skipAudit?: boolean
    ): Promise<IStayDetails> {
        let contract = await ContractsRepo.getById(contractId).catch(() => null);
        if (!contract && actor.token) {
            contract = await ContractsRepo.getByInvitationToken(actor.token).catch(() => null);
        }
        if (!contract && actor.userId) {
            const tenantContracts = await ContractsRepo.listByTenant(actor.userId, actor.email || undefined).catch(() => []);
            contract = tenantContracts.find((c) => c.id === contractId || c.invitationId === contractId || c.listingId === contractId) || null;
            if (!contract) {
                const hostContracts = await ContractsRepo.listByHost(actor.userId).catch(() => []);
                contract = hostContracts.find((c) => c.id === contractId || c.invitationId === contractId || c.listingId === contractId) || null;
            }
        }

        if (!contract) {
            throw new Error('Проживание или договор найма не найден');
        }

        // Авторизация субъекта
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

        if (actor.userId || actor.email || actor.token) {
            if (!isHost && !isTenant) {
                throw new Error('У вас нет прав доступа к данному проживанию');
            }
        }

        const nowMs = nowOverride ?? Date.now();
        const progress = calculateStayProgress(contract, nowMs);

        // Памятка объекта
        const guide = await CheckinGuidesRepo.getByListingId(contract.listingId).catch(() => null);

        // Оценка готовности цифрового доступа (IoT)
        const accessEval = await AccessControlService.evaluateAccess({
            contractId: contract.id,
            actor: {
                userId: actor.userId || undefined,
                email: actor.email || undefined,
                token: actor.token || undefined,
                isHost,
                isAdmin: actor.isAdmin,
            },
            nowOverride: nowMs,
            skipAudit: true,
        });

        // Аудит в RentalEventLog
        if (!skipAudit) {
            void RentalEventLog.write({
                eventType: 'stay.viewed',
                aggregateType: 'contract',
                aggregateId: contract.id,
                actorUserId: actor.userId || contract.tenantUserId || 'guest',
                subjectUserId: contract.tenantUserId || undefined,
                payload: {
                    contractId: contract.id,
                    currentStage: progress.currentStage,
                    daysRemaining: progress.daysRemaining,
                },
            });
        }

        return {
            contractId: contract.id,
            contractNumber: contract.contractNumber,
            status: contract.status,
            startDate: contract.startDate,
            endDate: contract.endDate,
            checkInTime: contract.checkInTime || '14:00',
            checkOutTime: contract.checkOutTime || '12:00',
            price: contract.price,
            deposit: contract.deposit,
            property: {
                id: contract.listingId,
                title: contract.propertyData?.title || contract.listing?.title || 'Помещение',
                address: contract.propertyData?.address || contract.listing?.address || 'Адрес не указан',
                city: contract.propertyData?.city || contract.listing?.city || 'Город',
                rooms: contract.propertyData?.rooms,
                area: contract.propertyData?.area,
                images: contract.propertyData?.images || contract.listing?.images || ['/rooms/room.png'],
            },
            host: {
                name: contract.hostData?.fullName || 'Арендодатель',
                phone: contract.hostData?.phone || '',
                email: contract.hostData?.email || '',
                userId: contract.hostUserId,
            },
            tenant: {
                name: contract.tenantData?.fullName || 'Наниматель',
                phone: contract.tenantData?.phone || '',
                email: contract.tenantEmail || contract.tenantData?.email || '',
                userId: contract.tenantUserId,
            },
            guide: guide
                ? {
                      wifiSsid: guide.wifiSsid,
                      wifiPassword: guide.wifiPassword,
                      houseRules: guide.houseRules,
                      appliancesGuide: guide.appliancesGuide,
                      wasteDisposal: guide.wasteDisposal,
                      parkingInfo: guide.parkingInfo,
                      addressDetails: guide.addressDetails,
                      routeDescription: guide.routeDescription,
                      emergencyContacts: guide.emergencyContacts || [],
                  }
                : null,
            progress,
            access: {
                isAccessGranted: accessEval.isAccessGranted,
                status: accessEval.status,
                pinCode: accessEval.accessCodes?.pinCode || null,
                intercomCode: accessEval.accessCodes?.intercomCode || null,
                keyboxCode: accessEval.accessCodes?.keyboxCode || null,
                keyboxLocation: accessEval.accessCodes?.keyboxLocation || null,
                smartLockInstructions: accessEval.accessCodes?.smartLockInstructions || null,
                validFrom: accessEval.timeWindow.validFrom,
                validUntil: accessEval.timeWindow.validUntil,
            },
            checkinStatus: {
                arrived: Boolean(contract.arrivalData?.arrivedAt),
                arrivedAt: contract.arrivalData?.arrivedAt || null,
                inspected: contract.inspectionData?.status === 'completed',
                inspectedAt: contract.inspectionData?.inspectedAt || null,
                defectsCount: contract.inspectionData?.defects?.length || 0,
            },
            checkoutStatus: {
                submitted: Boolean(contract.checkoutData?.submittedAt),
                submittedAt: contract.checkoutData?.submittedAt || null,
                confirmed: contract.checkoutData?.status === 'confirmed',
                confirmedAt: contract.checkoutData?.confirmedAt || null,
                keysReturnMethod: contract.checkoutData?.keysReturnMethod || null,
                depositRefundAmount: contract.checkoutData?.depositRefundAmount ?? null,
            },
        };
    }

    /**
     * Мониторинг всех активных и завершенных проживаний владельца
     */
    static async listHostStays(
        hostUserId: string,
        filter: IHostStayFilter = 'all',
        nowOverride?: number
    ): Promise<IHostStayMonitoringItem[]> {
        const contracts = await ContractsRepo.listByHost(hostUserId).catch(() => []);
        const nowMs = nowOverride ?? Date.now();

        const items: IHostStayMonitoringItem[] = [];

        for (const c of contracts) {
            // Исключаем черновики
            if (c.status === 'draft' || c.status === 'generated') continue;

            const progress = calculateStayProgress(c, nowMs);

            // Фильтрация
            if (filter === 'living') {
                if (progress.currentStage !== 'living' && progress.currentStage !== 'arrived' && progress.currentStage !== 'checkin_ready') {
                    continue;
                }
            } else if (filter === 'upcoming') {
                if (progress.currentStage !== 'upcoming') {
                    continue;
                }
            } else if (filter === 'checkout_pending') {
                if (progress.currentStage !== 'checkout_due' && progress.currentStage !== 'checkout_submitted') {
                    continue;
                }
            } else if (filter === 'completed') {
                if (progress.currentStage !== 'completed') {
                    continue;
                }
            }

            const item: IHostStayMonitoringItem = {
                contractId: c.id,
                contractNumber: c.contractNumber,
                listing: {
                    id: c.listingId,
                    title: c.propertyData?.title || c.listing?.title || 'Помещение',
                    address: c.propertyData?.address || c.listing?.address || 'Адрес не указан',
                    city: c.propertyData?.city || c.listing?.city || 'Город',
                    rooms: c.propertyData?.rooms,
                    area: c.propertyData?.area,
                    images: c.propertyData?.images || c.listing?.images || ['/rooms/room.png'],
                },
                tenant: {
                    name: c.tenantData?.fullName || 'Наниматель',
                    phone: c.tenantData?.phone || '',
                    email: c.tenantEmail || c.tenantData?.email || '',
                    userId: c.tenantUserId,
                },
                dates: {
                    startDate: c.startDate,
                    endDate: c.endDate,
                    checkInTime: c.checkInTime || '14:00',
                    checkOutTime: c.checkOutTime || '12:00',
                },
                progress,
                indicators: {
                    contractSigned: c.status === 'fully_signed' || c.status === 'active' || c.status === 'completed',
                    arrivalConfirmed: Boolean(c.arrivalData?.arrivedAt),
                    arrivedAt: c.arrivalData?.arrivedAt || null,
                    inspectionCompleted: c.inspectionData?.status === 'completed',
                    inspectedAt: c.inspectionData?.inspectedAt || null,
                    accessGranted: c.status === 'active' || c.status === 'fully_signed',
                    checkoutReportSubmitted: c.checkoutData?.status === 'submitted',
                    submittedAt: c.checkoutData?.submittedAt || null,
                    checkoutConfirmed: c.checkoutData?.status === 'confirmed',
                    confirmedAt: c.checkoutData?.confirmedAt || null,
                },
                price: c.price,
                deposit: c.deposit,
                status: c.status,
                updatedAt: c.updatedAt,
            };

            items.push(item);
        }

        // Сортировка по приоритету действия для хоста
        // 1. Подан отчет о выезде (требует подтверждения хостом)
        // 2. Выезд сегодня
        // 3. Заезд сегодня / готов к заезду
        // 4. Проживает
        // 5. Предстоящий
        // 6. Завершенный
        const priorityOrder: Record<StayStage, number> = {
            checkout_submitted: 1,
            checkout_due: 2,
            checkin_ready: 3,
            arrived: 4,
            living: 5,
            upcoming: 6,
            completed: 7,
            cancelled: 8,
        };

        return items.sort((a, b) => {
            const pa = priorityOrder[a.progress.currentStage] || 99;
            const pb = priorityOrder[b.progress.currentStage] || 99;
            if (pa !== pb) return pa - pb;
            return b.updatedAt.localeCompare(a.updatedAt);
        });
    }
}
