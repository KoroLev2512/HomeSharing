import assert from 'assert';
import { CheckinGuidesRepo } from '../src/shared/lib/checkinGuidesRepo';
import type { ICheckinGuideInput } from '../src/shared/types/checkin';
import type { IContract } from '../src/shared/types/contract';

async function runStage2Tests() {
    console.log('=== Запуск тестов Этапа 2 (Epic 7): Просмотр инструкций гостем (Guest Check-in Hub & Timing Access) ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }

    const testHostId = 'host-user-stage2-test';
    const testTenantId = 'tenant-user-stage2-test';
    const strangerId = 'stranger-user-stage2-test';
    const testListingId = 'listing-stage2-checkin-test';

    // Подготовим инструкции по объекту в CheckinGuidesRepo
    const guideInput: ICheckinGuideInput = {
        addressDetails: 'Подъезд 1, этаж 3, кв. 15',
        routeDescription: 'От метро Тверская 3 минуты пешком, вход в арку',
        parkingInfo: 'Парковка во дворе под шлагбаумом, звонить консьержу',
        intercomCode: '*1515#',
        accessType: 'keybox',
        keyboxCode: '7733',
        keyboxLocation: 'На стене справа от входной двери',
        wifiSsid: 'Tverskaya_Residence_5G',
        wifiPassword: 'MoscowCentral2026',
        houseRules: 'Без шума после 23:00, курение запрещено',
        appliancesGuide: 'Бойлер работает постоянно, индукционная плита включается долгим нажатием',
        wasteDisposal: 'Контейнеры во дворе',
        emergencyContacts: [
            { name: 'Дмитрий (Владелец)', phone: '+7 (999) 555-44-33', role: 'Арендодатель' },
        ],
    };
    await CheckinGuidesRepo.upsertGuide(testListingId, testHostId, guideInput);

    const baseContract: IContract = {
        id: 'contract-stage2-test-1',
        contractNumber: 'HS-2026-72001',
        invitationId: 'inv-stage2-1',
        listingId: testListingId,
        hostUserId: testHostId,
        tenantUserId: testTenantId,
        tenantEmail: 'tenant.stage2@example.com',
        status: 'pending_signatures',
        hostData: {
            fullName: 'Смирнов Андрей Васильевич',
            phone: '+7 999 777-66-55',
            email: 'host.stage2@example.com',
        },
        tenantData: {
            fullName: 'Кузнецов Игорь Олегович',
            phone: '+7 999 888-22-11',
            email: 'tenant.stage2@example.com',
        },
        propertyData: {
            title: 'Апартаменты на Тверской',
            city: 'Москва',
            address: 'ул. Тверская, д. 15',
        },
        startDate: '2026-10-15',
        endDate: '2027-04-15',
        checkInTime: '14:00',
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

    // Тест 1: Защита: запрет выдачи инструкций заселения для неподписанного договора
    console.log('Тест 1: Защита: проверка запрета доступа для неподписанного договора (pending_signatures)...');
    const contractUnsigned = { ...baseContract, id: 'contract-stage2-unsigned', status: 'pending_signatures' as const };
    globalScope.__contractsStore.set(contractUnsigned.id, contractUnsigned);

    const hubUnsigned = await CheckinGuidesRepo.getCheckinHubData(contractUnsigned.id, {
        userId: testTenantId,
        email: 'tenant.stage2@example.com',
    });

    assert.strictEqual(hubUnsigned.contractSigned, false, 'contractSigned должен быть false');
    assert.ok(hubUnsigned.reason?.includes('не подписан'), 'Должна быть причина отсутствия подписи');
    console.log('✓ Доступ к заселению для неподписанного договора корректно заблокирован\n');

    // Тест 2: Сокрытие секретных кодов до наступления расчетного часа (заезд в будущем)
    console.log('Тест 2: Сокрытие секретных кодов до наступления расчетного часа заезда (будущая дата)...');
    const futureDate = '2029-05-15'; // Заведомо в будущем
    const contractFuture = {
        ...baseContract,
        id: 'contract-stage2-future',
        status: 'fully_signed' as const,
        startDate: futureDate,
        checkInTime: '14:00',
    };
    globalScope.__contractsStore.set(contractFuture.id, contractFuture);

    const hubFuture = await CheckinGuidesRepo.getCheckinHubData(contractFuture.id, {
        userId: testTenantId,
        email: 'tenant.stage2@example.com',
    });

    assert.strictEqual(hubFuture.contractSigned, true, 'contractSigned должен быть true');
    assert.strictEqual(hubFuture.isCheckinTimeReached, false, 'Время заезда еще не наступило');
    assert.ok(hubFuture.guide, 'Памятка должна быть возвращена');
    assert.strictEqual(hubFuture.guide?.secretsUnlocked, false, 'secretsUnlocked должен быть false');
    assert.strictEqual(hubFuture.guide?.intercomCode, null, 'Код домофона должен быть скрыт (null)');
    assert.strictEqual(hubFuture.guide?.keyboxCode, null, 'Код сейфа должен быть скрыт (null)');
    assert.strictEqual(hubFuture.guide?.keyboxLocation, null, 'Локация сейфа должна быть скрыта (null)');
    // Но публичные данные открыты:
    assert.strictEqual(hubFuture.guide?.wifiSsid, 'Tverskaya_Residence_5G', 'Wi-Fi SSID должен быть открыт');
    assert.strictEqual(hubFuture.guide?.routeDescription, guideInput.routeDescription, 'Маршрут открыт');
    console.log('✓ Секретные коды домофона и сейфа надежно скрыты до расчетного часа заезда\n');

    // Тест 3: Автоматическое открытие секретных кодов после наступления расчетного часа заезда
    console.log('Тест 3: Автоматическое открытие секретных кодов после наступления расчетного часа (прошедшая дата)...');
    const pastDate = '2020-01-01'; // Заведомо в прошлом
    const contractPast = {
        ...baseContract,
        id: 'contract-stage2-past',
        status: 'fully_signed' as const,
        startDate: pastDate,
        checkInTime: '12:00',
    };
    globalScope.__contractsStore.set(contractPast.id, contractPast);

    const hubPast = await CheckinGuidesRepo.getCheckinHubData(contractPast.id, {
        userId: testTenantId,
        email: 'tenant.stage2@example.com',
    });

    assert.strictEqual(hubPast.contractSigned, true, 'contractSigned должен быть true');
    assert.strictEqual(hubPast.isCheckinTimeReached, true, 'Время заезда наступило');
    assert.strictEqual(hubPast.guide?.secretsUnlocked, true, 'secretsUnlocked должен быть true');
    assert.strictEqual(hubPast.guide?.intercomCode, '*1515#', 'Код домофона должен быть полностью открыт');
    assert.strictEqual(hubPast.guide?.keyboxCode, '7733', 'Код сейфа должен быть полностью открыт');
    assert.strictEqual(hubPast.guide?.keyboxLocation, guideInput.keyboxLocation, 'Локация сейфа открыта');
    console.log('✓ В расчетный час заезда все коды доступа и инструкции автоматически открыты\n');

    // Тест 4: Пресечение несанкционированного доступа постороннего пользователя
    console.log('Тест 4: Пресечение несанкционированного доступа постороннего лица...');
    let accessBlocked = false;
    try {
        await CheckinGuidesRepo.getCheckinHubData(contractPast.id, {
            userId: strangerId,
            email: 'stranger@example.com',
        });
    } catch (err: any) {
        if (err.message.includes('нет доступа')) {
            accessBlocked = true;
        }
    }
    assert.ok(accessBlocked, 'Посторонний пользователь должен быть заблокирован');
    console.log('✓ Защита от несанкционированного просмотра отработала штатно\n');

    // Тест 5: Доступ гостя без авторизации по токену приглашения (guest invitation token)
    console.log('Тест 5: Доступ гостя по токену приглашения (token)...');
    const guestToken = 'token-stage2-guest-invite-999';
    contractPast.invitationId = guestToken;
    globalScope.__contractsStore.set(contractPast.id, contractPast);

    const hubByToken = await CheckinGuidesRepo.getCheckinHubData(contractPast.id, {
        token: guestToken,
    });
    assert.strictEqual(hubByToken.contractSigned, true, 'Гость по токену успешно идентифицирован');
    assert.strictEqual(hubByToken.isCheckinTimeReached, true);
    assert.strictEqual(hubByToken.guide?.intercomCode, '*1515#');
    console.log('✓ Гость без авторизации успешно получил доступ по ссылке с токеном\n');

    // Тест 6: Проверка структуры данных центра онлайн-заселения
    console.log('Тест 6: Проверка полноты реквизитов и временных меток (checkInDateTime, serverTime)...');
    assert.ok(hubPast.checkInDateTime, 'Должна быть возвращена метка даты/времени заезда');
    assert.ok(hubPast.serverTime, 'Должно быть возвращено эталонное серверное время');
    assert.ok(hubPast.contract?.propertyData?.title, 'Данные объекта должны присутствовать');
    console.log('✓ Структура данных центра онлайн-заселения полностью валидна\n');

    console.log('=== Все проверки Этапа 2 («Просмотр инструкций гостем») УСПЕШНО ПРОЙДЕНЫ! ===');
}

runStage2Tests().catch((err) => {
    console.error('Ошибка выполнения тестов Этапа 2:', err);
    process.exit(1);
});
