import assert from 'node:assert';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import type { IContract } from '@/shared/types/contract';

async function runStage6Tests() {
    console.log('=== Запуск комплексной верификации Этапа 6: Управление статусами и жизненный цикл договора ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }

    const hostId = 'host-user-stage6';
    const tenantId = 'tenant-user-stage6';
    const tenantEmail = 'tenant.stage6@example.com';

    const baseContract: IContract = {
        id: 'contract-stage6-test-1',
        contractNumber: 'HS-2026-66001',
        invitationId: 'inv-stage6-1',
        listingId: 'listing-stage6-1',
        hostUserId: hostId,
        tenantUserId: tenantId,
        tenantEmail,
        status: 'fully_signed',
        hostData: {
            fullName: 'Громов Сергей Петрович',
            phone: '+7 999 111-22-33',
            email: 'host.stage6@example.com',
            inn: '772345678901',
            legalMode: 'self_employed',
            passportSeries: '4510',
            passportNumber: '789123',
            passportIssuedBy: 'ОВД Басманного района г. Москвы',
            passportIssuedDate: '2014-08-15',
            registrationAddress: 'г. Москва, ул. Покровка, д. 20',
        },
        tenantData: {
            fullName: 'Орлова Анна Сергеевна',
            phone: '+7 999 444-55-66',
            email: tenantEmail,
            passportSeries: '4015',
            passportNumber: '456123',
            passportIssuedBy: 'УФМС г. Казани',
            passportIssuedDate: '2017-02-20',
            registrationAddress: 'г. Казань, ул. Баумана, д. 12',
        },
        propertyData: {
            title: 'Студия у Чистых прудов',
            city: 'Москва',
            address: 'Чистопрудный б-р, д. 8',
        },
        startDate: '2026-10-01',
        endDate: '2027-04-01',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        price: 75000,
        deposit: 75000,
        prepayment: 75000,
        paymentDay: 1,
        depositReturnDays: 3,
        utilitiesPolicy: 'included',
        maxGuests: 2,
        petsPolicy: 'allowed',
        smokingPolicy: 'strictly_forbidden',
        hostSignature: {
            signedAt: new Date().toISOString(),
            signerName: 'Громов Сергей Петрович',
            signerRole: 'host',
            signatureType: 'pep',
            certificateInfo: 'ПЭП-HOST-66001-OK',
        },
        tenantSignature: {
            signedAt: new Date().toISOString(),
            signerName: 'Орлова Анна Сергеевна',
            signerRole: 'tenant',
            signatureType: 'pep',
            certificateInfo: 'ПЭП-TENANT-66001-OK',
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };

    // 1. Тест активации договора (fully_signed -> active)
    console.log('Тест 1: Активация договора найма после заезда (fully_signed -> active)...');
    const contract1 = { ...baseContract, id: 'contract-stage6-test-1' };
    globalScope.__contractsStore.set(contract1.id, contract1);

    const activatedContract = await ContractsRepo.activateContract(contract1.id, hostId);
    assert.strictEqual(activatedContract.status, 'active', 'Статус договора должен стать active');
    console.log('✓ Договор успешно активирован (статус: active, проживание началось)');

    // 2. Тест завершения договора найма (active -> completed)
    console.log('\nТест 2: Завершение договора найма по окончании срока (active -> completed)...');
    const completedContract = await ContractsRepo.completeContract(
        contract1.id,
        hostId,
        true,
        'Помещение сдано в идеальном порядке, ключи переданы.'
    );

    assert.strictEqual(completedContract.status, 'completed', 'Статус договора должен стать completed');
    assert(completedContract.completionData, 'completionData должно быть заполнено');
    assert.strictEqual(completedContract.completionData?.completedByUserId, hostId);
    assert.strictEqual(completedContract.completionData?.returnDepositConfirmed, true);
    assert.strictEqual(completedContract.completionData?.note, 'Помещение сдано в идеальном порядке, ключи переданы.');
    assert(completedContract.completionData?.completedAt, 'completedAt должно быть установлено');
    console.log('✓ Договор найма успешно завершён (статус: completed, возврат залога зафиксирован)');

    // 3. Тест досрочного расторжения договора найма (active -> terminated)
    console.log('\nТест 3: Досрочное расторжение договора в период действия (active -> terminated)...');
    const contract2: IContract = {
        ...baseContract,
        id: 'contract-stage6-test-2',
        contractNumber: 'HS-2026-66002',
        status: 'active',
    };
    globalScope.__contractsStore.set(contract2.id, contract2);

    const terminatedContract = await ContractsRepo.terminateContract(
        contract2.id,
        'host',
        'Существенное нарушение правил проживания',
        'Курение в помещении вопреки п. 6.2 договора',
        hostId
    );

    assert.strictEqual(terminatedContract.status, 'terminated', 'Статус должен стать terminated');
    assert(terminatedContract.terminationData, 'terminationData должно быть заполнено');
    assert.strictEqual(terminatedContract.terminationData?.terminatedByRole, 'host');
    assert.strictEqual(terminatedContract.terminationData?.reason, 'Существенное нарушение правил проживания');
    assert.strictEqual(terminatedContract.terminationData?.comment, 'Курение в помещении вопреки п. 6.2 договора');
    console.log('✓ Договор найма досрочно расторгнут с фиксацией оснований и комментариев');

    // 4. Тест валидации и защиты переходов
    console.log('\nТест 4: Защита: запрет недопустимых переходов состояний...');
    const draftContract: IContract = {
        ...baseContract,
        id: 'contract-stage6-test-3',
        contractNumber: 'HS-2026-66003',
        status: 'draft',
        hostSignature: null,
        tenantSignature: null,
    };
    globalScope.__contractsStore.set(draftContract.id, draftContract);

    // Попытка активировать черновик
    let activateDraftCaught = false;
    try {
        await ContractsRepo.activateContract(draftContract.id, hostId);
    } catch (e: any) {
        activateDraftCaught = true;
        assert(e.message.includes('только для полностью подписанного договора'));
    }
    assert(activateDraftCaught, 'Активация черновика должна быть заблокирована');

    // Попытка завершить черновик
    let completeDraftCaught = false;
    try {
        await ContractsRepo.completeContract(draftContract.id, hostId);
    } catch (e: any) {
        completeDraftCaught = true;
        assert(e.message.includes('Завершение найма невозможно для договора в статусе "draft"'));
    }
    assert(completeDraftCaught, 'Завершение черновика должно быть заблокировано');

    // Попытка активировать не наймодателем
    let foreignHostCaught = false;
    try {
        const fullySignedCopy = { ...baseContract, id: 'contract-stage6-test-4', status: 'fully_signed' as const };
        globalScope.__contractsStore.set(fullySignedCopy.id, fullySignedCopy);
        await ContractsRepo.activateContract(fullySignedCopy.id, 'intruder-user-id');
    } catch (e: any) {
        foreignHostCaught = true;
        assert(e.message.includes('Только наймодатель') || e.message.includes('нет доступа') || e.message.includes('не найден'));
    }
    assert(foreignHostCaught, 'Активация чужим пользователем должна быть заблокирована');
    console.log('✓ Все защитные проверки переходов состояний отработали корректно');

    // 5. Тест выборки реестра договоров владельца (listByHost)
    console.log('\nТест 5: Выборка реестра договоров владельца (ContractsRepo.listByHost)...');
    const hostList = await ContractsRepo.listByHost(hostId);
    assert(hostList.length >= 3, 'Наймодатель должен видеть все свои договоры');
    assert(hostList.some((c) => c.id === contract1.id));
    assert(hostList.some((c) => c.id === contract2.id));
    assert(hostList.some((c) => c.id === draftContract.id));
    console.log(`✓ Наймодатель успешно получает сводный реестр своих договоров (найдено: ${hostList.length})`);

    // 6. Тест выборки договоров нанимателя (listByTenant)
    console.log('\nТест 6: Выборка договоров нанимателя (ContractsRepo.listByTenant)...');
    const tenantList = await ContractsRepo.listByTenant(tenantId, tenantEmail);
    assert(tenantList.length >= 2, 'Наниматель должен видеть свои договоры найма');
    assert(tenantList.every((c) => c.tenantUserId === tenantId || c.tenantEmail === tenantEmail));
    console.log(`✓ Наниматель успешно получает свои договоры найма (найдено: ${tenantList.length})`);

    console.log('\n=== Все проверки Этапа 6 («Управление статусами и жизненный цикл») УСПЕШНО ПРОЙДЕНЫ! ===');
}

runStage6Tests().catch((err) => {
    console.error('Ошибка при выполнении тестов Этапа 6:', err);
    process.exit(1);
});
