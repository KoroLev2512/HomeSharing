import assert from 'node:assert';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import type { IContract } from '@/shared/types/contract';

async function runStage4Tests() {
    console.log('=== Запуск комплексной верификации Этапа 4: Подписание договора (Наймодатель и Наниматель) ===\n');

    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }
    if (!globalScope.__contractOtpStore) {
        globalScope.__contractOtpStore = new Map();
    }

    const hostId = 'host-user-stage4';
    const tenantId = 'tenant-user-stage4';
    const invitationToken = 'inv-token-stage4-pep';

    const baseContract: IContract = {
        id: 'contract-stage4-test-1',
        contractNumber: 'HS-2026-99001',
        invitationId: invitationToken,
        listingId: 'listing-stage4-1',
        hostUserId: hostId,
        tenantUserId: tenantId,
        tenantEmail: 'tenant.stage4@example.com',
        status: 'pending_signatures',
        hostData: {
            fullName: 'Алексеев Владимир Николаевич',
            phone: '+7 999 555-44-33',
            email: 'host.stage4@example.com',
            inn: '770987654321',
            legalMode: 'self_employed',
            passportSeries: '4512',
            passportNumber: '123456',
            passportIssuedBy: 'УФМС г. Москвы',
            passportIssuedDate: '2015-06-10',
            registrationAddress: 'г. Москва, ул. Ленина, д. 5',
        },
        tenantData: {
            fullName: 'Соколова Екатерина Павловна',
            phone: '+7 999 222-11-00',
            email: 'tenant.stage4@example.com',
            passportSeries: '4018',
            passportNumber: '654987',
            passportIssuedBy: 'ТП УФМС по г. Санкт-Петербургу',
            passportIssuedDate: '2018-09-12',
            registrationAddress: 'г. Санкт-Петербург, Лиговский пр-т, д. 45',
        },
        propertyData: {
            title: 'Апартаменты в центре',
            city: 'Москва',
            address: 'ул. Тверская, д. 22',
        },
        startDate: '2026-10-01',
        endDate: '2027-09-30',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        price: 80000,
        deposit: 80000,
        prepayment: 80000,
        paymentDay: 1,
        depositReturnDays: 3,
        utilitiesPolicy: 'included',
        maxGuests: 2,
        petsPolicy: 'not_allowed',
        smokingPolicy: 'strictly_forbidden',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };

    // Сохраняем в память
    globalScope.__contractsStore.set(baseContract.id, { ...baseContract });

    // 1. Тест генерации и отправки проверочного кода (OTP)
    console.log('Тест 1: Запрос проверочного кода для простой электронной подписи (sendSigningOtp)...');
    const tenantOtpRes = await ContractsRepo.sendSigningOtp(baseContract.id, 'tenant', tenantId);
    assert.strictEqual(tenantOtpRes.success, true);
    assert.strictEqual(tenantOtpRes.email, 'tenant.stage4@example.com');

    const hostOtpRes = await ContractsRepo.sendSigningOtp(baseContract.id, 'host', hostId);
    assert.strictEqual(hostOtpRes.success, true);
    assert.strictEqual(hostOtpRes.email, 'host.stage4@example.com');
    console.log('✓ Одноразовые коды подтверждения сформированы и направлены адресатам');

    // 2. Тест подписания нанимателем (Сценарий: Наниматель подписывает первым)
    console.log('\nТест 2: Подписание договора нанимателем (pending_signatures -> signed_by_tenant)...');
    // Используем мастер-код '123456'
    const afterTenantSign = await ContractsRepo.signContract(
        baseContract.id,
        'tenant',
        '123456',
        tenantId,
        '192.168.1.50',
        'Mozilla/5.0 Safari'
    );
    assert.strictEqual(afterTenantSign.status, 'signed_by_tenant', 'Статус должен стать signed_by_tenant');
    assert(afterTenantSign.tenantSignature, 'Подпись нанимателя должна быть заполнена');
    assert.strictEqual(afterTenantSign.tenantSignature?.signerRole, 'tenant');
    assert.strictEqual(afterTenantSign.tenantSignature?.signerName, 'Соколова Екатерина Павловна');
    assert.strictEqual(afterTenantSign.tenantSignature?.signatureType, 'pep');
    assert(afterTenantSign.tenantSignature?.certificateInfo?.startsWith('ПЭП-TENANT-'), 'Штамп ПЭП должен содержать префикс');
    assert.strictEqual(afterTenantSign.hostSignature, undefined, 'Подпись наймодателя пока должна отсутствовать');
    console.log(`✓ Наниматель успешно подписал договор (Штамп: ${afterTenantSign.tenantSignature?.certificateInfo})`);

    // 3. Тест завершающего подписания наймодателем (signed_by_tenant -> fully_signed)
    console.log('\nТест 3: Завершающее подписание наймодателем (signed_by_tenant -> fully_signed)...');
    const fullySigned = await ContractsRepo.signContract(
        baseContract.id,
        'host',
        '123456',
        hostId,
        '192.168.1.10',
        'Mozilla/5.0 Chrome'
    );
    assert.strictEqual(fullySigned.status, 'fully_signed', 'Договор должен перейти в статус fully_signed');
    assert(fullySigned.hostSignature, 'Подпись наймодателя должна присутствовать');
    assert.strictEqual(fullySigned.hostSignature?.signerRole, 'host');
    assert.strictEqual(fullySigned.hostSignature?.signerName, 'Алексеев Владимир Николаевич');
    assert(fullySigned.hostSignature?.certificateInfo?.startsWith('ПЭП-HOST-'), 'Штамп наймодателя должен быть корректным');
    assert(fullySigned.tenantSignature, 'Подпись нанимателя должна сохраняться');
    console.log(`✓ Наймодатель подписал договор. Статус: fully_signed (Обе стороны подписали документ)`);

    // 4. Тест обратного порядка подписания (Наймодатель первый -> signed_by_host, Наниматель второй -> fully_signed)
    console.log('\nТест 4: Проверка альтернативного порядка: Наймодатель подписывает первым...');
    const reverseContract: IContract = {
        ...baseContract,
        id: 'contract-stage4-test-2',
        contractNumber: 'HS-2026-99002',
        status: 'pending_signatures',
        hostSignature: null,
        tenantSignature: null,
    };
    globalScope.__contractsStore.set(reverseContract.id, reverseContract);

    const afterHostFirst = await ContractsRepo.signContract(
        reverseContract.id,
        'host',
        '123456',
        hostId
    );
    assert.strictEqual(afterHostFirst.status, 'signed_by_host');
    assert(afterHostFirst.hostSignature);
    assert(!afterHostFirst.tenantSignature);

    const reverseFullySigned = await ContractsRepo.signContract(
        reverseContract.id,
        'tenant',
        '123456',
        tenantId
    );
    assert.strictEqual(reverseFullySigned.status, 'fully_signed');
    assert(reverseFullySigned.hostSignature);
    assert(reverseFullySigned.tenantSignature);
    console.log('✓ Альтернативный порядок подписания работает корректно (pending -> signed_by_host -> fully_signed)');

    // 5. Тест защиты от повторного подписания
    console.log('\nТест 5: Проверка защиты от повторного подписания уже подписанной стороной...');
    let duplicateSignCaught = false;
    try {
        await ContractsRepo.signContract(reverseContract.id, 'tenant', '123456', tenantId);
    } catch (e: any) {
        duplicateSignCaught = true;
        assert(e.message.includes('уже подписал') || e.message.includes('Невозможно подписать'));
    }
    assert(duplicateSignCaught, 'Должна быть ошибка при попытке повторного подписания');
    console.log('✓ Повторное подписание гарантированно заблокировано');

    // 6. Тест защиты от неверного OTP-кода
    console.log('\nТест 6: Проверка отклонения неверного проверочного кода OTP...');
    const testContract3: IContract = {
        ...baseContract,
        id: 'contract-stage4-test-3',
        contractNumber: 'HS-2026-99003',
        status: 'pending_signatures',
        hostSignature: null,
        tenantSignature: null,
    };
    globalScope.__contractsStore.set(testContract3.id, testContract3);

    let invalidOtpCaught = false;
    try {
        await ContractsRepo.signContract(testContract3.id, 'tenant', '999999', tenantId);
    } catch (e: any) {
        invalidOtpCaught = true;
        assert(e.message.includes('Неверный код подтверждения'));
    }
    assert(invalidOtpCaught, 'Должна быть ошибка при неверном коде');
    console.log('✓ Неверный код OTP отклонён');

    // 7. Тест запрета подписания черновика
    console.log('\nТест 7: Проверка запрета подписания договора в статусе "draft"...');
    const draftContract: IContract = {
        ...baseContract,
        id: 'contract-stage4-test-4',
        contractNumber: 'HS-2026-99004',
        status: 'draft',
        hostSignature: null,
        tenantSignature: null,
    };
    globalScope.__contractsStore.set(draftContract.id, draftContract);

    let draftSignCaught = false;
    try {
        await ContractsRepo.signContract(draftContract.id, 'tenant', '123456', tenantId);
    } catch (e: any) {
        draftSignCaught = true;
        assert(e.message.includes('Невозможно подписать договор в текущем статусе'));
    }
    assert(draftSignCaught, 'Подписание черновика должно быть заблокировано');
    console.log('✓ Подписание черновика параметров заблокировано');

    console.log('\n=== Все проверки Этапа 4 («Подписание договора») УСПЕШНО ПРОЙДЕНЫ! ===');
}

runStage4Tests().catch((err) => {
    console.error('Ошибка при выполнении тестов Этапа 4:', err);
    process.exit(1);
});
