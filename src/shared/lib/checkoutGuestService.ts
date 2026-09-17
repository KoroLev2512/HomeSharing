import type {
    ICheckoutReport,
    IInspectionRoom,
    IInspectionMeters,
    KeysReturnMethod,
    IContractPropertyData,
    ICheckinInspection,
} from '@/shared/types/contract';

export interface ICheckoutPageData {
    contractId: string;
    contractNumber: string;
    status: string;
    startDate: string;
    endDate: string;
    checkInTime: string;
    checkOutTime: string;
    propertyData?: IContractPropertyData;
    arrivalData?: import('@/shared/types/contract').ICheckinArrival | null;
    inspectionData?: ICheckinInspection | null;
    checkoutData?: ICheckoutReport | null;
}

export class CheckoutGuestService {
    /**
     * Получить данные для страницы выселения гостя
     */
    static async getCheckoutData(id: string, token?: string): Promise<ICheckoutPageData> {
        const query = token ? `?token=${encodeURIComponent(token)}` : '';
        const res = await fetch(`/api/checkout/${encodeURIComponent(id)}${query}`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Не удалось загрузить данные выселения');
        }

        return res.json();
    }

    /**
     * Отправить отчет о выселении
     */
    static async submitCheckoutReport(
        id: string,
        input: {
            roomsPhotos: IInspectionRoom[];
            metersData?: IInspectionMeters | null;
            keysReturnMethod: KeysReturnMethod;
            keysReturnNote?: string | null;
            guestComment?: string | null;
        },
        token?: string,
    ): Promise<ICheckoutReport> {
        const query = token ? `?token=${encodeURIComponent(token)}` : '';
        const res = await fetch(`/api/checkout/${encodeURIComponent(id)}${query}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Не удалось отправить отчет о выселении');
        }

        return res.json();
    }

    /**
     * Подтвердить выселение наймодателем (Epic 10, Stage 2)
     */
    static async confirmCheckout(
        id: string,
        input: {
            depositAction?: import('@/shared/types/contract').DepositAction;
            depositRefundAmount?: number;
            depositDeductions?: import('@/shared/types/contract').IDepositDeduction[];
            hostComment?: string | null;
        } = {},
    ): Promise<{ contract: import('@/shared/types/contract').IContract; checkoutData: ICheckoutReport }> {
        const res = await fetch(`/api/checkout/${encodeURIComponent(id)}/confirm`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Не удалось подтвердить выселение');
        }

        return res.json();
    }
}

export const CheckoutService = CheckoutGuestService;
