import assert from 'node:assert';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import type { IContract } from '@/shared/types/contract';

async function runStage3Tests() {
    console.log('=== Запуск комплексной верификации Этапа 3: Просмотр договора гостем ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }

    const testContractId = 'contract-stage3-test-1';
    const testHostId = 'host-user-stage3';
    const testTenantId = 'tenant-user-stage3';
    const testInvitationToken = 'inv-token-stage3-xyz';
    const testTenantEmail = 'guest.stage3@example.com';

    const testContract: IContract = {
        id: testContractId,
        contractNumber: 'HS-2026-88888',
        invitationId: testInvitationToken,
        listingId: 'listing-stage3-1',
        hostUserId: testHostId,
        tenantUserId: testTenantId,
        tenantEmail: testTenantEmail,
        status: 'pending_signatures',
        hostData: {
            fullName: 'Смирнов Алексей Владимирович',
            phone: '+7 999 111-22-33',
            email: 'host.stage3@example.com',
            inn: '771234567890',
            legalMode: 'individual',
            passportSeries: '4511',
            passportNumber: '654321',
            passportIssuedBy: 'Отделом УФМС по г. Москве',
            passportIssuedDate: '2012-05-15',
            registrationAddress: 'г. Москва, ул. Тверская, д. 10, кв. 5',
        },
        tenantData: {
            fullName: 'Кузнецова Мария Сергеевна',
            phone: '+7 999 888-77-66',
            email: testTenantEmail,
            passportSeries: '4015',
            passportNumber: '112233',
            passportIssuedBy: 'ТП УФМС по Санкт-Петербургу',
            passportIssuedDate: '2016-08-20',
            registrationAddress: 'г. Санкт-Петербург, Московский пр-т, д. 50, кв. 12',
        },
        propertyData: {
            title: 'Уютная студия у метро',
            city: 'Москва',
            address: 'ул. Тверская, д. 12, кв. 34',
            cadastralNumber: '77:01:0001001:1024',
            area: 42,
            rooms: 1,
        },
        startDate: '2026-10-01',
        endDate: '2027-09-30',
        checkInTime: '15:00',
        checkOutTime: '12:00',
        price: 70000,
        deposit: 70000,
        prepayment: 70000,
        paymentDay: 1,
        depositReturnDays: 3,
        utilitiesPolicy: 'included',
        maxGuests: 2,
        petsPolicy: 'not_allowed',
        smokingPolicy: 'strictly_forbidden',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };

    globalScope.__contractsStore.set(testContractId, testContract);

    // Тест 1: Доступ к договору для авторизованного нанимателя по tenantUserId
    console.log('Тест 1: Получение договора авторизованным нанимателем по userId...');
    const tenantAccess = await ContractsRepo.getById(testContractId, testTenantId);
    assert(tenantAccess !== null, 'Наниматель должен иметь доступ к договору');
    assert.strictEqual(tenantAccess?.id, testContractId);
    assert.strictEqual(tenantAccess?.status, 'pending_signatures');
    assert.strictEqual(tenantAccess?.tenantData.fullName, 'Кузнецова Мария Сергеевна');
    console.log('✓ Наниматель успешно авторизован и получил полный доступ к договору');

    // Тест 2: Доступ к договору по токену приглашения (без авторизации)
    console.log('\nТест 2: Доступ к договору неавторизованным гостем по токену приглашения (invitationToken)...');
    const tokenAccess = await ContractsRepo.getById(testContractId, undefined, testInvitationToken);
    assert(tokenAccess !== null, 'Гость с валидным токеном приглашения должен получить доступ к договору');
    assert.strictEqual(tokenAccess?.id, testContractId);
    assert.strictEqual(tokenAccess?.contractNumber, 'HS-2026-88888');
    console.log('✓ Доступ по токену приглашения успешно предоставлен');

    // Тест 3: Прямой поиск договора по токену приглашения (ContractsRepo.getByInvitationToken)
    console.log('\nТест 3: Прямой поиск договора по токену приглашения (getByInvitationToken)...');
    const foundByToken = await ContractsRepo.getByInvitationToken(testInvitationToken);
    assert(foundByToken !== null, 'Договор должен быть найден по токену приглашения');
    assert.strictEqual(foundByToken?.id, testContractId);
    console.log('✓ Метод getByInvitationToken корректно возвращает договор');

    // Тест 4: Защита от несанкционированного доступа (сторонний пользователь)
    console.log('\nТест 4: Проверка отклонения доступа для постороннего пользователя...');
    let unauthorizedCaught = false;
    try {
        await ContractsRepo.getById(testContractId, 'unauthorized-user-999');
    } catch (e: any) {
        unauthorizedCaught = true;
        assert(e.message.includes('У вас нет доступа к данному договору'), `Неожиданное сообщение: ${e.message}`);
    }
    assert(unauthorizedCaught, 'Должно быть выброшено исключение об отсутствии доступа для постороннего пользователя');
    console.log('✓ Посторонний пользователь гарантированно заблокирован');

    // Тест 5: Защита от несанкционированного доступа с неверным токеном
    console.log('\nТест 5: Проверка отклонения доступа с неверным токеном приглашения...');
    let invalidTokenCaught = false;
    try {
        await ContractsRepo.getById(testContractId, undefined, 'invalid-token-hack-attempt');
    } catch (e: any) {
        invalidTokenCaught = true;
        assert(e.message.includes('У вас нет доступа к данному договору'), `Неожиданное сообщение: ${e.message}`);
    }
    assert(invalidTokenCaught, 'Должно быть выброшено исключение об отсутствии доступа для невалидного токена');
    console.log('✓ Доступ по невалидному токену пресечён');

    // Тест 6: Аудит и фиксация события просмотра договора (contract.viewed)
    console.log('\nТест 6: Фиксация события просмотра договора (logContractViewed)...');
    await ContractsRepo.logContractViewed(testContractId, testTenantId);
    console.log('✓ Событие просмотра договора успешно зафиксировано в журнале аудита');

    console.log('\n=== Все проверки Этапа 3 («Просмотр договора гостем») УСПЕШНО ПРОЙДЕНЫ! ===');
}

runStage3Tests().catch((err) => {
    console.error('Ошибка при выполнении тестов Этапа 3:', err);
    process.exit(1);
});
