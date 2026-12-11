import assert from 'assert';
import { ContractsRepo } from '../src/shared/lib/contractsRepo';
import { CheckinGuidesRepo } from '../src/shared/lib/checkinGuidesRepo';
import { AccessControlService } from '../src/shared/lib/accessControlService';
import { RentalEventLog } from '../src/shared/lib/rentalEventLog';
import type { IContract } from '../src/shared/types/contract';

async function runStage1AccessTests() {
    console.log('=== Запуск тестов Этапа 1 (Epic 8): Движок гейткипинга доступа и безопасная выдача кодов ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }
    if (!globalScope.__accessPoliciesStore) {
        globalScope.__accessPoliciesStore = new Map();
    }

    const hostUserId = 'host-user-access-stage1';
    const tenantUserId = 'tenant-user-access-stage1';
    const strangerUserId = 'stranger-user-access-stage1';
    const listingId = 'listing-access-stage1';

    // 0. Настройка памятки объекта с секретными кодами
    await CheckinGuidesRepo.upsertGuide(listingId, hostUserId, {
        addressDetails: 'Подъезд 2, этаж 5, кв. 77',
        routeDescription: '5 минут от метро Маяковская',
        intercomCode: '77K1234',
        accessType: 'smart_lock',
        keyboxCode: '9876',
        keyboxLocation: 'Сейф на перилах лестничной площадки',
        smartLockInstructions: 'Приложите QR-код к сканеру или наберите 6-значный PIN на панели',
        wifiSsid: 'HomeSharing_77',
        wifiPassword: 'SuperSecretPassword',
        houseRules: 'Не курить, соблюдать тишину после 23:00',
        emergencyContacts: [{ name: 'Андрей (Владелец)', phone: '+7 999 111-22-33' }],
    });

    console.log('✔ [0/8] Памятка объекта с секретными кодами успешно настроена');

    // -------------------------------------------------------------------------
    // Тест 1: Блокировка доступа при неподписанном договоре
    // -------------------------------------------------------------------------
    const toYmd = (daysFromNow: number) => {
        const d = new Date(Date.now() + daysFromNow * 86400_000);
        return d.toISOString().slice(0, 10);
    };

    const draftContract: IContract = {
        id: 'contract-access-unsigned',
        contractNumber: 'HS-2026-ACC-01',
        invitationId: 'inv-token-unsigned',
        listingId,
        hostUserId,
        tenantUserId,
        tenantEmail: 'tenant.access@example.com',
        status: 'pending_signatures',
        hostData: { fullName: 'Владелец Объема', phone: '+79991112233', email: 'host.access@example.com' },
        tenantData: { fullName: 'Гость Арендатор', phone: '+79994445566', email: 'tenant.access@example.com' },
        propertyData: { title: 'Студия у метро', city: 'Москва', address: 'ул. Тверская, 15' },
        startDate: toYmd(10),
        endDate: toYmd(40),
        checkInTime: '14:00',
        checkOutTime: '12:00',
        price: 50000,
        deposit: 50000,
        prepayment: 50000,
        paymentDay: 1,
        depositReturnDays: 3,
        utilitiesPolicy: 'included',
        maxGuests: 2,
        petsPolicy: 'not_allowed',
        smokingPolicy: 'strictly_forbidden',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };
    globalScope.__contractsStore.set(draftContract.id, draftContract);

    const evalUnsigned = await AccessControlService.evaluateAccess({
        contractId: draftContract.id,
        actor: { userId: tenantUserId },
    });

    assert.strictEqual(evalUnsigned.isAccessGranted, false, 'Доступ не должен быть выдан при неподписанном договоре');
    assert.strictEqual(evalUnsigned.status, 'blocked');
    assert.ok(evalUnsigned.blockers.includes('contract_not_signed'), 'Должен быть блокер contract_not_signed');
    assert.strictEqual(evalUnsigned.accessCodes, null, 'Секретные коды должны быть скрыты (null)');
    assert.strictEqual(evalUnsigned.maskedCodes?.pinCodeMasked, '••••••', 'ПИН-код должен быть маскирован');
    assert.strictEqual(evalUnsigned.maskedCodes?.keyboxCodeMasked, '••••', 'Кейбокс должен быть маскирован');
    assert.strictEqual(evalUnsigned.maskedCodes?.intercomCodeMasked, '•••*', 'Домофон должен быть маскирован');

    console.log('✔ [1/8] Неподписанный договор: доступ строго заблокирован, коды замаскированы');

    // -------------------------------------------------------------------------
    // Тест 2: Договор подписан, но время заселения ещё не наступило
    // -------------------------------------------------------------------------
    const signedFutureContract: IContract = {
        ...draftContract,
        id: 'contract-access-future',
        contractNumber: 'HS-2026-ACC-02',
        status: 'fully_signed',
        startDate: '2026-10-01',
        checkInTime: '14:00',
    };
    globalScope.__contractsStore.set(signedFutureContract.id, signedFutureContract);

    // Моделируем время: за 3 часа до заезда (2026-10-01T11:00:00.000Z)
    const targetCheckinMs = new Date('2026-10-01T14:00:00').getTime();
    const threeHoursBeforeMs = targetCheckinMs - 3 * 3600 * 1000;

    const evalFuture = await AccessControlService.evaluateAccess({
        contractId: signedFutureContract.id,
        actor: { userId: tenantUserId },
        nowOverride: threeHoursBeforeMs,
    });

    assert.strictEqual(evalFuture.isAccessGranted, false, 'Доступ не должен быть открыт до расчетного часа');
    assert.strictEqual(evalFuture.requirements.contractSigned, true, 'Договор подписан');
    assert.strictEqual(evalFuture.requirements.checkinTimeReached, false, 'Время заезда еще не наступило');
    assert.ok(evalFuture.blockers.includes('checkin_time_not_reached'), 'Должен быть блокер checkin_time_not_reached');
    assert.strictEqual(evalFuture.accessCodes, null, 'Коды доступа должны быть null');
    assert.strictEqual(evalFuture.timeWindow.timeUntilUnlockMs, 3 * 3600 * 1000, 'Таймер до открытия должен составлять 3 часа');

    console.log('✔ [2/8] Подписанный договор до расчетного часа: доступ заблокирован, таймер = 3 ч, коды скрыты');

    // -------------------------------------------------------------------------
    // Тест 3: Наступление расчетного часа заезда -> Доступ успешно открыт
    // -------------------------------------------------------------------------
    const exactCheckinMs = targetCheckinMs + 1000; // 1 секунда после 14:00

    const evalReady = await AccessControlService.evaluateAccess({
        contractId: signedFutureContract.id,
        actor: { userId: tenantUserId },
        nowOverride: exactCheckinMs,
    });

    assert.strictEqual(evalReady.isAccessGranted, true, 'Доступ должен быть открыт в расчетный час');
    assert.strictEqual(evalReady.status, 'granted');
    assert.strictEqual(evalReady.blockers.length, 0, 'Блокеров быть не должно');
    assert.strictEqual(evalReady.timeWindow.timeUntilUnlockMs, 0, 'Таймер до открытия = 0');
    assert.ok(evalReady.accessCodes, 'Объект кодов доступа должен присутствовать');
    assert.ok(evalReady.accessCodes?.pinCode && /^\d{6}$/.test(evalReady.accessCodes.pinCode), 'ПИН-код должен быть 6-значным');
    assert.ok(evalReady.accessCodes?.qrPayload?.startsWith('hs-access:'), 'QR payload должен быть сформирован');
    assert.strictEqual(evalReady.accessCodes?.intercomCode, '77K1234', 'Код домофона должен открыться');
    assert.strictEqual(evalReady.accessCodes?.keyboxCode, '9876', 'Код кейбокса должен открыться');

    console.log('✔ [3/8] Наступление расчетного часа: доступ открыт, 6-значный PIN и QR payload выданы');

    // -------------------------------------------------------------------------
    // Тест 4: Разрешение раннего заезда владельцем (Host Early Access)
    // -------------------------------------------------------------------------
    const earlyContract: IContract = {
        ...draftContract,
        id: 'contract-access-early',
        contractNumber: 'HS-2026-ACC-03',
        status: 'fully_signed',
        startDate: '2026-11-01',
        endDate: '2026-12-01',
        checkInTime: '15:00',
    };
    globalScope.__contractsStore.set(earlyContract.id, earlyContract);

    const checkinEarlyMs = new Date('2026-11-01T15:00:00').getTime();
    const fourHoursBeforeMs = checkinEarlyMs - 4 * 3600 * 1000;

    // Сначала проверяем: за 4 часа доступ закрыт
    const evalPreEarly = await AccessControlService.evaluateAccess({
        contractId: earlyContract.id,
        actor: { userId: tenantUserId },
        nowOverride: fourHoursBeforeMs,
    });
    assert.strictEqual(evalPreEarly.isAccessGranted, false);

    // Владелец нажимает «Разрешить ранний заезд»
    await AccessControlService.grantEarlyAccess({
        contractId: earlyContract.id,
        hostUserId,
        note: 'Гость приехал с чемоданами раньше, квартира готова',
    });

    // Повторная проверка гостем в то же самое время до расчетного часа
    const evalPostEarly = await AccessControlService.evaluateAccess({
        contractId: earlyContract.id,
        actor: { userId: tenantUserId },
        nowOverride: fourHoursBeforeMs,
    });

    assert.strictEqual(evalPostEarly.isAccessGranted, true, 'Доступ должен быть открыт благодаря раннему заезду');
    assert.strictEqual(evalPostEarly.requirements.earlyAccessAllowed, true, 'Флаг earlyAccessAllowed должен быть true');
    assert.ok(evalPostEarly.accessCodes?.pinCode, 'ПИН-код должен быть раскрыт');

    console.log('✔ [4/8] Разрешение раннего заезда владельцем: доступ досрочно открыт гостю');

    // -------------------------------------------------------------------------
    // Тест 5: Автоматическое истечение доступа при подтвержденном выселении / окончании найма
    // -------------------------------------------------------------------------
    const completedContract: IContract = {
        ...earlyContract,
        id: 'contract-access-completed',
        contractNumber: 'HS-2026-ACC-04',
        status: 'completed',
        checkoutData: {
            submittedAt: new Date().toISOString(),
            submittedByName: 'Гость Арендатор',
            roomsPhotos: [],
            keysReturnMethod: 'keybox',
            status: 'confirmed',
            confirmedAt: new Date().toISOString(),
        },
    };
    globalScope.__contractsStore.set(completedContract.id, completedContract);

    const evalCompleted = await AccessControlService.evaluateAccess({
        contractId: completedContract.id,
        actor: { userId: tenantUserId },
    });

    assert.strictEqual(evalCompleted.isAccessGranted, false, 'Доступ должен быть заблокирован после выселения');
    assert.strictEqual(evalCompleted.status, 'expired');
    assert.ok(evalCompleted.blockers.includes('access_expired'), 'Должен быть блокер access_expired');
    assert.strictEqual(evalCompleted.accessCodes, null, 'Коды доступа должны быть аннулированы');

    console.log('✔ [5/8] Подтвержденное выселение: статус переходит в expired, коды аннулированы');

    // -------------------------------------------------------------------------
    // Тест 6: Экстренный отзыв доступа владельцем (Revocation)
    // -------------------------------------------------------------------------
    const activeContractToRevoke: IContract = {
        ...draftContract,
        id: 'contract-access-revoking',
        contractNumber: 'HS-2026-ACC-05',
        status: 'active',
        startDate: '2026-09-01',
        endDate: '2026-10-01',
        checkInTime: '12:00',
    };
    globalScope.__contractsStore.set(activeContractToRevoke.id, activeContractToRevoke);

    // До отзыва доступ открыт
    const evalBeforeRevoke = await AccessControlService.evaluateAccess({
        contractId: activeContractToRevoke.id,
        actor: { userId: tenantUserId },
        nowOverride: new Date('2026-09-10T12:00:00').getTime(),
    });
    assert.strictEqual(evalBeforeRevoke.isAccessGranted, true);

    // Владелец отзывает доступ
    await AccessControlService.revokeAccess({
        contractId: activeContractToRevoke.id,
        actorUserId: hostUserId,
        reason: 'Нарушение правил дома, шумные вечеринки',
    });

    // После отзыва
    const evalAfterRevoke = await AccessControlService.evaluateAccess({
        contractId: activeContractToRevoke.id,
        actor: { userId: tenantUserId },
        nowOverride: new Date('2026-09-10T12:05:00').getTime(),
    });

    assert.strictEqual(evalAfterRevoke.isAccessGranted, false);
    assert.strictEqual(evalAfterRevoke.status, 'revoked');
    assert.ok(evalAfterRevoke.blockers.includes('access_revoked'));
    assert.strictEqual(evalAfterRevoke.policy?.status, 'revoked');
    assert.strictEqual(evalAfterRevoke.policy?.revokeReason, 'Нарушение правил дома, шумные вечеринки');

    console.log('✔ [6/8] Экстренный отзыв доступа: статус revoked, причина зафиксирована');

    // -------------------------------------------------------------------------
    // Тест 7: Защита от несанкционированного доступа посторонних лиц
    // -------------------------------------------------------------------------
    const evalStranger = await AccessControlService.evaluateAccess({
        contractId: signedFutureContract.id,
        actor: { userId: strangerUserId },
        nowOverride: exactCheckinMs,
    });

    assert.strictEqual(evalStranger.isAccessGranted, false, 'Посторонний пользователь не должен получить доступ');
    assert.ok(evalStranger.blockers.includes('unauthorized'), 'Должен присутствовать блокер unauthorized');
    assert.strictEqual(evalStranger.accessCodes, null, 'Коды должны быть строго скрыты');

    console.log('✔ [7/8] Авторизация: посторонний пользователь блокируется с unauthorized');

    // -------------------------------------------------------------------------
    // Тест 8: Интеграция с Checkin Hub и журнал аудита RentalEventLog
    // -------------------------------------------------------------------------
    const hubData = await CheckinGuidesRepo.getCheckinHubData(signedFutureContract.id, {
        userId: tenantUserId,
    });

    assert.ok(hubData.accessEvaluation, 'CheckinHubData должен содержать accessEvaluation');
    assert.strictEqual(hubData.contractSigned, true);

    const { items: auditEvents } = await RentalEventLog.list({
        aggregateType: 'access',
        limit: 100,
    });

    assert.ok(auditEvents.length >= 3, 'В аудит-логе должны быть зафиксированы события доступа');
    const eventTypes = auditEvents.map((e) => e.event_type);
    assert.ok(eventTypes.includes('access.granted'), 'Должно быть событие access.granted');
    assert.ok(eventTypes.includes('access.early_granted'), 'Должно быть событие access.early_granted');
    assert.ok(eventTypes.includes('access.revoked'), 'Должно быть событие access.revoked');

    console.log('✔ [8/8] Интеграция с Checkin Hub и аудит-события в RentalEventLog подтверждены');

    console.log('\n=============================================================');
    console.log(' ВСЕ 8 ТЕСТОВ ЭТАПА 1 EPIC 8 УСПЕШНО ПРОЙДЕНЫ! (100% PASS)');
    console.log('=============================================================\n');
}

runStage1AccessTests().catch((err) => {
    console.error('❌ Ошибка при выполнении тестов Этапа 1 (Epic 8):', err);
    process.exit(1);
});
