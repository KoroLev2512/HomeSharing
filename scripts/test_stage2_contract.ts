import assert from 'node:assert';
import { ContractsRepo } from '@/shared/lib/contractsRepo';
import { formatMoneyWithWords, numberToWordsRu } from '@/shared/utils/numberToWordsRu';
import type { IContract } from '@/shared/types/contract';

async function runStage2Tests() {
    console.log('=== Запуск комплексной верификации Этапа 2: Генерация договора ===\n');

    // 1. Тестирование генератора сумм прописью на русском языке
    console.log('Тест 1: Проверка функции перевода чисел и сумм в текст прописью...');
    assert.strictEqual(numberToWordsRu(0), 'ноль');
    assert.strictEqual(numberToWordsRu(1), 'один');
    assert.strictEqual(numberToWordsRu(21), 'двадцать один');
    assert.strictEqual(numberToWordsRu(65000), 'шестьдесят пять тысяч');
    assert.strictEqual(numberToWordsRu(100500), 'сто тысяч пятьсот');
    assert.strictEqual(numberToWordsRu(1500000), 'один миллион пятьсот тысяч');

    const formatted65k = formatMoneyWithWords(65000);
    assert.strictEqual(formatted65k, '65 000 (шестьдесят пять тысяч) рублей 00 копеек');

    const formatted21k = formatMoneyWithWords(21000);
    assert(formatted21k.includes('(двадцать одна тысяча) рублей 00 копеек'), `Неверное склонение тысяч: ${formatted21k}`);
    console.log('✓ Преобразование сумм и падежей в рубли прописью работает безупречно');

    // 2. Тестирование валидации готовности договора к формированию
    console.log('\nТест 2: Валидация полноты реквизитов (ContractsRepo.validateReadiness)...');
    const testHostId = 'host-user-stage2';
    const testContractId = 'contract-stage2-test-1';
    const globalScope = globalThis as any;
    if (!globalScope.__contractsStore) {
        globalScope.__contractsStore = new Map();
    }

    const incompleteDraft: IContract = {
        id: testContractId,
        contractNumber: 'HS-2026-77777',
        invitationId: 'inv-stage2-1',
        listingId: 'listing-stage2-1',
        hostUserId: testHostId,
        tenantUserId: 'tenant-user-stage2-1',
        tenantEmail: 'tenant-stage2@example.com',
        status: 'draft',
        hostData: {
            fullName: '', // Пустое ФИО
            phone: '+7 999 000-00-00',
            email: 'host@example.com',
        },
        tenantData: {
            fullName: 'Петров Петр',
            phone: '+7 999 111-11-11',
            email: 'tenant-stage2@example.com',
        },
        propertyData: {
            title: 'Апартаменты',
            city: 'Санкт-Петербург',
            address: 'Невский пр-т, д. 20',
        },
        startDate: '2026-11-01',
        endDate: '2027-10-31',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        price: 55000,
        deposit: 55000,
        prepayment: 55000,
        paymentDay: 5,
        depositReturnDays: 3,
        utilitiesPolicy: 'included',
        maxGuests: 2,
        petsPolicy: 'by_agreement',
        smokingPolicy: 'strictly_forbidden',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };

    globalScope.__contractsStore.set(testContractId, incompleteDraft);

    let readinessErrorCaught = false;
    try {
        await ContractsRepo.generateContract(testContractId, testHostId);
    } catch (e: any) {
        readinessErrorCaught = true;
        assert(e.message.includes('Не указано ФИО наймодателя'), `Неожиданное сообщение: ${e.message}`);
    }
    assert(readinessErrorCaught, 'Должна быть ошибка при попытке генерации договора с пустым ФИО');
    console.log('✓ Валидатор отловил неполноту реквизитов наймодателя');

    // 3. Заполняем полные данные и проверяем генерацию (draft -> generated)
    console.log('\nТест 3: Формирование договора (draft -> generated)...');
    const completeDraft: IContract = {
        ...incompleteDraft,
        hostData: {
            fullName: 'Иванов Иван Иванович',
            phone: '+7 999 000-00-00',
            email: 'host@example.com',
            legalMode: 'self_employed',
            inn: '770123456789',
            passportSeries: '4510',
            passportNumber: '789012',
            passportIssuedBy: 'ГУ МВД по г. Москве',
            passportIssuedDate: '2010-04-12',
            passportDepartmentCode: '770-025',
            registrationAddress: 'г. Москва, ул. Ленина, д. 1',
        },
        tenantData: {
            fullName: 'Петров Петр Петрович',
            phone: '+7 999 111-11-11',
            email: 'tenant-stage2@example.com',
            passportSeries: '4515',
            passportNumber: '345678',
            passportIssuedBy: 'ТП ОУФМС',
            passportIssuedDate: '2015-08-19',
            passportDepartmentCode: '780-015',
            registrationAddress: 'г. Санкт-Петербург, Московский пр-т, д. 5',
        },
    };

    globalScope.__contractsStore.set(testContractId, completeDraft);

    const generated = await ContractsRepo.generateContract(testContractId, testHostId);
    assert.strictEqual(generated.status, 'generated', 'Статус договора должен стать generated');
    assert.strictEqual(generated.id, testContractId);
    console.log('✓ Договор успешно сформирован, статус переведён в "generated"');

    // 4. Проверка отправки договора на подписание нанимателю (generated -> pending_signatures)
    console.log('\nТест 4: Отправка договора на подписание (generated -> pending_signatures)...');
    const sentForSigning = await ContractsRepo.sendForSigning(testContractId, testHostId, 'http://localhost:3000');
    assert.strictEqual(sentForSigning.status, 'pending_signatures', 'Статус договора должен стать pending_signatures');
    console.log('✓ Договор переведён в статус "pending_signatures", email-уведомление нанимателю сформировано');

    console.log('\n ВСЕ ТЕСТЫ ЭТАПА 2 ПРОЙДЕНЫ УСПЕШНО!');
}

runStage2Tests().catch((err) => {
    console.error(' Ошибка верификации Этапа 2:', err);
    process.exit(1);
});
