import type { IListing } from '@/shared/types/listing';
import type { IListingDraft } from '@/shared/lib/hostListingsRepo';
import { handle } from '@/shared/lib/bookingsService';

export class HostListingsService {
    static async list(status?: string): Promise<IListing[]> {
        const url = status && status !== 'all' ? `/api/host/listings?status=${encodeURIComponent(status)}` : '/api/host/listings';
        const data = (await handle(await fetch(url))) as { listings: IListing[] };
        return data.listings;
    }

    static async getById(id: string): Promise<IListing> {
        const data = (await handle(await fetch(`/api/host/listings/${encodeURIComponent(id)}`))) as {
            listing: IListing;
        };
        return data.listing;
    }

    static async setStatus(id: string, status: string): Promise<IListing> {
        const res = await fetch(`/api/host/listings/${encodeURIComponent(id)}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status }),
        });
        const data = (await handle(res)) as { listing: IListing };
        return data.listing;
    }

    static async archive(id: string): Promise<IListing> {
        return this.setStatus(id, 'archived');
    }

    static async unarchive(id: string): Promise<IListing> {
        return this.setStatus(id, 'active');
    }

    static async create(draft: IListingDraft): Promise<IListing> {
        const res = await fetch('/api/host/listings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(draft),
        });
        const data = (await handle(res)) as { listing: IListing };
        return data.listing;
    }

    static async update(id: string, draft: IListingDraft): Promise<IListing> {
        const res = await fetch(`/api/host/listings/${encodeURIComponent(id)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(draft),
        });
        const data = (await handle(res)) as { listing: IListing };
        return data.listing;
    }

    static async remove(id: string): Promise<void> {
        await handle(
            await fetch(`/api/host/listings/${encodeURIComponent(id)}`, {
                method: 'DELETE',
            }),
        );
    }

    /** Загрузка одного фото объявления в Supabase Storage (хост). */
    static async uploadListingImage(file: File): Promise<string> {
        const body = new FormData();
        body.set('file', file);
        const res = await fetch('/api/host/listing-images', {
            method: 'POST',
            body,
        });
        const data = (await handle(res)) as { url: string };
        return data.url;
    }
}
