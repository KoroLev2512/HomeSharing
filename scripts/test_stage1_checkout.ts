import assert from 'assert';
import { ContractsRepo } from '../src/shared/lib/contractsRepo';
import { RentalEventLog } from '../src/shared/lib/rentalEventLog';
import type { IContract } from '../src/shared/types/contract';

async function runStage1CheckoutTests() {
    console.log('=== Запуск тестов Этапа 1 (Epic 10): Отчет о выселении гостем (Guest Checkout Report) ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }

    const testHostId = 'host-user-checkout-stage1';
    const testTenantId = 'tenant-user-checkout-stage1';
    const strangerId = 'stranger-user-checkout-stage1';
    const testListingId = 'listing-checkout-stage1';

    const baseContract: IContract = {
        id: 'contract-checkout-stage1-base',
        contractNumber: 'HS-2026-91001',
        invitationId: 'inv-checkout-token-1',
        listingId: testListingId,
        hostUserId: testHostId,
        tenantUserId: testTenantId,
        tenantEmail: 'tenant.checkout@example.com',
        status: 'active',
        hostData: {
            fullName: 'Соколов Андрей Викторович',
            phone: '+7 999 111-22-33',
            email: 'host.checkout@example.com',
        },
        tenantData: {
            fullName: 'Кузнецов Игорь Павлович',
            phone: '+7 999 444-55-66',
            email: 'tenant.checkout@example.com',
        },
        propertyData: {
            title: 'Апартаменты на Тверской',
            city: 'Москва',
            address: 'ул. Тверская, д. 12, кв. 34',
        },
        startDate: '2026-01-01',
        endDate: '2026-09-01',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        price: 85000,
        deposit: 85000,
        prepayment: 85000,
        paymentDay: 1,
        depositReturnDays: 3,
        utilitiesPolicy: 'meters',
        maxGuests: 2,
        petsPolicy: 'not_allowed',
        smokingPolicy: 'strictly_forbidden',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        arrivalData: {
            arrivedAt: '2026-01-01T14:30:00.000Z',
            arrivedByUserId: testTenantId,
            arrivedByName: 'Кузнецов Игорь Павлович',
        },
    };

    // Тест 1: Успешная подача отчета о выселении авторизованным нанимателем
    console.log('Тест 1: Успешная подача отчета о выселении авторизованным нанимателем...');
    const contract1 = { ...baseContract, id: 'contract-checkout-1' };
    globalScope.__contractsStore.set(contract1.id, contract1);

    const updated1 = await ContractsRepo.submitCheckoutReport(
        contract1.id,
        { userId: testTenantId, email: contract1.tenantEmail },
        {
            roomsPhotos: [
                { room: 'Прихожая', photoUrls: ['http://storage.local/co_hallway1.jpg'] },
                { room: 'Кухня', photoUrls: ['http://storage.local/co_kitchen1.jpg'] },
                { room: 'Гостиная / Спальня', photoUrls: ['http://storage.local/co_living1.jpg'] },
                { room: 'Санузел', photoUrls: ['http://storage.local/co_bath1.jpg'] },
            ],
            metersData: {
                electricity: '15400',
                waterCold: '142.8',
                waterHot: '91.2',
                photoUrls: ['http://storage.local/co_meters.jpg'],
            },
            keysReturnMethod: 'keybox',
            keysReturnNote: 'Код кейбокса сбит на 0000',
            guestComment: 'Спасибо, всё было отлично!',
        },
    );

    assert(updated1.checkoutData, 'checkoutData должно быть заполнено');
    assert.strictEqual(updated1.checkoutData.status, 'submitted');
    assert.strictEqual(updated1.checkoutData.keysReturnMethod, 'keybox');
    assert.strictEqual(updated1.checkoutData.keysReturnNote, 'Код кейбокса сбит на 0000');
    assert.strictEqual(updated1.checkoutData.roomsPhotos.length, 4);
    assert.strictEqual(updated1.checkoutData.metersData?.electricity, '15400');
    assert.strictEqual(updated1.checkoutData.guestComment, 'Спасибо, всё было отлично!');
    console.log('✓ Отчет успешно принят и сохранен в договоре\n');

    // Тест 2: Подача отчета гостем по пригласительному токену (без предварительной авторизации)
    console.log('Тест 2: Подача отчета гостем по персональному токену...');
    const contract2 = { ...baseContract, id: 'contract-checkout-2', invitationId: 'token-checkout-guest-xyz' };
    globalScope.__contractsStore.set(contract2.id, contract2);

    const updated2 = await ContractsRepo.submitCheckoutReport(
        contract2.id,
        { token: 'token-checkout-guest-xyz' },
        {
            roomsPhotos: [
                { room: 'Комната', photoUrls: ['http://storage.local/co_guest_room.jpg'] },
            ],
            keysReturnMethod: 'left_inside',
            keysReturnNote: 'Ключи на тумбочке в прихожей, замок захлопнут',
        },
    );

    assert(updated2.checkoutData, 'Отчет по токену должен быть сохранен');
    assert.strictEqual(updated2.checkoutData.keysReturnMethod, 'left_inside');
    console.log('✓ Доступ по токену работает штатно\n');

    // Тест 3: Отклонение запроса от постороннего пользователя
    console.log('Тест 3: Проверка защиты доступа — отклонение постороннего пользователя...');
    let strangerBlocked = false;
    try {
        await ContractsRepo.submitCheckoutReport(
            contract1.id,
            { userId: strangerId, email: 'stranger@example.com' },
            {
                roomsPhotos: [{ room: 'Комната', photoUrls: ['http://storage.local/photo.jpg'] }],
                keysReturnMethod: 'concierge',
            },
        );
    } catch (err: any) {
        strangerBlocked = true;
        assert(err.message.includes('нет доступа'), `Ожидалась ошибка доступа, получено: ${err.message}`);
    }
    assert(strangerBlocked, 'Посторонний пользователь должен быть заблокирован');
    console.log('✓ Защита доступа для неавторизованных лиц работает\n');

    // Тест 4: Отклонение выселения, если статус договора недопустим (например, cancelled)
    console.log('Тест 4: Проверка статуса — отклонение для отмененного/чернового договора...');
    const contract4 = { ...baseContract, id: 'contract-checkout-4', status: 'cancelled' as const };
    globalScope.__contractsStore.set(contract4.id, contract4);

    let invalidStatusBlocked = false;
    try {
        await ContractsRepo.submitCheckoutReport(
            contract4.id,
            { userId: testTenantId, email: contract4.tenantEmail },
            {
                roomsPhotos: [{ room: 'Комната', photoUrls: ['http://storage.local/photo.jpg'] }],
                keysReturnMethod: 'in_person',
            },
        );
    } catch (err: any) {
        invalidStatusBlocked = true;
        assert(err.message.includes('действующего договора'), `Ожидалась ошибка статуса: ${err.message}`);
    }
    assert(invalidStatusBlocked, 'Для отмененного договора выселение должно быть заблокировано');
    console.log('✓ Проверка статуса договора работает корректно\n');

    // Тест 5: Валидация фото — ошибка, если фото отсутствуют (0 фотографий)
    console.log('Тест 5: Валидация фотоматериалов — обязательность хотя бы одного фото...');
    const contract5 = { ...baseContract, id: 'contract-checkout-5' };
    globalScope.__contractsStore.set(contract5.id, contract5);

    let noPhotosBlocked = false;
    try {
        await ContractsRepo.submitCheckoutReport(
            contract5.id,
            { userId: testTenantId, email: contract5.tenantEmail },
            {
                roomsPhotos: [{ room: 'Комната', photoUrls: [] }],
                metersData: { electricity: '100', photoUrls: [] },
                keysReturnMethod: 'keybox',
            },
        );
    } catch (err: any) {
        noPhotosBlocked = true;
        assert(err.message.includes('хотя бы одну фотографию'), `Ожидалась ошибка отсутствия фото: ${err.message}`);
    }
    assert(noPhotosBlocked, 'Отчет без фотографий должен быть отклонен');
    console.log('✓ Валидация обязательности фото работает корректно\n');

    // Тест 6: Валидация способа возврата ключей — отклонение некорректного значения
    console.log('Тест 6: Валидация способа возврата ключей...');
    let invalidKeyMethodBlocked = false;
    try {
        await ContractsRepo.submitCheckoutReport(
            contract5.id,
            { userId: testTenantId, email: contract5.tenantEmail },
            {
                roomsPhotos: [{ room: 'Комната', photoUrls: ['http://storage.local/test.jpg'] }],
                keysReturnMethod: 'thrown_out_window' as any,
            },
        );
    } catch (err: any) {
        invalidKeyMethodBlocked = true;
        assert(err.message.includes('способ возврата ключей'), `Ожидалась ошибка валидации ключей: ${err.message}`);
    }
    assert(invalidKeyMethodBlocked, 'Некорректный способ возврата ключей должен быть отклонен');
    console.log('✓ Валидация способа передачи ключей работает корректно\n');

    // Тест 7: Блокировка изменения, если отчет уже подтвержден владельцем
    console.log('Тест 7: Защита от изменений после подтверждения отчета арендодателем...');
    const contract7 = {
        ...baseContract,
        id: 'contract-checkout-7',
        checkoutData: {
            submittedAt: '2026-09-17T12:00:00.000Z',
            submittedByName: 'Кузнецов Игорь',
            roomsPhotos: [{ room: 'Прихожая', photoUrls: ['http://storage.local/photo.jpg'] }],
            keysReturnMethod: 'keybox' as const,
            status: 'confirmed' as const,
            confirmedAt: '2026-09-17T13:00:00.000Z',
        },
    };
    globalScope.__contractsStore.set(contract7.id, contract7);

    let confirmedLocked = false;
    try {
        await ContractsRepo.submitCheckoutReport(
            contract7.id,
            { userId: testTenantId, email: contract7.tenantEmail },
            {
                roomsPhotos: [{ room: 'Прихожая', photoUrls: ['http://storage.local/new_photo.jpg'] }],
                keysReturnMethod: 'left_inside',
            },
        );
    } catch (err: any) {
        confirmedLocked = true;
        assert(err.message.includes('уже подтвержден'), `Ожидалась ошибка подтвержденного отчета: ${err.message}`);
    }
    assert(confirmedLocked, 'Подтвержденный отчет не должен перезаписываться');
    console.log('✓ Защита подтвержденного отчета работает корректно\n');

    // Тест 8: Проверка аудит-события в RentalEventLog
    console.log('Тест 8: Аудит-событие в RentalEventLog...');
    const events = await RentalEventLog.getByAggregate('checkout', contract1.id);
    const submitEvent = events.find((e) => e.event_type === 'checkout.report_submitted');
    assert(submitEvent, 'Событие checkout.report_submitted должно быть в журнале');
    assert.strictEqual((submitEvent.payload as any)?.contractNumber, contract1.contractNumber);
    assert.strictEqual((submitEvent.payload as any)?.keysReturnMethod, 'keybox');
    console.log('✓ Аудит-логирование зафиксировано в RentalEventLog\n');

    console.log('=== Все тесты Этапа 1 (Epic 10) успешно пройдены! (8/8) ===');
}

runStage1CheckoutTests().catch((err) => {
    console.error('❌ Ошибка при выполнении тестов Этапа 1:', err);
    process.exit(1);
});
