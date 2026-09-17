import assert from 'assert';
import { ContractsRepo } from '../src/shared/lib/contractsRepo';
import { RentalEventLog } from '../src/shared/lib/rentalEventLog';
import type { IContract } from '../src/shared/types/contract';

async function runStage3Tests() {
    console.log('=== Запуск тестов Этапа 3 (Epic 7): Подтверждение прибытия (Check-in Arrival Confirmation) ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }

    const testHostId = 'host-user-stage3-test';
    const testTenantId = 'tenant-user-stage3-test';
    const strangerId = 'stranger-user-stage3-test';
    const testListingId = 'listing-stage3-checkin-test';

    const baseContract: IContract = {
        id: 'contract-stage3-test-1',
        contractNumber: 'HS-2026-73001',
        invitationId: 'inv-stage3-token-1',
        listingId: testListingId,
        hostUserId: testHostId,
        tenantUserId: testTenantId,
        tenantEmail: 'tenant.stage3@example.com',
        status: 'fully_signed',
        hostData: {
            fullName: 'Соколов Артем Михайлович',
            phone: '+7 999 333-22-11',
            email: 'host.stage3@example.com',
        },
        tenantData: {
            fullName: 'Васильева Елена Сергеевна',
            phone: '+7 999 444-55-66',
            email: 'tenant.stage3@example.com',
        },
        propertyData: {
            title: 'Студия в центре у Патриарших',
            city: 'Москва',
            address: 'Мал. Бронная, д. 20, кв. 14',
        },
        startDate: '2026-01-01', // В прошлом (расчетный час уже наступил)
        endDate: '2027-01-01',
        checkInTime: '12:00',
        checkOutTime: '11:00',
        price: 85000,
        deposit: 85000,
        prepayment: 85000,
        paymentDay: 1,
        depositReturnDays: 3,
        utilitiesPolicy: 'included',
        maxGuests: 2,
        petsPolicy: 'allowed',
        smokingPolicy: 'strictly_forbidden',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };

    // Тест 1: Успешное подтверждение прибытия нанимателем
    console.log('Тест 1: Успешное подтверждение прибытия нанимателем (аккаунт нанимателя)...');
    const contract1 = { ...baseContract, id: 'contract-stage3-1' };
    globalScope.__contractsStore.set(contract1.id, contract1);

    const updated1 = await ContractsRepo.confirmArrival(
        contract1.id,
        { userId: testTenantId, email: contract1.tenantEmail },
        {
            coordinates: { latitude: 55.7625, longitude: 37.5954, accuracy: 12 },
            note: 'Стою у подъезда, домофон сработал отлично',
        },
    );

    assert.ok(updated1.arrivalData, 'arrivalData должна быть сохранена');
    assert.strictEqual(updated1.arrivalData.arrivedByUserId, testTenantId);
    assert.strictEqual(updated1.arrivalData.arrivedByName, 'Васильева Елена Сергеевна');
    assert.strictEqual(updated1.arrivalData.note, 'Стою у подъезда, домофон сработал отлично');
    assert.ok(updated1.arrivalData.coordinates);
    assert.strictEqual(updated1.arrivalData.coordinates.latitude, 55.7625);
    assert.strictEqual(updated1.arrivalData.coordinates.longitude, 37.5954);
    assert.ok(new Date(updated1.arrivalData.arrivedAt).getTime() > 0, 'Дата прибытия должна быть валидной');
    console.log('✓ Прибытие нанимателем успешно зафиксировано с геолокацией и комментарием\n');

    // Тест 2: Запрет подтверждения прибытия до расчетного часа заезда
    console.log('Тест 2: Запрет подтверждения прибытия заранее (до расчетного часа заезда)...');
    const contractFuture = {
        ...baseContract,
        id: 'contract-stage3-future',
        startDate: '2029-12-31', // Будущее время
        checkInTime: '15:00',
    };
    globalScope.__contractsStore.set(contractFuture.id, contractFuture);

    let earlyArrivalError: Error | null = null;
    try {
        await ContractsRepo.confirmArrival(contractFuture.id, { userId: testTenantId });
    } catch (err) {
        earlyArrivalError = err as Error;
    }
    assert.ok(earlyArrivalError, 'Должна быть ошибка при попытке раннего подтверждения прибытия');
    assert.ok(
        earlyArrivalError.message.includes('расчетного часа заезда'),
        `Неожиданное сообщение об ошибке: ${earlyArrivalError.message}`,
    );
    console.log('✓ Подтверждение прибытия до расчетного часа заблокировано\n');

    // Тест 3: Запрет подтверждения прибытия для неподписанного договора
    console.log('Тест 3: Запрет подтверждения прибытия для неподписанного договора (pending_signatures)...');
    const contractUnsigned = {
        ...baseContract,
        id: 'contract-stage3-unsigned',
        status: 'pending_signatures' as const,
    };
    globalScope.__contractsStore.set(contractUnsigned.id, contractUnsigned);

    let unsignedError: Error | null = null;
    try {
        await ContractsRepo.confirmArrival(contractUnsigned.id, { userId: testTenantId });
    } catch (err) {
        unsignedError = err as Error;
    }
    assert.ok(unsignedError, 'Должна быть ошибка для неподписанного договора');
    assert.ok(
        unsignedError.message.includes('подписанного договора'),
        `Неожиданное сообщение об ошибке: ${unsignedError.message}`,
    );
    console.log('✓ Защита от заселения по неподписанному договору работает\n');

    // Тест 4: Запрет подтверждения прибытия посторонним пользователем
    console.log('Тест 4: Запрет подтверждения прибытия посторонним пользователем...');
    let strangerError: Error | null = null;
    try {
        await ContractsRepo.confirmArrival(contract1.id, {
            userId: strangerId,
            email: 'stranger@example.com',
        });
    } catch (err) {
        strangerError = err as Error;
    }
    assert.ok(strangerError, 'Посторонний пользователь должен получить отказ');
    assert.ok(
        strangerError.message.includes('нет доступа'),
        `Неожиданное сообщение: ${strangerError.message}`,
    );
    console.log('✓ Доступ постороннего пользователя успешно заблокирован\n');

    // Тест 5: Подтверждение прибытия по гостевому токену приглашения
    console.log('Тест 5: Подтверждение прибытия гостем по персональному токену приглашения...');
    const contractByToken = {
        ...baseContract,
        id: 'contract-stage3-token',
        invitationId: 'guest-direct-token-777',
    };
    globalScope.__contractsStore.set(contractByToken.id, contractByToken);

    const tokenArrival = await ContractsRepo.confirmArrival(
        contractByToken.id,
        { token: 'guest-direct-token-777' },
        { note: 'Прибыл на такси, поднимаюсь на лифте' },
    );

    assert.ok(tokenArrival.arrivalData, 'arrivalData должна быть заполнена по токену');
    assert.strictEqual(tokenArrival.arrivalData.note, 'Прибыл на такси, поднимаюсь на лифте');
    assert.strictEqual(tokenArrival.arrivalData.arrivedByName, 'Васильева Елена Сергеевна');
    console.log('✓ Гость без аккаунта успешно подтвердил прибытие по защищенному токену\n');

    // Тест 6: Идемпотентность повторного вызова (сохранение первого времени)
    console.log('Тест 6: Идемпотентность вызова confirmArrival (первоначальный штамп времени не перезаписывается)...');
    const firstArrivedAt = updated1.arrivalData!.arrivedAt;

    // Имитируем повторный клик спустя некоторое время
    const repeatArrival = await ContractsRepo.confirmArrival(
        contract1.id,
        { userId: testTenantId },
        { note: 'Повторный клик' },
    );

    assert.strictEqual(
        repeatArrival.arrivalData?.arrivedAt,
        firstArrivedAt,
        'Время первого прибытия не должно перезаписываться при повторном подтверждении',
    );
    assert.strictEqual(
        repeatArrival.arrivalData?.note,
        'Стою у подъезда, домофон сработал отлично',
        'Первоначальный комментарий должен оставаться сохраненным',
    );
    console.log('✓ Идемпотентность подтверждения прибытия обеспечена\n');

    // Тест 7: Фиксация события checkin.guest_arrived в аудит-логе RentalEventLog
    console.log('Тест 7: Фиксация события checkin.guest_arrived в аудит-логе RentalEventLog...');
    const events = await RentalEventLog.getByAggregate('contract', contract1.id);
    const arrivalEvent = events.find((e) => e.event_type === 'checkin.guest_arrived');

    assert.ok(arrivalEvent, 'В RentalEventLog должно присутствовать событие checkin.guest_arrived');
    assert.strictEqual(arrivalEvent.aggregate_id, contract1.id);
    assert.strictEqual((arrivalEvent.payload as any)?.contractNumber, 'HS-2026-73001');
    assert.strictEqual((arrivalEvent.payload as any)?.note, 'Стою у подъезда, домофон сработал отлично');
    assert.ok((arrivalEvent.payload as any)?.coordinates);
    assert.strictEqual((arrivalEvent.payload as any)?.coordinates?.latitude, 55.7625);
    console.log('✓ Аудит-лог зафиксировал прибытие гостя со всеми метаданными\n');

    console.log('🎉 Все 7 тестов Этапа 3 (Подтверждение прибытия) успешно пройдены!');
}

runStage3Tests().catch((err) => {
    console.error('❌ Ошибка при выполнении тестов Этапа 3:', err);
    process.exit(1);
});
