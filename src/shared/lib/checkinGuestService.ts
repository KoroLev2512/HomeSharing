import type { ICheckinHubData } from '@/shared/lib/checkinGuidesRepo';

export class CheckinGuestService {
    /**
     * Получить данные центра заселения гостя
     */
    static async getCheckinHub(id: string, token?: string): Promise<ICheckinHubData> {
        const query = token ? `?token=${encodeURIComponent(token)}` : '';
        const res = await fetch(`/api/checkin/${encodeURIComponent(id)}${query}`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Не удалось загрузить данные онлайн-заселения');
        }

        return res.json();
    }

    /**
     * Подтвердить прибытие гостя на объект (Stage 3)
     */
    static async confirmArrival(
        id: string,
        input?: {
            coordinates?: { latitude: number; longitude: number; accuracy?: number } | null;
            note?: string | null;
        },
        token?: string,
    ): Promise<{ success: boolean; arrivalData: import('@/shared/types/contract').ICheckinArrival }> {
        const query = token ? `?token=${encodeURIComponent(token)}` : '';
        const res = await fetch(`/api/checkin/${encodeURIComponent(id)}/arrival${query}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input || {}),
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Не удалось зафиксировать прибытие');
        }

        return res.json();
    }

    /**
     * Получить акт фотофиксации объекта (Stage 4)
     */
    static async getInspection(
        id: string,
        token?: string,
    ): Promise<{
        contractId: string;
        contractNumber: string;
        propertyTitle?: string;
        arrivalData: import('@/shared/types/contract').ICheckinArrival | null;
        inspectionData: import('@/shared/types/contract').ICheckinInspection | null;
    }> {
        const query = token ? `?token=${encodeURIComponent(token)}` : '';
        const res = await fetch(`/api/checkin/${encodeURIComponent(id)}/inspection${query}`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Не удалось загрузить акт осмотра');
        }

        return res.json();
    }

    /**
     * Сохранить акт фотофиксации объекта при заезде (Stage 4)
     */
    static async saveInspection(
        id: string,
        input: {
            roomsPhotos: import('@/shared/types/contract').IInspectionRoom[];
            metersData?: import('@/shared/types/contract').IInspectionMeters | null;
            defects?: import('@/shared/types/contract').IInspectionDefect[];
            generalComment?: string | null;
        },
        token?: string,
    ): Promise<{ success: boolean; inspectionData: import('@/shared/types/contract').ICheckinInspection }> {
        const query = token ? `?token=${encodeURIComponent(token)}` : '';
        const res = await fetch(`/api/checkin/${encodeURIComponent(id)}/inspection${query}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Не удалось сохранить акт фотофиксации');
        }

        return res.json();
    }
}

