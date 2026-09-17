import assert from 'assert';
import { CheckinGuidesRepo } from '../src/shared/lib/checkinGuidesRepo';
import type { ICheckinGuideInput } from '../src/shared/types/checkin';

async function runStage1Tests() {
    console.log('=== Запуск тестов Этапа 1 (Epic 7): Подготовка инструкций по заселению и информации для гостя ===\n');

    const testListingId = 'listing-stage1-checkin-test-1';
    const testHostUserId = 'host-user-stage1-test';
    const otherUserId = 'stranger-user-stage1-test';

    // Тест 1: Создание инструкций со всеми параметрами (Self check-in через Keybox)
    console.log('Тест 1: Создание инструкций по заселению владельцем (upsertGuide, тип: keybox)...');
    const input1: ICheckinGuideInput = {
        addressDetails: 'Подъезд 3, этаж 5, кв. 78 (направо от лифта)',
        routeDescription: 'От метро Смоленская 400 метров пешком по Плотникову переулку',
        parkingInfo: 'Въезд во двор под шлагбаум с Плотникова переулка, код вызова диспетчера 42',
        intercomCode: '*7890#',
        accessType: 'keybox',
        keyboxCode: '5824',
        keyboxLocation: 'На стене справа от входной двери, за декоративной решеткой',
        wifiSsid: 'Smolenskaya_Loft_5G',
        wifiPassword: 'ArbatSuperFast2026',
        houseRules: 'Курение запрещено. Режим тишины с 22:00 до 08:00.',
        appliancesGuide: 'Кондиционер управляется пультом с магнитного держателя. Бойлер на 80л включен постоянно.',
        wasteDisposal: 'Мусорные баки во дворе у выезда со шлагбаума.',
        emergencyContacts: [
            { name: 'Алексей (Владелец)', phone: '+7 (999) 111-22-33', role: 'Арендодатель' },
            { name: 'Круглосуточная УК', phone: '+7 (495) 777-88-99', role: 'Диспетчер' },
        ],
    };

    const guide1 = await CheckinGuidesRepo.upsertGuide(testListingId, testHostUserId, input1);
    assert.strictEqual(guide1.listingId, testListingId, 'listingId должен совпадать');
    assert.strictEqual(guide1.hostUserId, testHostUserId, 'hostUserId должен совпадать');
    assert.strictEqual(guide1.accessType, 'keybox', 'accessType должен быть keybox');
    assert.strictEqual(guide1.keyboxCode, '5824', 'keyboxCode должен совпадать');
    assert.strictEqual(guide1.intercomCode, '*7890#', 'intercomCode должен совпадать');
    assert.strictEqual(guide1.wifiSsid, 'Smolenskaya_Loft_5G', 'wifiSsid должен совпадать');
    assert.strictEqual(guide1.emergencyContacts.length, 2, 'Должно быть 2 контакта');
    console.log('✓ Инструкции успешно созданы и сохранены в репозитории\n');

    // Тест 2: Выборка инструкций владельцем объекта
    console.log('Тест 2: Выборка инструкций владельцем (getByListingId)...');
    const fetchedGuide = await CheckinGuidesRepo.getByListingId(testListingId, testHostUserId);
    assert.ok(fetchedGuide, 'Инструкции должны быть найдены');
    assert.strictEqual(fetchedGuide?.keyboxCode, '5824', 'Код сейфа должен быть доступен владельцу');
    assert.strictEqual(fetchedGuide?.intercomCode, '*7890#', 'Код домофона должен быть доступен владельцу');
    console.log('✓ Владелец успешно получил полный набор инструкций со всеми секретными кодами\n');

    // Тест 3: Обновление инструкций (смена способа доступа на умный замок smart_lock)
    console.log('Тест 3: Обновление инструкций (смена accessType на smart_lock)...');
    const input2: ICheckinGuideInput = {
        ...input1,
        accessType: 'smart_lock',
        smartLockInstructions: 'Приложите ладонь к экрану замка Aqara N100, введите PIN-код и нажмите звездочку.',
        wifiPassword: 'NewUpdatedPassword2026!',
    };

    const updatedGuide = await CheckinGuidesRepo.upsertGuide(testListingId, testHostUserId, input2);
    assert.strictEqual(updatedGuide.accessType, 'smart_lock', 'accessType должен обновиться');
    assert.strictEqual(updatedGuide.smartLockInstructions, input2.smartLockInstructions);
    assert.strictEqual(updatedGuide.wifiPassword, 'NewUpdatedPassword2026!');
    console.log('✓ Инструкции успешно обновлены без дублирования записи\n');

    // Тест 4: Защита: запрет доступа для постороннего пользователя
    console.log('Тест 4: Защита: запрет доступа и редактирования для постороннего пользователя...');
    let blocked = false;
    try {
        await CheckinGuidesRepo.getByListingId(testListingId, otherUserId);
    } catch (err: any) {
        if (err.message.includes('нет прав')) {
            blocked = true;
        }
    }
    assert.ok(blocked, 'Посторонний пользователь должен получить отказ в доступе');

    let editBlocked = false;
    try {
        await CheckinGuidesRepo.upsertGuide(testListingId, otherUserId, input2);
    } catch (err: any) {
        if (err.message.includes('не являетесь владельцем')) {
            editBlocked = true;
        }
    }
    assert.ok(editBlocked, 'Посторонний пользователь не может изменять чужие инструкции');
    console.log('✓ Защита от несанкционированного доступа работает корректно\n');

    // Тест 5: Выборка памятки для гостя со скрытыми секретными кодами (до расчетного часа заезда)
    console.log('Тест 5: Выборка памятки для гостя со скрытием секретных кодов (allowSecretCodes: false)...');
    const guestGuideLocked = await CheckinGuidesRepo.getPublicGuideForGuest(testListingId, {
        allowSecretCodes: false,
    });
    assert.ok(guestGuideLocked, 'Памятка гостя должна возвращаться');
    assert.strictEqual(guestGuideLocked?.secretsUnlocked, false, 'secretsUnlocked должен быть false');
    assert.strictEqual(guestGuideLocked?.intercomCode, null, 'Код домофона должен быть скрыт (null)');
    assert.strictEqual(guestGuideLocked?.keyboxCode, null, 'Код кейбокса должен быть скрыт (null)');
    assert.strictEqual(guestGuideLocked?.smartLockInstructions, null, 'Инструкции замка должны быть скрыты (null)');
    assert.strictEqual(guestGuideLocked?.wifiSsid, 'Smolenskaya_Loft_5G', 'SSID Wi-Fi должен быть открыт');
    assert.strictEqual(guestGuideLocked?.routeDescription, input1.routeDescription, 'Маршрут должен быть открыт');
    console.log('✓ Секретные коды доступа надёжно скрыты до наступления времени заезда\n');

    // Тест 6: Выборка памятки для гостя с открытыми секретными кодами (после наступления расчетного часа заезда)
    console.log('Тест 6: Выборка памятки для гостя с открытыми секретными кодами (allowSecretCodes: true)...');
    const guestGuideUnlocked = await CheckinGuidesRepo.getPublicGuideForGuest(testListingId, {
        allowSecretCodes: true,
    });
    assert.ok(guestGuideUnlocked, 'Памятка гостя должна возвращаться');
    assert.strictEqual(guestGuideUnlocked?.secretsUnlocked, true, 'secretsUnlocked должен быть true');
    assert.strictEqual(guestGuideUnlocked?.intercomCode, '*7890#', 'Код домофона должен быть открыт');
    assert.strictEqual(
        guestGuideUnlocked?.smartLockInstructions,
        input2.smartLockInstructions,
        'Инструкции умного замка должны быть открыты',
    );
    assert.strictEqual(guestGuideUnlocked?.wifiPassword, 'NewUpdatedPassword2026!', 'Пароль Wi-Fi открыт');
    console.log('✓ Гость успешно получает полный доступ ко всем кодам в момент заселения\n');

    console.log('=== Все проверки Этапа 1 («Подготовка инструкций по заселению и информации для гостя») УСПЕШНО ПРОЙДЕНЫ! ===');
}

runStage1Tests().catch((err) => {
    console.error('Ошибка выполнения тестов Этапа 1:', err);
    process.exit(1);
});
