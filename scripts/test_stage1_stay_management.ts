import assert from 'assert';
import { ContractsRepo } from '../src/shared/lib/contractsRepo';
import { CheckinGuidesRepo } from '../src/shared/lib/checkinGuidesRepo';
import { StayManagementService, calculateStayProgress } from '../src/shared/lib/stayManagementService';
import { RentalEventLog } from '../src/shared/lib/rentalEventLog';
import type { IContract } from '../src/shared/types/contract';

async function runStage1StayManagementTests() {
    console.log('=== Запуск тестов Этапа 1 (Epic 9): Управление проживанием и мониторинг гостей ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }
    if (!globalScope.__accessPoliciesStore) {
        globalScope.__accessPoliciesStore = new Map();
    }

    const hostUserId = 'host-user-stay-stage1';
    const tenantUserId = 'tenant-user-stay-stage1';
    const strangerUserId = 'stranger-user-stay-stage1';
    const listingId = 'listing-stay-stage1';

    // 0. Настройка памятки объекта
    await CheckinGuidesRepo.upsertGuide(listingId, hostUserId, {
        addressDetails: 'Подъезд 1, этаж 3, кв. 14',
        routeDescription: '3 минуты от метро Маяковская',
        intercomCode: '14K5678',
        accessType: 'smart_lock',
        keyboxCode: '3456',
        smartLockInstructions: 'Введите 6-значный PIN на замке двери',
        wifiSsid: 'HomeSharing_Lounge_14',
        wifiPassword: 'UltraSecureStayPass2026',
        houseRules: 'Режим тишины с 22:00 до 08:00. Курение строго запрещено.',
        appliancesGuide: 'Бойлер в ванной: переключатель справа. Плита: индукционная, сенсорная кнопка Lock для разблокировки.',
        wasteDisposal: 'Мусорные баки во дворе за шлагбаумом. Раздельный сбор пластика и бумаги.',
        parkingInfo: 'Парковочное место №14 во дворе, пульт от шлагбаума лежит в прихожей.',
        emergencyContacts: [
            { name: 'Сергей (Владелец)', phone: '+7 999 111-22-33', role: 'Арендодатель' },
            { name: 'Диспетчерская УК', phone: '+7 495 555-01-02', role: 'Аварийная служба' },
        ],
    });

    console.log('✔ [0/8] Памятка объекта с Wi-Fi, техникой и правилами успешно сохранена');

    // -------------------------------------------------------------------------
    // Тест 1: Получение полной информации о проживании гостем
    // -------------------------------------------------------------------------
    const activeContract: IContract = {
        id: 'contract-stay-stage1-living',
        contractNumber: 'HS-2026-STAY-01',
        invitationId: 'inv-stay-token-1',
        listingId,
        hostUserId,
        tenantUserId,
        tenantEmail: 'tenant.stay@example.com',
        status: 'active',
        hostData: { fullName: 'Сергей Николаевич', phone: '+7 999 111-22-33', email: 'host.stay@example.com' },
        tenantData: { fullName: 'Елена Смирнова', phone: '+7 999 777-88-99', email: 'tenant.stay@example.com' },
        propertyData: { title: 'Дизайнерская студия на Тверской', city: 'Москва', address: 'ул. Тверская, 12' },
        startDate: '2026-09-01',
        endDate: '2026-10-01',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        price: 90000,
        deposit: 90000,
        prepayment: 90000,
        paymentDay: 1,
        depositReturnDays: 3,
        utilitiesPolicy: 'included',
        maxGuests: 2,
        petsPolicy: 'not_allowed',
        smokingPolicy: 'strictly_forbidden',
        arrivalData: {
            arrivedAt: '2026-09-01T15:30:00.000Z',
            arrivedByUserId: tenantUserId,
        },
        inspectionData: {
            inspectedAt: '2026-09-01T16:00:00.000Z',
            inspectedByName: 'Елена Смирнова',
            roomsPhotos: [],
            status: 'completed',
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };
    globalScope.__contractsStore.set(activeContract.id, activeContract);

    const nowLivingMs = new Date('2026-09-10T14:00:00').getTime(); // День 10 из 30
    const stayDetails = await StayManagementService.getStayDetails(
        activeContract.id,
        { userId: tenantUserId },
        nowLivingMs
    );

    assert.strictEqual(stayDetails.contractId, activeContract.id);
    assert.strictEqual(stayDetails.guide?.wifiSsid, 'HomeSharing_Lounge_14');
    assert.strictEqual(stayDetails.guide?.wifiPassword, 'UltraSecureStayPass2026');
    assert.ok(stayDetails.guide?.appliancesGuide?.includes('Бойлер'), 'Инструкция по бойлеру должна быть отдана');
    assert.ok(stayDetails.guide?.parkingInfo?.includes('Парковочное место'), 'Информация о парковке должна присутствовать');
    assert.strictEqual(stayDetails.guide?.emergencyContacts.length, 2);
    assert.strictEqual(stayDetails.host.phone, '+7 999 111-22-33');

    console.log('✔ [1/8] Информация о проживании: Wi-Fi, бытовая техника, правила и контакты успешно выданы гостю');

    // -------------------------------------------------------------------------
    // Тест 2: Расчет прогресса проживания и дней
    // -------------------------------------------------------------------------
    const progress = stayDetails.progress;
    assert.strictEqual(progress.totalDays, 30, 'Общий срок найма = 30 дней');
    assert.strictEqual(progress.daysElapsed, 10, 'Прошло 10 дней проживания');
    assert.strictEqual(progress.daysRemaining, 20, 'Осталось 20 дней проживания');
    assert.ok(progress.percentComplete >= 30 && progress.percentComplete <= 35, 'Процент завершения ~30-35%');
    assert.strictEqual(progress.currentStage, 'living', 'Стадия должна быть living');
    assert.strictEqual(progress.stageLabel, 'Проживает');

    console.log('✔ [2/8] Расчет прогресса проживания: 10 из 30 дней, процент завершения и статус "Проживает" подтверждены');

    // -------------------------------------------------------------------------
    // Тест 3: Индикаторы чек-ина, инспекции и выселения
    // -------------------------------------------------------------------------
    assert.strictEqual(stayDetails.checkinStatus.arrived, true);
    assert.strictEqual(stayDetails.checkinStatus.arrivedAt, '2026-09-01T15:30:00.000Z');
    assert.strictEqual(stayDetails.checkinStatus.inspected, true);
    assert.strictEqual(stayDetails.checkoutStatus.submitted, false);
    assert.strictEqual(stayDetails.checkoutStatus.confirmed, false);

    console.log('✔ [3/8] Индикаторы заселения: факт прибытия и инспекция корректно отражены в статусе');

    // -------------------------------------------------------------------------
    // Тест 4: Интеграция с ключами и цифровым доступом (IoT)
    // -------------------------------------------------------------------------
    assert.strictEqual(stayDetails.access.isAccessGranted, true, 'Доступ для действующего договора должен быть открыт');
    assert.ok(stayDetails.access.pinCode, 'ПИН-код замка должен быть доступен гостю в карточке проживания');
    assert.strictEqual(stayDetails.access.intercomCode, '14K5678');

    console.log('✔ [4/8] Интеграция цифрового доступа: PIN-код и домофон привязаны к карточке проживания');

    // -------------------------------------------------------------------------
    // Тест 5: Мониторинг всех проживаний для владельца (Host Stays Monitor)
    // -------------------------------------------------------------------------
    // Создадим второй контракт: предстоящий заезд
    const upcomingContract: IContract = {
        ...activeContract,
        id: 'contract-stay-stage1-upcoming',
        contractNumber: 'HS-2026-STAY-02',
        status: 'fully_signed',
        startDate: '2026-10-05',
        endDate: '2026-10-25',
        arrivalData: null,
        inspectionData: null,
        checkoutData: null,
    };
    globalScope.__contractsStore.set(upcomingContract.id, upcomingContract);

    // Создадим третий контракт: гость подал отчет о выселении
    const checkoutContract: IContract = {
        ...activeContract,
        id: 'contract-stay-stage1-checkout',
        contractNumber: 'HS-2026-STAY-03',
        status: 'active',
        startDate: '2026-08-10',
        endDate: '2026-09-10',
        checkoutData: {
            submittedAt: '2026-09-10T11:45:00.000Z',
            submittedByName: 'Елена Смирнова',
            roomsPhotos: [],
            keysReturnMethod: 'keybox',
            status: 'submitted',
        },
    };
    globalScope.__contractsStore.set(checkoutContract.id, checkoutContract);

    const hostStays = await StayManagementService.listHostStays(hostUserId, 'all', nowLivingMs);

    assert.ok(hostStays.length >= 3, 'В мониторинге должно быть минимум 3 договора хоста');
    const firstItem = hostStays[0];
    assert.strictEqual(
        firstItem.progress.currentStage,
        'checkout_submitted',
        'Проживание с поданным отчетом о выселении должно иметь наивысший приоритет внимания хоста'
    );
    assert.strictEqual(firstItem.indicators.checkoutReportSubmitted, true);

    console.log('✔ [5/8] Мониторинг владельца: проживания отсортированы по приоритету (выезд требует проверки хостом в первую очередь)');

    // -------------------------------------------------------------------------
    // Тест 6: Фильтрация в мониторинге хоста (living / upcoming / checkout_pending)
    // -------------------------------------------------------------------------
    const livingStays = await StayManagementService.listHostStays(hostUserId, 'living', nowLivingMs);
    assert.ok(livingStays.every((s) => s.progress.currentStage === 'living' || s.progress.currentStage === 'arrived' || s.progress.currentStage === 'checkin_ready'));

    const upcomingStays = await StayManagementService.listHostStays(hostUserId, 'upcoming', nowLivingMs);
    assert.ok(upcomingStays.every((s) => s.progress.currentStage === 'upcoming'));

    const checkoutPendingStays = await StayManagementService.listHostStays(hostUserId, 'checkout_pending', nowLivingMs);
    assert.ok(checkoutPendingStays.some((s) => s.contractId === checkoutContract.id));

    console.log('✔ [6/8] Фильтры мониторинга хоста: living, upcoming и checkout_pending фильтруют корректно');

    // -------------------------------------------------------------------------
    // Тест 7: Защита приватности (изоляция прав посторонних лиц)
    // -------------------------------------------------------------------------
    await assert.rejects(
        async () => {
            await StayManagementService.getStayDetails(activeContract.id, { userId: strangerUserId });
        },
        /У вас нет прав доступа/,
        'Посторонний пользователь не должен иметь доступа к чужому проживанию'
    );

    console.log('✔ [7/8] Защита приватности: посторонний пользователь надёжно заблокирован');

    // -------------------------------------------------------------------------
    // Тест 8: Аудит-логирование событий в RentalEventLog
    // -------------------------------------------------------------------------
    const { items: auditEvents } = await RentalEventLog.list({
        aggregateType: 'contract',
        limit: 100,
    });

    const stayViewedEvents = auditEvents.filter((e) => e.event_type === 'stay.viewed');
    assert.ok(stayViewedEvents.length >= 1, 'Событие stay.viewed должно быть зафиксировано в аудит-логе');

    console.log('✔ [8/8] Аудит-логирование: событие stay.viewed успешно зафиксировано в RentalEventLog');

    console.log('\n=============================================================');
    console.log(' ВСЕ 8 ТЕСТОВ ЭТАПА 1 EPIC 9 УСПЕШНО ПРОЙДЕНЫ! (100% PASS)');
    console.log('=============================================================\n');
}

runStage1StayManagementTests().catch((err) => {
    console.error('❌ Ошибка при выполнении тестов Этапа 1 (Epic 9):', err);
    process.exit(1);
});
