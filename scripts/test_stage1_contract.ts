import assert from 'node:assert';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import type { IContractDraftInput } from '@/shared/types/contract';

async function runTest() {
    console.log('=== Запуск комплексной верификации Этапа 1: Заполнение параметров договора ===');

    const testHostId = 'test-host-user-id';
    const testContractId = 'contract-test-uuid-1';
    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }

    // 1. Создаем начальный черновик в памяти
    const initialDraft = {
        id: testContractId,
        contractNumber: 'HS-2026-12345',
        invitationId: 'inv-test-accepted-1',
        listingId: 'listing-test-1',
        hostUserId: testHostId,
        tenantUserId: 'tenant-user-id-1',
        tenantEmail: 'tenant@example.com',
        status: 'draft' as const,
        hostData: {
            fullName: 'Алексеев Алексей Алексеевич',
            phone: '+7 999 111-22-33',
            email: 'host@example.com',
            legalMode: 'individual' as const,
            birthDate: '1985-05-15',
            passportSeries: '4510',
            passportNumber: '123456',
            passportIssuedBy: 'ОВД Тверского района г. Москвы',
            passportIssuedDate: '2005-06-20',
            passportDepartmentCode: '770-001',
            registrationAddress: 'г. Москва, ул. Тверская, д. 10, кв. 5',
        },
        tenantData: {
            fullName: 'Смирнов Дмитрий Дмитриевич',
            phone: '+7 999 444-55-66',
            email: 'tenant@example.com',
            birthDate: '1992-08-24',
            passportSeries: '4515',
            passportNumber: '654321',
            passportIssuedBy: 'ТП в пос. Малаховка ОУФМС',
            passportIssuedDate: '2012-09-10',
            passportDepartmentCode: '500-025',
            registrationAddress: 'Московская обл., г. Люберцы, ул. Мира, д. 4',
        },
        propertyData: {
            title: 'Уютная студия в центре',
            city: 'Москва',
            address: 'ул. Арбат, д. 15, кв. 42',
            cadastralNumber: '77:01:0001001:1001',
            propertyType: 'Студия',
            area: 36,
            rooms: 1,
        },
        startDate: '2026-10-01',
        endDate: '2027-09-30',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        price: 65000,
        deposit: 65000,
        prepayment: 65000,
        paymentDay: 5,
        depositReturnDays: 3,
        utilitiesPolicy: 'included' as const,
        utilitiesFixedAmount: 0,
        maxGuests: 2,
        petsPolicy: 'by_agreement' as const,
        smokingPolicy: 'strictly_forbidden' as const,
        specialConditions: 'Без проведения вечеринок',
        inventoryItems: 'Холодильник Bosch, Стиральная машина LG, Телевизор Samsung',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };

    globalScope.__contractsStore.set(testContractId, initialDraft);

    // 2. Проверка получения по ID
    console.log('Тест 1: Получение договора по ID...');
    const fetched = await ContractsRepo.getById(testContractId, testHostId);
    assert(fetched !== null, 'Договор должен быть найден');
    assert.strictEqual(fetched.id, testContractId);
    assert.strictEqual(fetched.contractNumber, 'HS-2026-12345');
    assert.strictEqual(fetched.price, 65000);
    assert.strictEqual(fetched.hostData.fullName, 'Алексеев Алексей Алексеевич');
    assert.strictEqual(fetched.tenantData.fullName, 'Смирнов Дмитрий Дмитриевич');
    console.log('✓ Договор успешно получен, поля агрегированы корректно');

    // 3. Проверка валидации дат (endDate <= startDate)
    console.log('Тест 2: Валидация некорректных дат...');
    let dateErrorThrown = false;
    try {
        await ContractsRepo.updateDraft(testContractId, testHostId, {
            startDate: '2026-10-10',
            endDate: '2026-10-05',
        });
    } catch (e: any) {
        dateErrorThrown = true;
        assert(e.message.includes('Дата окончания аренды'), `Неверный текст ошибки: ${e.message}`);
    }
    assert(dateErrorThrown, 'Ожидалось исключение при некорректной последовательности дат');
    console.log('✓ Валидация дат работает корректно (endDate > startDate)');

    // 4. Проверка валидации финансовых условий
    console.log('Тест 3: Валидация отрицательных сумм...');
    let priceErrorThrown = false;
    try {
        await ContractsRepo.updateDraft(testContractId, testHostId, {
            price: -1000,
        });
    } catch (e: any) {
        priceErrorThrown = true;
        assert(e.message.includes('Размер арендной платы не может быть отрицательным'));
    }
    assert(priceErrorThrown, 'Ожидалось исключение при отрицательной стоимости');
    console.log('✓ Валидация финансовых условий работает корректно');

    // 5. Проверка успешного обновления параметров договора
    console.log('Тест 4: Обновление параметров договора (все 5 секций)...');
    const updatePayload: IContractDraftInput = {
        hostData: {
            ...initialDraft.hostData,
            inn: '770123456789',
        },
        propertyData: {
            ...initialDraft.propertyData,
            cadastralNumber: '77:01:0001001:9999',
            area: 38,
        },
        startDate: '2026-10-05',
        endDate: '2027-10-04',
        price: 70000,
        deposit: 70000,
        paymentDay: 1,
        utilitiesPolicy: 'meters',
        utilitiesFixedAmount: 5000,
        petsPolicy: 'allowed',
        specialConditions: 'Разрешено проживание с маленькой собакой до 5 кг',
    };

    const updated = await ContractsRepo.updateDraft(testContractId, testHostId, updatePayload);
    assert.strictEqual(updated.price, 70000, 'Стоимость должна быть 70000');
    assert.strictEqual(updated.deposit, 70000, 'Залог должен быть 70000');
    assert.strictEqual(updated.paymentDay, 1, 'День оплаты должен быть 1');
    assert.strictEqual(updated.utilitiesPolicy, 'meters');
    assert.strictEqual(updated.utilitiesFixedAmount, 5000);
    assert.strictEqual(updated.petsPolicy, 'allowed');
    assert.strictEqual(updated.hostData.inn, '770123456789');
    assert.strictEqual(updated.propertyData.cadastralNumber, '77:01:0001001:9999');
    assert.strictEqual(updated.propertyData.area, 38);
    console.log('✓ Параметры договора успешно обновлены и сохранены в черновике');

    // 6. Проверка списка договоров владельца
    console.log('Тест 5: Получение списка договоров владельца...');
    const list = await ContractsRepo.listByHost(testHostId);
    assert(list.length >= 1, 'В списке должен быть минимум 1 договор');
    assert(list.some(c => c.id === testContractId), 'Созданный договор должен присутствовать в списке');
    console.log(`✓ Список договоров владельца возвращает ${list.length} договор(ов)`);

    console.log('\n ВСЕ ТЕСТЫ ЭТАПА 1 ПРОЙДЕНЫ УСПЕШНО!');
}

runTest().catch((err) => {
    console.error(' Ошибка верификации:', err);
    process.exit(1);
});
