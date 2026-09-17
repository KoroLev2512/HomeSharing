import type { IContract, IContractDraftInput } from '@/shared/types/contract';
import { handle } from '@/shared/lib/bookingsService';

export class ContractsService {
    /**
     * Создает или возвращает существующий черновик договора по ID приглашения
     */
    static async createOrGetDraft(invitationId: string): Promise<IContract> {
        const res = await fetch('/api/contracts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ invitationId }),
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Получение договора по ID (с поддержкой токена приглашения)
     */
    static async getById(id: string, token?: string): Promise<IContract> {
        const query = token ? `?token=${encodeURIComponent(token)}` : '';
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}${query}`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Поиск договора по токену приглашения
     */
    static async getByInvitationToken(token: string): Promise<IContract | null> {
        const res = await fetch(`/api/contracts?token=${encodeURIComponent(token)}`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
        });
        const data = (await handle(res)) as { contract: IContract | null };
        return data.contract;
    }

    /**
     * Поиск договора по ID приглашения
     */
    static async getByInvitationId(invitationId: string): Promise<IContract | null> {
        const res = await fetch(`/api/contracts?invitationId=${encodeURIComponent(invitationId)}`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
        });
        const data = (await handle(res)) as { contract: IContract | null };
        return data.contract;
    }

    /**
     * Обновление параметров черновика договора
     */
    static async updateDraft(id: string, input: IContractDraftInput): Promise<IContract> {
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Список договоров владельца
     */
    static async listHost(): Promise<IContract[]> {
        const res = await fetch('/api/contracts', {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
        });
        const data = (await handle(res)) as { contracts: IContract[] };
        return data.contracts;
    }

    /**
     * Формирование договора (статус 'generated')
     */
    static async generate(id: string): Promise<IContract> {
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Отправка договора на подписание нанимателю (статус 'sent_for_signing')
     */
    static async sendForSigning(id: string): Promise<IContract> {
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Запрос OTP-кода для простой электронной подписи
     */
    static async sendSigningOtp(
        id: string,
        role: 'host' | 'tenant',
        token?: string
    ): Promise<{ success: boolean; email: string }> {
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role, token }),
        });
        return (await handle(res)) as { success: boolean; email: string };
    }

    /**
     * Подписание договора простой электронной подписью (ПЭП)
     */
    static async sign(
        id: string,
        role: 'host' | 'tenant',
        code: string,
        token?: string
    ): Promise<IContract> {
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/sign`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role, code, token }),
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Отказ от подписания договора найма
     */
    static async decline(
        id: string,
        role: 'host' | 'tenant',
        reason: string,
        comment?: string,
        token?: string
    ): Promise<IContract> {
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/decline`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role, reason, comment, token }),
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Отмена заселения после полного подписания
     */
    static async cancelMoveIn(
        id: string,
        role: 'host' | 'tenant',
        reason: string,
        comment?: string,
        token?: string
    ): Promise<IContract> {
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/cancel`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role, reason, comment, token }),
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Активация договора найма (заселение состоялось / срок найма наступил)
     */
    static async activate(id: string): Promise<IContract> {
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/activate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Завершение найма (выезд гостя, возврат залога)
     */
    static async complete(
        id: string,
        returnDepositConfirmed: boolean = true,
        note?: string
    ): Promise<IContract> {
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/complete`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ returnDepositConfirmed, note }),
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Досрочное расторжение договора найма
     */
    static async terminate(
        id: string,
        role: 'host' | 'tenant',
        reason: string,
        comment?: string,
        token?: string
    ): Promise<IContract> {
        const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/terminate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role, reason, comment, token }),
        });
        const data = (await handle(res)) as { contract: IContract };
        return data.contract;
    }

    /**
     * Список договоров нанимателя
     */
    static async listTenant(): Promise<IContract[]> {
        const res = await fetch('/api/contracts?role=tenant', {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
        });
        const data = (await handle(res)) as { contracts: IContract[] };
        return data.contracts;
    }
}

