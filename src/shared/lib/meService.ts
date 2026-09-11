import { handle } from '@/shared/lib/bookingsService';

export interface UserProfileData {
    id: string;
    email: string;
    name: string | null;
    image: string | null;
    isAdmin: boolean;
    isHost: boolean;
    isUser: boolean;
    activeRole: 'guest' | 'host';
    hasHostRole: boolean;
    hasGuestRole: boolean;
    firstName: string;
    lastName: string;
    middleName: string;
    phone: string;
    passport: string;
    birthDate?: string;
    passportSeries?: string;
    passportNumber?: string;
    passportIssuedBy?: string;
    passportDepartmentCode?: string;
    passportIssuedDate?: string;
    registrationAddress?: string;
    passportFileUrl?: string | null;
    passportFileName?: string | null;
    additionalDocumentUrl?: string | null;
    additionalDocumentName?: string | null;
    innIp: string;
    kppOoo: string;
    innOoo: string;
    legalMode: 'ip' | 'ooo';
    esiaSub?: string | null;
    esiaVerifiedAt?: string | null;
}

export interface UserProfileUpdateInput {
    firstName?: string;
    lastName?: string;
    middleName?: string;
    phone?: string;
    passport?: string;
    birthDate?: string;
    passportSeries?: string;
    passportNumber?: string;
    passportIssuedBy?: string;
    passportDepartmentCode?: string;
    passportIssuedDate?: string;
    registrationAddress?: string;
    additionalDocumentUrl?: string | null;
    additionalDocumentName?: string | null;
    innIp?: string;
    kppOoo?: string;
    innOoo?: string;
    legalMode?: 'ip' | 'ooo';
    isHost?: boolean;
    activeRole?: 'guest' | 'host';
}

export class MeService {
    static async getProfile(): Promise<UserProfileData> {
        const res = await fetch('/api/me');
        const data = (await handle(res)) as { user: UserProfileData };
        return data.user;
    }

    static async updateProfile(input: UserProfileUpdateInput): Promise<UserProfileData | null> {
        const res = await fetch('/api/me', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
        });
        const data = (await handle(res)) as { user: UserProfileData | null };
        return data.user;
    }

    static async switchActiveRole(activeRole: 'guest' | 'host'): Promise<UserProfileData | null> {
        return this.updateProfile({ activeRole });
    }

    static async setHost(isHost: boolean): Promise<void> {
        await handle(
            await fetch('/api/me', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ isHost, activeRole: isHost ? 'host' : 'guest' }),
            }),
        );
    }

    static async uploadAvatar(file: File): Promise<string> {
        const form = new FormData();
        form.append('file', file);
        const res = await fetch('/api/me/avatar', {
            method: 'POST',
            body: form,
        });
        const data = (await handle(res)) as { image: string };
        return data.image;
    }

    static async resetAvatar(): Promise<void> {
        await handle(
            await fetch('/api/me/avatar', {
                method: 'DELETE',
            }),
        );
    }

    static async uploadPassportDocument(file: File): Promise<{ passportFileUrl: string; passportFileName: string }> {
        const form = new FormData();
        form.append('file', file);
        const res = await fetch('/api/me/documents/passport', {
            method: 'POST',
            body: form,
        });
        const data = (await handle(res)) as { passportFileUrl: string; passportFileName: string };
        return data;
    }

    static async removePassportDocument(): Promise<void> {
        await handle(
            await fetch('/api/me/documents/passport', {
                method: 'DELETE',
            }),
        );
    }

    static async uploadAdditionalDocument(file: File): Promise<{ additionalDocumentUrl: string; additionalDocumentName: string }> {
        const form = new FormData();
        form.append('file', file);
        const res = await fetch('/api/me/documents/additional', {
            method: 'POST',
            body: form,
        });
        const data = (await handle(res)) as { additionalDocumentUrl: string; additionalDocumentName: string };
        return data;
    }

    static async removeAdditionalDocument(): Promise<void> {
        await handle(
            await fetch('/api/me/documents/additional', {
                method: 'DELETE',
            }),
        );
    }
}

