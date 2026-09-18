/**
 * Типы данных управления доступом к объекту (Epic 8, §4.3 диплома)
 */

export type AccessBlocker =
    | 'contract_not_signed'
    | 'payment_required'
    | 'checkin_time_not_reached'
    | 'access_expired'
    | 'access_revoked'
    | 'unauthorized'
    | 'device_offline';

export const ACCESS_BLOCKER_MESSAGES: Record<AccessBlocker, string> = {
    contract_not_signed: 'Договор найма ещё не подписан обеими сторонами',
    payment_required: 'Требуется подтверждение оплаты проживания или залога',
    checkin_time_not_reached: 'Время заселения ещё не наступило (коды скрыты до расчетного часа)',
    access_expired: 'Срок действия цифрового доступа истёк',
    access_revoked: 'Доступ был отозван арендодателем',
    unauthorized: 'У вас нет прав доступа к данному объекту',
    device_offline: 'Устройство умного замка временно недоступно',
};

export interface IAccessRequirements {
    contractSigned: boolean;
    paymentCleared: boolean;
    checkinTimeReached: boolean;
    notExpired: boolean;
    notRevoked: boolean;
    earlyAccessAllowed: boolean;
}

export interface IAccessCodes {
    pinCode?: string | null;
    qrPayload?: string | null;
    keyboxCode?: string | null;
    keyboxLocation?: string | null;
    intercomCode?: string | null;
    smartLockInstructions?: string | null;
    customAccessInstructions?: string | null;
}

export interface IMaskedAccessCodes {
    pinCodeMasked?: string | null;
    keyboxCodeMasked?: string | null;
    intercomCodeMasked?: string | null;
}

export interface IAccessTimeWindow {
    validFrom: string;
    validUntil: string;
    checkInTime: string;
    checkOutTime: string;
    timeUntilUnlockMs: number;
    timeUntilExpireMs: number;
    isEarlyAccessGranted: boolean;
}

export interface IAccessPolicy {
    id: string;
    bookingId: string;
    contractId?: string | null;
    listingId: string;
    deviceId?: string | null;
    guestUserId: string;
    accessCode: string;
    pinCode?: string | null;
    validFrom: string;
    validUntil: string;
    scope: 'guest' | 'host' | 'service';
    status: 'active' | 'revoked' | 'expired';
    grantedBy: string;
    earlyAccessGranted?: boolean;
    revokedAt?: string | null;
    revokeReason?: string | null;
    createdAt: string;
    device?: {
        name: string;
        deviceType: string;
        vendor?: string;
    } | null;
}

export interface IAccessEvaluationResult {
    isAccessGranted: boolean;
    status: 'granted' | 'blocked' | 'expired' | 'revoked';
    blockers: AccessBlocker[];
    requirements: IAccessRequirements;
    timeWindow: IAccessTimeWindow;
    accessCodes: IAccessCodes | null;
    maskedCodes?: IMaskedAccessCodes;
    policy?: IAccessPolicy | null;
    contractId?: string;
    bookingId?: string;
    listingId?: string;
    listingTitle?: string;
    address?: string;
    message?: string;
}
