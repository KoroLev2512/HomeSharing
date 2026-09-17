export type ContractStatus =
    | 'draft'
    | 'generated'
    | 'pending_signatures'
    | 'signed_by_host'
    | 'signed_by_tenant'
    | 'fully_signed'
    | 'active'
    | 'completed'
    | 'declined'
    | 'cancelled'
    | 'terminated';

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
    draft: 'Черновик параметров',
    generated: 'Договор сформирован',
    pending_signatures: 'Ожидает подписания',
    signed_by_host: 'Подписан владельцем',
    signed_by_tenant: 'Подписан арендатором',
    fully_signed: 'Подписан обеими сторонами',
    active: 'Действует',
    completed: 'Завершён',
    declined: 'Отказ от подписания',
    cancelled: 'Заселение отменено',
    terminated: 'Расторгнут',
};

export const CONTRACT_STATUS_TONE: Record<ContractStatus, 'info' | 'success' | 'danger' | 'muted'> = {
    draft: 'info',
    generated: 'info',
    pending_signatures: 'info',
    signed_by_host: 'info',
    signed_by_tenant: 'info',
    fully_signed: 'success',
    active: 'success',
    completed: 'muted',
    declined: 'danger',
    cancelled: 'danger',
    terminated: 'danger',
};

export type LegalMode = 'individual' | 'self_employed' | 'ip' | 'ooo';

export interface IContractPartyData {
    fullName: string;
    phone: string;
    email: string;
    legalMode?: LegalMode;
    birthDate?: string;
    passportSeries?: string;
    passportNumber?: string;
    passportIssuedBy?: string;
    passportIssuedDate?: string;
    passportDepartmentCode?: string;
    registrationAddress?: string;
    inn?: string;
    ogrnip?: string;
    kpp?: string;
    bankDetails?: string;
}

export interface IContractPropertyData {
    title: string;
    city: string;
    address: string;
    cadastralNumber?: string;
    propertyType?: string;
    area?: number | string;
    rooms?: number | string;
    images?: string[];
}

export interface IContractSignature {
    signedAt: string;
    signerName: string;
    signerEmail?: string;
    signerPhone?: string;
    signerRole: 'host' | 'tenant';
    signerUserId?: string | null;
    signatureType: 'pep';
    verificationCode?: string;
    ipAddress?: string;
    userAgent?: string;
    certificateInfo?: string;
}

export interface IContractCancellation {
    cancelledAt: string;
    cancelledByRole: 'host' | 'tenant';
    cancelledByUserId?: string | null;
    reason: string;
    comment?: string | null;
    stage: 'pre_signing' | 'post_signing';
}

export interface IContractCompletion {
    completedAt: string;
    completedByUserId?: string | null;
    returnDepositConfirmed: boolean;
    depositReturned?: boolean;
    depositReturnAmount?: number;
    note?: string | null;
}

export interface IContractTermination {
    terminatedAt: string;
    terminatedByRole: 'host' | 'tenant';
    terminatedByUserId?: string | null;
    reason: string;
    comment?: string | null;
}

export interface ICheckinArrival {
    arrivedAt: string;
    arrivedByUserId?: string | null;
    arrivedByName?: string | null;
    coordinates?: {
        latitude: number;
        longitude: number;
        accuracy?: number;
    } | null;
    note?: string | null;
}

export interface IInspectionRoom {
    room: string;
    photoUrls: string[];
    note?: string;
}

export interface IInspectionDefect {
    title: string;
    description?: string;
    severity: 'minor' | 'moderate' | 'critical';
    photoUrls: string[];
}

export interface IInspectionMeters {
    electricity?: string;
    waterCold?: string;
    waterHot?: string;
    photoUrls?: string[];
}

export interface ICheckinInspection {
    inspectedAt: string;
    inspectedByUserId?: string | null;
    inspectedByName: string;
    roomsPhotos: IInspectionRoom[];
    metersData?: IInspectionMeters | null;
    defects?: IInspectionDefect[];
    generalComment?: string | null;
    status: 'completed';
}

export type KeysReturnMethod = 'keybox' | 'left_inside' | 'concierge' | 'in_person';

export type DepositAction = 'full_refund' | 'partial_refund' | 'withheld';

export interface IDepositDeduction {
    reason: string;
    amount: number;
}

export interface ICheckoutReport {
    submittedAt: string;
    submittedByUserId?: string | null;
    submittedByName: string;
    roomsPhotos: IInspectionRoom[];
    metersData?: IInspectionMeters | null;
    keysReturnMethod: KeysReturnMethod;
    keysReturnNote?: string | null;
    guestComment?: string | null;
    status: 'submitted' | 'confirmed';
    confirmedAt?: string | null;
    confirmedByUserId?: string | null;
    confirmedByName?: string | null;
    depositAction?: DepositAction;
    depositRefundAmount?: number;
    depositDeductions?: IDepositDeduction[];
    hostComment?: string | null;
}

export interface IContract {
    id: string;
    contractNumber: string;
    invitationId?: string | null;
    listingId: string;
    hostUserId: string;
    tenantUserId?: string | null;
    tenantEmail: string;
    status: ContractStatus;
    hostData: IContractPartyData;
    tenantData: IContractPartyData;
    propertyData: IContractPropertyData;
    startDate: string;
    endDate: string;
    checkInTime: string;
    checkOutTime: string;
    price: number;
    deposit: number;
    prepayment: number;
    paymentDay: number;
    depositReturnDays: number;
    utilitiesPolicy: 'included' | 'meters' | 'fixed';
    utilitiesFixedAmount?: number;
    maxGuests: number;
    petsPolicy: 'allowed' | 'not_allowed' | 'by_agreement';
    smokingPolicy: 'strictly_forbidden' | 'allowed_balcony';
    specialConditions?: string | null;
    inventoryItems?: string | null;
    hostSignature?: IContractSignature | null;
    tenantSignature?: IContractSignature | null;
    cancellationData?: IContractCancellation | null;
    completionData?: IContractCompletion | null;
    terminationData?: IContractTermination | null;
    arrivalData?: ICheckinArrival | null;
    inspectionData?: ICheckinInspection | null;
    checkoutData?: ICheckoutReport | null;
    createdAt: string;
    updatedAt: string;
    listing?: {
        id: string;
        title: string;
        address: string;
        city: string;
        images?: string[];
    };
}

export interface IContractDraftInput {
    hostData?: Partial<IContractPartyData>;
    tenantData?: Partial<IContractPartyData>;
    propertyData?: Partial<IContractPropertyData>;
    startDate?: string;
    endDate?: string;
    checkInTime?: string;
    checkOutTime?: string;
    price?: number;
    deposit?: number;
    prepayment?: number;
    paymentDay?: number;
    depositReturnDays?: number;
    utilitiesPolicy?: 'included' | 'meters' | 'fixed';
    utilitiesFixedAmount?: number;
    maxGuests?: number;
    petsPolicy?: 'allowed' | 'not_allowed' | 'by_agreement';
    smokingPolicy?: 'strictly_forbidden' | 'allowed_balcony';
    specialConditions?: string | null;
    inventoryItems?: string | null;
}
