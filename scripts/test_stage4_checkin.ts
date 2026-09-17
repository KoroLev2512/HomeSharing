import assert from 'assert';
import { ContractsRepo } from '../src/shared/lib/contractsRepo';
import { RentalEventLog } from '../src/shared/lib/rentalEventLog';
import type { IContract } from '../src/shared/types/contract';

async function runStage4Tests() {
    console.log('=== Запуск тестов Этапа 4 (Epic 7): Фотофиксация состояния объекта при заезде (Move-in Inspection) ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }

    const testHostId = 'host-user-stage4-test';
    const testTenantId = 'tenant-user-stage4-test';
    const strangerId = 'stranger-user-stage4-test';
    const testListingId = 'listing-stage4-checkin-test';

    const baseContract: IContract = {
        id: 'contract-stage4-test-1',
        contractNumber: 'HS-2026-74001',
        invitationId: 'inv-stage4-token-1',
        listingId: testListingId,
        hostUserId: testHostId,
        tenantUserId: testTenantId,
        tenantEmail: 'tenant.stage4@example.com',
        status: 'fully_signed',
        hostData: {
            fullName: 'Орлов Дмитрий Сергеевич',
            phone: '+7 999 111-22-33',
            email: 'host.stage4@example.com',
        },
        tenantData: {
            fullName: 'Морозова Анна Николаевна',
            phone: '+7 999 222-33-44',
            email: 'tenant.stage4@example.com',
        },
        propertyData: {
            title: 'Видовая квартира на набережной',
            city: 'Москва',
            address: 'Котельническая наб., д. 1/15, кв. 88',
        },
        startDate: '2026-01-01',
        endDate: '2027-01-01',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        price: 120000,
        deposit: 120000,
        prepayment: 120000,
        paymentDay: 1,
        depositReturnDays: 3,
        utilitiesPolicy: 'meters',
        maxGuests: 2,
        petsPolicy: 'allowed',
        smokingPolicy: 'strictly_forbidden',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        arrivalData: {
            arrivedAt: new Date().toISOString(),
            arrivedByUserId: testTenantId,
            arrivedByName: 'Морозова Анна Николаевна',
            coordinates: { latitude: 55.7471, longitude: 37.6428, accuracy: 10 },
            note: 'Нахожусь в квартире, начинаю осмотр',
        },
    };

    // Тест 1: Успешное сохранение акта фотоосмотра нанимателем
    console.log('Тест 1: Успешное сохранение акта фотоосмотра нанимателем (комнаты, счетчики, дефекты)...');
    const contract1 = { ...baseContract, id: 'contract-stage4-1' };
    globalScope.__contractsStore.set(contract1.id, contract1);

    const updated1 = await ContractsRepo.saveInspection(
        contract1.id,
        { userId: testTenantId, email: contract1.tenantEmail },
        {
            roomsPhotos: [
                { room: 'Прихожая', photoUrls: ['http://storage.local/hallway1.jpg', 'http://storage.local/hallway2.jpg'] },
                { room: 'Кухня', photoUrls: ['http://storage.local/kitchen1.jpg'] },
                { room: 'Гостиная / Спальня', photoUrls: ['http://storage.local/living1.jpg', 'http://storage.local/living2.jpg'] },
                { room: 'Санузел', photoUrls: ['http://storage.local/bath1.jpg'] },
            ],
            metersData: {
                electricity: '15842.3',
                waterCold: '312.4',
                waterHot: '145.8',
                photoUrls: ['http://storage.local/meters1.jpg'],
            },
            defects: [
                {
                    title: 'Мелкая царапина на ламинате',
                    description: 'У входа на кухню, длина около 5 см',
                    severity: 'minor',
                    photoUrls: ['http://storage.local/defect1.jpg'],
                },
            ],
            generalComment: 'Квартира чистая, техника исправна, ключи на месте.',
        },
    );

    assert.ok(updated1.inspectionData, 'inspectionData должна присутствовать в договоре');
    assert.strictEqual(updated1.inspectionData.status, 'completed');
    assert.strictEqual(updated1.inspectionData.inspectedByName, 'Морозова Анна Николаевна');
    assert.strictEqual(updated1.inspectionData.roomsPhotos.length, 4, 'Должно быть 4 комнаты');
    assert.strictEqual(updated1.inspectionData.metersData?.electricity, '15842.3');
    assert.strictEqual(updated1.inspectionData.defects?.length, 1, 'Должен быть зафиксирован 1 дефект');
    assert.strictEqual(updated1.inspectionData.defects?.[0].severity, 'minor');
    assert.strictEqual(updated1.inspectionData.generalComment, 'Квартира чистая, техника исправна, ключи на месте.');
    console.log('✓ Акт фотофиксации успешно сформирован и сохранён\n');

    // Тест 2: Запрет фотофиксации без предварительного подтверждения прибытия (arrivalData === null)
    console.log('Тест 2: Запрет фотофиксации без предварительного подтверждения прибытия на объект...');
    const contractNoArrival = {
        ...baseContract,
        id: 'contract-stage4-no-arrival',
        arrivalData: null,
    };
    globalScope.__contractsStore.set(contractNoArrival.id, contractNoArrival);

    let noArrivalError: Error | null = null;
    try {
        await ContractsRepo.saveInspection(
            contractNoArrival.id,
            { userId: testTenantId },
            { roomsPhotos: [{ room: 'Кухня', photoUrls: ['http://storage.local/k.jpg'] }] },
        );
    } catch (err) {
        noArrivalError = err as Error;
    }
    assert.ok(noArrivalError, 'Должна быть ошибка при попытке осмотра без прибытия');
    assert.ok(
        noArrivalError.message.includes('подтвердить прибытие'),
        `Неожиданное сообщение об ошибке: ${noArrivalError.message}`,
    );
    console.log('✓ Защита: фотофиксация без подтвержденного прибытия заблокирована\n');

    // Тест 3: Запрет фотофиксации для неподписанного договора
    console.log('Тест 3: Запрет фотофиксации для неподписанного договора (pending_signatures)...');
    const contractUnsigned = {
        ...baseContract,
        id: 'contract-stage4-unsigned',
        status: 'pending_signatures' as const,
    };
    globalScope.__contractsStore.set(contractUnsigned.id, contractUnsigned);

    let unsignedError: Error | null = null;
    try {
        await ContractsRepo.saveInspection(
            contractUnsigned.id,
            { userId: testTenantId },
            { roomsPhotos: [{ room: 'Кухня', photoUrls: ['http://storage.local/k.jpg'] }] },
        );
    } catch (err) {
        unsignedError = err as Error;
    }
    assert.ok(unsignedError, 'Должна быть ошибка для неподписанного договора');
    assert.ok(
        unsignedError.message.includes('подписанного договора'),
        `Неожиданное сообщение: ${unsignedError.message}`,
    );
    console.log('✓ Защита: неподписанный договор не допускает фиксации осмотра\n');

    // Тест 4: Запрет сохранения фотоосмотра посторонним лицом
    console.log('Тест 4: Запрет сохранения фотоосмотра посторонним лицом...');
    let strangerError: Error | null = null;
    try {
        await ContractsRepo.saveInspection(
            contract1.id,
            { userId: strangerId, email: 'stranger@example.com' },
            { roomsPhotos: [{ room: 'Кухня', photoUrls: ['http://storage.local/k.jpg'] }] },
        );
    } catch (err) {
        strangerError = err as Error;
    }
    assert.ok(strangerError, 'Постороннее лицо должно получить отказ');
    assert.ok(
        strangerError.message.includes('нет доступа'),
        `Неожиданное сообщение: ${strangerError.message}`,
    );
    console.log('✓ Доступ постороннего лица заблокирован\n');

    // Тест 5: Успешное сохранение фотоосмотра гостем по токену приглашения
    console.log('Тест 5: Успешное сохранение фотоосмотра гостем по персональному токену приглашения...');
    const contractByToken = {
        ...baseContract,
        id: 'contract-stage4-token',
        invitationId: 'token-guest-stage4-xyz',
    };
    globalScope.__contractsStore.set(contractByToken.id, contractByToken);

    const tokenInspection = await ContractsRepo.saveInspection(
        contractByToken.id,
        { token: 'token-guest-stage4-xyz' },
        {
            roomsPhotos: [{ room: 'Студия', photoUrls: ['http://storage.local/studio.jpg'] }],
            generalComment: 'Осмотр по токену успешно выполнен',
        },
    );

    assert.ok(tokenInspection.inspectionData, 'inspectionData должна быть заполнена по токену');
    assert.strictEqual(tokenInspection.inspectionData.generalComment, 'Осмотр по токену успешно выполнен');
    console.log('✓ Гость по защищенному токену успешно зафиксировал акт осмотра\n');

    // Тест 6: Валидация: запрет отправки пустого акта без единой фотографии
    console.log('Тест 6: Валидация обязательного наличия фотографий при завершении осмотра...');
    let emptyPhotosError: Error | null = null;
    try {
        await ContractsRepo.saveInspection(
            contract1.id,
            { userId: testTenantId },
            {
                roomsPhotos: [{ room: 'Прихожая', photoUrls: [] }],
                defects: [],
                generalComment: 'Забыл сделать фото',
            },
        );
    } catch (err) {
        emptyPhotosError = err as Error;
    }
    assert.ok(emptyPhotosError, 'Должна быть ошибка при отсутствии фотоматериалов');
    assert.ok(
        emptyPhotosError.message.includes('хотя бы одну фотографию'),
        `Неожиданное сообщение: ${emptyPhotosError.message}`,
    );
    console.log('✓ Валидация наличия фотоматериалов работает штатно\n');

    // Тест 7: Фиксация события checkin.inspection_completed в аудит-логе RentalEventLog
    console.log('Тест 7: Фиксация события checkin.inspection_completed в аудит-логе RentalEventLog...');
    const events = await RentalEventLog.getByAggregate('contract', contract1.id);
    const inspectionEvent = events.find((e) => e.event_type === 'checkin.inspection_completed');

    assert.ok(inspectionEvent, 'В RentalEventLog должно присутствовать событие checkin.inspection_completed');
    assert.strictEqual(inspectionEvent.aggregate_id, contract1.id);
    assert.strictEqual((inspectionEvent.payload as any)?.contractNumber, 'HS-2026-74001');
    assert.strictEqual((inspectionEvent.payload as any)?.roomsCount, 4);
    assert.strictEqual((inspectionEvent.payload as any)?.defectsCount, 1);
    assert.ok((inspectionEvent.payload as any)?.photosCount >= 6);
    console.log('✓ Аудит-лог зафиксировал факт завершения фотофиксации со всеми метаданными\n');

    console.log('🎉 Все 7 тестов Этапа 4 (Фотофиксация состояния объекта) успешно пройдены!');
}

runStage4Tests().catch((err) => {
    console.error('❌ Ошибка при выполнении тестов Этапа 4:', err);
    process.exit(1);
});
