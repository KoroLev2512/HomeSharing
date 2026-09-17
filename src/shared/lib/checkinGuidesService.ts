import type { ICheckinGuide, ICheckinGuideInput, IGuestCheckinGuideView } from '@/shared/types/checkin';

export class CheckinGuidesService {
    /**
     * Загрузить инструкции владельцем
     */
    static async getGuide(listingId: string): Promise<ICheckinGuide | null> {
        const res = await fetch(`/api/host/listings/${listingId}/instructions`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
        });

        if (res.status === 404) return null;
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Не удалось загрузить инструкции по заселению');
        }

        const data = await res.json();
        return data.guide || null;
    }

    /**
     * Сохранить инструкции владельцем
     */
    static async saveGuide(listingId: string, input: ICheckinGuideInput): Promise<ICheckinGuide> {
        const res = await fetch(`/api/host/listings/${listingId}/instructions`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Не удалось сохранить инструкции по заселению');
        }

        const data = await res.json();
        return data.guide;
    }
}
