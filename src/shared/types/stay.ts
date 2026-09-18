/**
 * Типы данных управления проживанием (Epic 9, §4.3 диплома)
 */

import type { ContractStatus } from './contract';
import type { IEmergencyContact } from './checkin';

export type StayStage =
    | 'upcoming'           // До даты заезда
    | 'checkin_ready'       // Расчетный час заезда наступил, готов к заселению
    | 'arrived'             // Гость зафиксировал прибытие, но инспекция не завершена
    | 'living'              // Проживает (прибытие и инспекция завершены)
    | 'checkout_due'        // День выезда
    | 'checkout_submitted'  // Гость подал отчет о выселении
    | 'completed'           // Выселение подтверждено наймодателем
    | 'cancelled';          // Отменено или расторгнуто

export const STAY_STAGE_LABELS: Record<StayStage, string> = {
    upcoming: 'Ожидает заезда',
    checkin_ready: 'Заезд открыт',
    arrived: 'Прибыл на объект',
    living: 'Проживает',
    checkout_due: 'Выезд сегодня',
    checkout_submitted: 'Отчет о выезде подан',
    completed: 'Проживание завершено',
    cancelled: 'Отменено / Расторгнуто',
};

export const STAY_STAGE_TONES: Record<StayStage, 'info' | 'success' | 'warning' | 'danger' | 'muted'> = {
    upcoming: 'info',
    checkin_ready: 'warning',
    arrived: 'info',
    living: 'success',
    checkout_due: 'warning',
    checkout_submitted: 'info',
    completed: 'muted',
    cancelled: 'danger',
};

export interface IStayProgress {
    totalDays: number;
    daysElapsed: number;
    daysRemaining: number;
    percentComplete: number;
    currentStage: StayStage;
    stageLabel: string;
    isCheckinDay: boolean;
    isCheckoutDay: boolean;
}

export interface IStayGuideInfo {
    wifiSsid?: string | null;
    wifiPassword?: string | null;
    houseRules?: string | null;
    appliancesGuide?: string | null;
    wasteDisposal?: string | null;
    parkingInfo?: string | null;
    addressDetails?: string | null;
    routeDescription?: string | null;
    emergencyContacts: IEmergencyContact[];
}

export interface IStayAccessSummary {
    isAccessGranted: boolean;
    status: string;
    pinCode?: string | null;
    intercomCode?: string | null;
    keyboxCode?: string | null;
    keyboxLocation?: string | null;
    smartLockInstructions?: string | null;
    validFrom: string;
    validUntil: string;
}

export interface IStayCheckinStatus {
    arrived: boolean;
    arrivedAt?: string | null;
    inspected: boolean;
    inspectedAt?: string | null;
    defectsCount: number;
}

export interface IStayCheckoutStatus {
    submitted: boolean;
    submittedAt?: string | null;
    confirmed: boolean;
    confirmedAt?: string | null;
    keysReturnMethod?: string | null;
    depositRefundAmount?: number | null;
}

export interface IStayParty {
    name: string;
    phone: string;
    email: string;
    userId?: string | null;
}

export interface IStayProperty {
    id: string;
    title: string;
    address: string;
    city: string;
    rooms?: number | string;
    area?: number | string;
    images?: string[];
}

export interface IStayDetails {
    contractId: string;
    contractNumber: string;
    status: ContractStatus;
    startDate: string;
    endDate: string;
    checkInTime: string;
    checkOutTime: string;
    price: number;
    deposit: number;
    property: IStayProperty;
    host: IStayParty;
    tenant: IStayParty;
    guide: IStayGuideInfo | null;
    progress: IStayProgress;
    access: IStayAccessSummary;
    checkinStatus: IStayCheckinStatus;
    checkoutStatus: IStayCheckoutStatus;
}

export interface IHostStayIndicators {
    contractSigned: boolean;
    arrivalConfirmed: boolean;
    arrivedAt?: string | null;
    inspectionCompleted: boolean;
    inspectedAt?: string | null;
    accessGranted: boolean;
    checkoutReportSubmitted: boolean;
    submittedAt?: string | null;
    checkoutConfirmed: boolean;
    confirmedAt?: string | null;
}

export interface IHostStayMonitoringItem {
    contractId: string;
    contractNumber: string;
    listing: IStayProperty;
    tenant: IStayParty;
    dates: {
        startDate: string;
        endDate: string;
        checkInTime: string;
        checkOutTime: string;
    };
    progress: IStayProgress;
    indicators: IHostStayIndicators;
    price: number;
    deposit: number;
    status: ContractStatus;
    updatedAt: string;
}

export type IHostStayFilter = 'all' | 'living' | 'upcoming' | 'checkout_pending' | 'completed';
