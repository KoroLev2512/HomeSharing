import assert from 'assert';
import { ContractsRepo } from '../src/shared/lib/contractsRepo';
import { RentalEventLog } from '../src/shared/lib/rentalEventLog';
import type { IContract } from '../src/shared/types/contract';

async function runStage2CheckoutTests() {
    console.log('=== Запуск тестов Этапа 2 (Epic 10): Проверка отчета владельцем и подтверждение выселения ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }

    const testHostId = 'host-stage2-checkout-user';
    const testTenantId = 'tenant-stage2-checkout-user';
    const strangerId = 'stranger-stage2-checkout-user';
    const testListingId = 'listing-stage2-checkout';

    const baseContract: IContract = {
        id: 'contract-stage2-test-base',
        contractNumber: 'HS-2026-92001',
        invitationId: 'inv-checkout-stage2-token',
        listingId: testListingId,
        hostUserId: testHostId,
        tenantUserId: testTenantId,
        tenantEmail: 'tenant.stage2@example.com',
        status: 'active',
        hostData: {
            fullName: 'Алексеев Владимир Сергеевич',
            phone: '+7 999 333-11-22',
            email: 'host.stage2@example.com',
        },
        tenantData: {
            fullName: 'Белова Ирина Владимировна',
            phone: '+7 999 555-66-77',
            email: 'tenant.stage2@example.com',
        },
        propertyData: {
            title: 'Двухкомнатная квартира на Патриарших',
            city: 'Москва',
            address: 'Малый Козихинский пер., д. 8, кв. 14',
        },
        startDate: '2026-01-01',
        endDate: '2026-09-01',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        price: 150000,
        deposit: 150000,
        prepayment: 150000,
        paymentDay: 1,
        depositReturnDays: 3,
        utilitiesPolicy: 'meters',
        maxGuests: 2,
        petsPolicy: 'not_allowed',
        smokingPolicy: 'strictly_forbidden',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        arrivalData: {
            arrivedAt: '2026-01-01T14:15:00.000Z',
            arrivedByUserId: testTenantId,
            arrivedByName: 'Белова Ирина Владимировна',
        },
        inspectionData: {
            inspectedAt: '2026-01-01T15:00:00.000Z',
            inspectedByName: 'Белова Ирина Владимировна',
            roomsPhotos: [{ room: 'Гостиная', photoUrls: ['http://storage.local/in_living.jpg'] }],
            metersData: { electricity: '10200', waterCold: '55.0', waterHot: '32.0', photoUrls: [] },
            defects: [],
            status: 'completed',
        },
        checkoutData: {
            submittedAt: '2026-09-01T11:45:00.000Z',
            submittedByUserId: testTenantId,
            submittedByName: 'Белова Ирина Владимировна',
            roomsPhotos: [{ room: 'Гостиная', photoUrls: ['http://storage.local/out_living.jpg'] }],
            metersData: { electricity: '10950', waterCold: '68.5', waterHot: '40.0', photoUrls: [] },
            keysReturnMethod: 'keybox',
            keysReturnNote: 'Кейбокс закрыт, код 4321',
            guestComment: 'Спасибо за гостеприимство!',
            status: 'submitted',
        },
    };

    // Тест 1: Успешное подтверждение выселения владельцем с полным возвратом залога (full_refund)
    console.log('Тест 1: Успешное подтверждение выселения владельцем (полный возврат залога)...');
    const contract1 = { ...baseContract, id: 'contract-stage2-1' };
    globalScope.__contractsStore.set(contract1.id, contract1);

    const updated1 = await ContractsRepo.confirmCheckout(
        contract1.id,
        { userId: testHostId, email: contract1.hostData.email },
        {
            depositAction: 'full_refund',
            depositRefundAmount: 150000,
            hostComment: 'Все отлично, квартира в идеальном порядке. Залог возвращен в полном объеме.',
        },
    );

    assert.strictEqual(updated1.status, 'completed', 'Договор должен перейти в статус completed');
    assert(updated1.checkoutData, 'checkoutData должно присутствовать');
    assert.strictEqual(updated1.checkoutData.status, 'confirmed');
    assert.strictEqual(updated1.checkoutData.depositAction, 'full_refund');
    assert.strictEqual(updated1.checkoutData.depositRefundAmount, 150000);
    assert(updated1.checkoutData.confirmedAt, 'confirmedAt должно быть заполнено');
    assert.strictEqual(updated1.completionData?.depositReturned, true);
    assert.strictEqual(updated1.completionData?.depositReturnAmount, 150000);
    console.log('✓ Выселение подтверждено, договор завершен, залог в полном объеме зафиксирован\n');

    // Тест 2: Подтверждение выселения с удержанием части залога (коммунальные / мелкий ремонт)
    console.log('Тест 2: Подтверждение выселения с удержанием части залога...');
    const contract2 = { ...baseContract, id: 'contract-stage2-2', contractNumber: 'HS-2026-92002' };
    globalScope.__contractsStore.set(contract2.id, contract2);

    const deductions = [
        { reason: 'Перерасход э/э (750 кВт·ч)', amount: 4875 },
        { reason: 'Перерасход воды (21.5 м³)', amount: 1850 },
    ];
    const expectedRefund = 150000 - 4875 - 1850; // 143275

    const updated2 = await ContractsRepo.confirmCheckout(
        contract2.id,
        { userId: testHostId, email: contract2.hostData.email },
        {
            depositAction: 'partial_refund',
            depositDeductions: deductions,
            hostComment: 'Произведен перерасчет по счётчикам за последний период.',
        },
    );

    assert.strictEqual(updated2.status, 'completed');
    assert.strictEqual(updated2.checkoutData?.status, 'confirmed');
    assert.strictEqual(updated2.checkoutData?.depositRefundAmount, expectedRefund);
    assert.strictEqual(updated2.checkoutData?.depositDeductions?.length, 2);
    assert.strictEqual(updated2.completionData?.depositReturnAmount, expectedRefund);
    console.log(`✓ Залог корректно рассчитан с удержанием: возвращено ${expectedRefund} ₽ из ${contract2.deposit} ₽\n`);

    // Тест 3: Защита доступа — отклонение попытки подтверждения нанимателем или посторонним
    console.log('Тест 3: Проверка прав доступа — блокировка нанимателя и посторонних лиц...');
    let tenantBlocked = false;
    try {
        await ContractsRepo.confirmCheckout(
            contract1.id,
            { userId: testTenantId, email: 'tenant@example.com' },
            { depositAction: 'full_refund' },
        );
    } catch (err: any) {
        tenantBlocked = true;
        assert(err.message.includes('только арендодатель'), `Ожидалась ошибка прав: ${err.message}`);
    }
    assert(tenantBlocked, 'Наниматель не может подтверждать выселение');

    let strangerBlocked = false;
    try {
        await ContractsRepo.confirmCheckout(
            contract1.id,
            { userId: strangerId, email: 'stranger@example.com' },
            { depositAction: 'full_refund' },
        );
    } catch (err: any) {
        strangerBlocked = true;
        assert(err.message.includes('только арендодатель'), `Ожидалась ошибка прав: ${err.message}`);
    }
    assert(strangerBlocked, 'Посторонний пользователь не может подтверждать выселение');
    console.log('✓ Доступ для не-наймодателей надёжно заблокирован\n');

    // Тест 4: Запрет подтверждения, если гость еще не отправил отчет
    console.log('Тест 4: Защита: запрет подтверждения до подачи отчета гостем...');
    const contract4 = { ...baseContract, id: 'contract-stage2-4', checkoutData: null };
    globalScope.__contractsStore.set(contract4.id, contract4);

    let noReportBlocked = false;
    try {
        await ContractsRepo.confirmCheckout(
            contract4.id,
            { userId: testHostId, email: contract4.hostData.email },
            { depositAction: 'full_refund' },
        );
    } catch (err: any) {
        noReportBlocked = true;
        assert(err.message.includes('еще не отправил отчет'), `Ожидалось сообщение об отсутствии отчета: ${err.message}`);
    }
    assert(noReportBlocked, 'Подтверждение без отчета гостя должно быть заблокировано');
    console.log('✓ Подтверждение до отправки отчета корректно отклонено\n');

    // Тест 5: Валидация сумм залога (отрицательная сумма или сумма превышающая залог)
    console.log('Тест 5: Валидация сумм залога...');
    const contract5 = { ...baseContract, id: 'contract-stage2-5' };
    globalScope.__contractsStore.set(contract5.id, contract5);

    let negativeAmountBlocked = false;
    try {
        await ContractsRepo.confirmCheckout(
            contract5.id,
            { userId: testHostId, email: contract5.hostData.email },
            { depositRefundAmount: -500 },
        );
    } catch (err: any) {
        negativeAmountBlocked = true;
        assert(err.message.includes('не может быть отрицательной'), `Ожидалась ошибка: ${err.message}`);
    }
    assert(negativeAmountBlocked, 'Отрицательная сумма залога должна быть отклонена');

    let excessiveAmountBlocked = false;
    try {
        await ContractsRepo.confirmCheckout(
            contract5.id,
            { userId: testHostId, email: contract5.hostData.email },
            { depositRefundAmount: 9999999 },
        );
    } catch (err: any) {
        excessiveAmountBlocked = true;
        assert(err.message.includes('не может превышать'), `Ожидалась ошибка: ${err.message}`);
    }
    assert(excessiveAmountBlocked, 'Сумма, превышающая залог, должна быть отклонена');
    console.log('✓ Валидация сумм залога работает корректно\n');

    // Тест 6: Идемпотентность — повторное подтверждение возвращает актуальный договор
    console.log('Тест 6: Проверка идемпотентности подтверждения...');
    const rerun = await ContractsRepo.confirmCheckout(
        contract1.id,
        { userId: testHostId, email: contract1.hostData.email },
        { depositAction: 'full_refund' },
    );
    assert.strictEqual(rerun.status, 'completed');
    assert.strictEqual(rerun.checkoutData?.status, 'confirmed');
    console.log('✓ Повторный вызов безопасен и возвращает текущее состояние договора\n');

    // Тест 7: Проверка аудит-событий в RentalEventLog
    console.log('Тест 7: Проверка аудит-событий в RentalEventLog...');
    const checkoutEvents = await RentalEventLog.getByAggregate('checkout', contract1.id);
    const confirmedEvent = checkoutEvents.find((e) => e.event_type === 'checkout.confirmed');
    const completedCheckoutEvent = checkoutEvents.find((e) => e.event_type === 'checkout.completed');

    assert(confirmedEvent, 'Событие checkout.confirmed должно быть в журнале');
    assert(completedCheckoutEvent, 'Событие checkout.completed должно быть в журнале');
    assert.strictEqual((confirmedEvent.payload as any)?.contractNumber, contract1.contractNumber);
    assert.strictEqual((confirmedEvent.payload as any)?.depositRefundAmount, 150000);

    const contractEvents = await RentalEventLog.getByAggregate('contract', contract1.id);
    const contractCompletedEvent = contractEvents.find((e) => e.event_type === 'contract.completed');
    assert(contractCompletedEvent, 'Событие contract.completed должно быть в журнале');
    console.log('✓ Аудит-события checkout.confirmed, checkout.completed и contract.completed зафиксированы\n');

    console.log('=== Все 7 тестов Этапа 2 (Epic 10) успешно пройдены! ===');
}

runStage2CheckoutTests().catch((err) => {
    console.error('❌ Ошибка при выполнении тестов Этапа 2:', err);
    process.exit(1);
});
