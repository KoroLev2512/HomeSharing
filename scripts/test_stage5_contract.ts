import assert from 'node:assert';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import type { IContract } from '@/shared/types/contract';

async function runStage5Tests() {
    console.log('=== Запуск комплексной верификации Этапа 5: Отказ от подписания и Отмена заселения ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }

    const hostId = 'host-user-stage5';
    const tenantId = 'tenant-user-stage5';
    const invitationToken = 'inv-token-stage5-decline';

    const toYmd = (daysFromNow: number) => {
        const d = new Date(Date.now() + daysFromNow * 86400_000);
        return d.toISOString().slice(0, 10);
    };

    const baseContract: IContract = {
        id: 'contract-stage5-test-1',
        contractNumber: 'HS-2026-55001',
        invitationId: invitationToken,
        listingId: 'listing-stage5-1',
        hostUserId: hostId,
        tenantUserId: tenantId,
        tenantEmail: 'tenant.stage5@example.com',
        status: 'pending_signatures',
        hostData: {
            fullName: 'Смирнов Андрей Васильевич',
            phone: '+7 999 777-66-55',
            email: 'host.stage5@example.com',
            inn: '771234567890',
            legalMode: 'self_employed',
            passportSeries: '4515',
            passportNumber: '654321',
            passportIssuedBy: 'ОВД Тверского района г. Москвы',
            passportIssuedDate: '2016-04-12',
            registrationAddress: 'г. Москва, ул. Арбат, д. 10',
        },
        tenantData: {
            fullName: 'Кузнецов Игорь Олегович',
            phone: '+7 999 888-22-11',
            email: 'tenant.stage5@example.com',
            passportSeries: '4019',
            passportNumber: '987654',
            passportIssuedBy: 'ТП УФМС Центрального района г. СПб',
            passportIssuedDate: '2019-10-05',
            registrationAddress: 'г. Санкт-Петербург, Невский пр-т, д. 88',
        },
        propertyData: {
            title: 'Светлые апартаменты на Арбате',
            city: 'Москва',
            address: 'ул. Новый Арбат, д. 15',
        },
        startDate: toYmd(14),
        endDate: toYmd(194),
        checkInTime: '15:00',
        checkOutTime: '12:00',
        price: 90000,
        deposit: 90000,
        prepayment: 90000,
        paymentDay: 5,
        depositReturnDays: 3,
        utilitiesPolicy: 'included',
        maxGuests: 2,
        petsPolicy: 'allowed',
        smokingPolicy: 'strictly_forbidden',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };

    // 1. Тест отказа от подписания нанимателем
    console.log('Тест 1: Отказ от подписания со стороны нанимателя (pending_signatures -> declined)...');
    const contract1 = { ...baseContract, id: 'contract-stage5-test-1' };
    globalScope.__contractsStore.set(contract1.id, contract1);

    const declinedByTenant = await ContractsRepo.declineContract(
        contract1.id,
        'tenant',
        'Не подошли условия проживания или договора',
        'Изменились планы по командировке',
        tenantId
    );

    assert.strictEqual(declinedByTenant.status, 'declined', 'Статус договора должен стать declined');
    assert(declinedByTenant.cancellationData, 'Данные об отмене должны присутствовать');
    assert.strictEqual(declinedByTenant.cancellationData?.cancelledByRole, 'tenant');
    assert.strictEqual(declinedByTenant.cancellationData?.stage, 'pre_signing');
    assert.strictEqual(declinedByTenant.cancellationData?.reason, 'Не подошли условия проживания или договора');
    assert.strictEqual(declinedByTenant.cancellationData?.comment, 'Изменились планы по командировке');
    assert(declinedByTenant.cancellationData?.cancelledAt, 'Время отмены должно быть зафиксировано');
    console.log('✓ Наниматель успешно отклонил договор с фиксацией причины и комментария');

    // 2. Тест отзыва/отказа со стороны наймодателя
    console.log('\nТест 2: Отзыв предложения наймодателем (pending_signatures -> declined)...');
    const contract2 = { ...baseContract, id: 'contract-stage5-test-2', contractNumber: 'HS-2026-55002' };
    globalScope.__contractsStore.set(contract2.id, contract2);

    const declinedByHost = await ContractsRepo.declineContract(
        contract2.id,
        'host',
        'Найдено другое жилое помещение',
        'Служебная бронь отменена',
        hostId
    );

    assert.strictEqual(declinedByHost.status, 'declined');
    assert.strictEqual(declinedByHost.cancellationData?.cancelledByRole, 'host');
    assert.strictEqual(declinedByHost.cancellationData?.stage, 'pre_signing');
    console.log('✓ Наймодатель успешно отозвал предложение до подписания');

    // 3. Тест отмены заселения нанимателем после полного двустороннего подписания (до заезда)
    console.log('\nТест 3: Отмена заселения нанимателем после полного подписания (fully_signed -> cancelled)...');
    const contract3: IContract = {
        ...baseContract,
        id: 'contract-stage5-test-3',
        contractNumber: 'HS-2026-55003',
        status: 'fully_signed',
        startDate: toYmd(20),
        hostSignature: {
            signedAt: new Date().toISOString(),
            signerName: 'Смирнов Андрей Васильевич',
            signerRole: 'host',
            signatureType: 'pep',
            certificateInfo: 'ПЭП-HOST-001',
        },
        tenantSignature: {
            signedAt: new Date().toISOString(),
            signerName: 'Кузнецов Игорь Олегович',
            signerRole: 'tenant',
            signatureType: 'pep',
            certificateInfo: 'ПЭП-TENANT-001',
        },
    };
    globalScope.__contractsStore.set(contract3.id, contract3);

    const cancelledByTenant = await ContractsRepo.cancelMoveIn(
        contract3.id,
        'tenant',
        'Форс-мажорные обстоятельства',
        'Срочный перевод в другой регион',
        tenantId
    );

    assert.strictEqual(cancelledByTenant.status, 'cancelled', 'Статус должен стать cancelled');
    assert(cancelledByTenant.cancellationData, 'Данные об отмене заселения должны быть сохранены');
    assert.strictEqual(cancelledByTenant.cancellationData?.cancelledByRole, 'tenant');
    assert.strictEqual(cancelledByTenant.cancellationData?.stage, 'post_signing');
    assert.strictEqual(cancelledByTenant.cancellationData?.reason, 'Форс-мажорные обстоятельства');
    assert.strictEqual(cancelledByTenant.cancellationData?.comment, 'Срочный перевод в другой регион');
    console.log('✓ Заселение успешно отменено нанимателем с фиксацией post_signing стадии');

    // 4. Тест отмены заселения наймодателем после полного двустороннего подписания
    console.log('\nТест 4: Отмена заселения наймодателем после полного подписания (fully_signed -> cancelled)...');
    const contract4: IContract = {
        ...contract3,
        id: 'contract-stage5-test-4',
        contractNumber: 'HS-2026-55004',
        status: 'fully_signed',
    };
    globalScope.__contractsStore.set(contract4.id, contract4);

    const cancelledByHost = await ContractsRepo.cancelMoveIn(
        contract4.id,
        'host',
        'Аварийное состояние помещения или коммуникаций',
        'Прорыв водопроводного стояка',
        hostId
    );

    assert.strictEqual(cancelledByHost.status, 'cancelled');
    assert.strictEqual(cancelledByHost.cancellationData?.cancelledByRole, 'host');
    assert.strictEqual(cancelledByHost.cancellationData?.stage, 'post_signing');
    console.log('✓ Заселение успешно отменено наймодателем');

    // 5. Тест запрета отзыва уже подписанного договора (нельзя decline fully_signed)
    console.log('\nТест 5: Защита: запрет declineContract для уже подписанного договора (fully_signed)...');
    const contract5: IContract = {
        ...contract3,
        id: 'contract-stage5-test-5',
        contractNumber: 'HS-2026-55005',
        status: 'fully_signed',
    };
    globalScope.__contractsStore.set(contract5.id, contract5);

    let declineSignedCaught = false;
    try {
        await ContractsRepo.declineContract(contract5.id, 'tenant', 'Передумал', undefined, tenantId);
    } catch (e: any) {
        declineSignedCaught = true;
        assert(e.message.includes('полностью подписан') || e.message.includes('отмену заселения'));
    }
    assert(declineSignedCaught, 'Должна быть ошибка при попытке отклонить подписанный договор');
    console.log('✓ Попытка отклонить уже подписанный договор корректно заблокирована');

    // 6. Тест запрета отмены заселения для не подписанного договора
    console.log('\nТест 6: Защита: запрет cancelMoveIn для неподписанного договора (pending_signatures / draft)...');
    const contract6 = { ...baseContract, id: 'contract-stage5-test-6', status: 'pending_signatures' as const };
    globalScope.__contractsStore.set(contract6.id, contract6);

    let cancelUnsignedCaught = false;
    try {
        await ContractsRepo.cancelMoveIn(contract6.id, 'tenant', 'Причина', undefined, tenantId);
    } catch (e: any) {
        cancelUnsignedCaught = true;
        assert(e.message.includes('только для полностью подписанного договора'));
    }
    assert(cancelUnsignedCaught, 'Отмена заселения должна требовать статус fully_signed');
    console.log('✓ Отмена заселения для неподписанного договора корректно отклонена');

    // 7. Тест запрета отмены заселения после наступления даты заезда
    console.log('\nТест 7: Защита: запрет отмены заселения после наступления даты заезда...');
    const pastContract: IContract = {
        ...contract3,
        id: 'contract-stage5-test-7',
        contractNumber: 'HS-2026-55007',
        status: 'fully_signed',
        startDate: '2020-01-01', // Прошедшая дата
        checkInTime: '12:00',
    };
    globalScope.__contractsStore.set(pastContract.id, pastContract);

    let pastCheckInCaught = false;
    try {
        await ContractsRepo.cancelMoveIn(pastContract.id, 'tenant', 'Опоздал', undefined, tenantId);
    } catch (e: any) {
        pastCheckInCaught = true;
        assert(e.message.includes('уже наступил') || e.message.includes('невозможна'));
    }
    assert(pastCheckInCaught, 'Должна быть ошибка, если дата заезда уже прошла');
    console.log('✓ Отмена заселения после наступления времени заезда заблокирована');

    // 8. Тест доступа и отказа по токену приглашения (гость без NextAuth)
    console.log('\nТест 8: Отказ от подписания гостем по токену приглашения (без actorUserId)...');
    const tokenContract: IContract = {
        ...baseContract,
        id: 'contract-stage5-test-8',
        contractNumber: 'HS-2026-55008',
        invitationId: 'unique-invitation-token-xyz',
        status: 'pending_signatures',
    };
    globalScope.__contractsStore.set(tokenContract.id, tokenContract);

    const tokenDeclined = await ContractsRepo.declineContract(
        tokenContract.id,
        'tenant',
        'Другая причина',
        'Отказ через гостевую ссылку с токеном',
        undefined,
        'unique-invitation-token-xyz'
    );
    assert.strictEqual(tokenDeclined.status, 'declined');
    assert.strictEqual(tokenDeclined.cancellationData?.cancelledByRole, 'tenant');
    console.log('✓ Гость без авторизации успешно отклонил договор по токену приглашения');

    console.log('\n=== Все проверки Этапа 5 («Отказ от подписания и Отмена заселения») УСПЕШНО ПРОЙДЕНЫ! ===');
}

runStage5Tests().catch((err) => {
    console.error('Ошибка при выполнении тестов Этапа 5:', err);
    process.exit(1);
});
