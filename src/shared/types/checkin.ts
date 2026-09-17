/**
 * Типы данных онлайн-заселения и инструкций для гостя (§3.1, §4.3 диплома)
 */

export type AccessType = 'smart_lock' | 'keybox' | 'concierge' | 'custom';

export const ACCESS_TYPE_LABELS: Record<AccessType, string> = {
    smart_lock: 'Электронный умный замок (IoT)',
    keybox: 'Мини-сейф для ключей (Keybox)',
    concierge: 'Консьерж / Охрана в подъезде',
    custom: 'Индивидуальный способ / Личная передача',
};

export interface IEmergencyContact {
    name: string;
    phone: string;
    role?: string; // например: "Арендодатель", "Консьерж", "Аварийная служба", "УК"
}

export interface ICheckinGuide {
    id: string;
    listingId: string;
    hostUserId: string;

    // 1. Прибытие и маршрут
    addressDetails?: string | null;       // подъезд, этаж, номер квартиры, ориентиры
    routeDescription?: string | null;     // как добраться от метро/транспорта
    parkingInfo?: string | null;          // условия парковки, въезд, шлагбаум
    intercomCode?: string | null;         // код домофона / порядок вызова

    // 2. Бесконтактный доступ (Self Check-in)
    accessType: AccessType;
    keyboxCode?: string | null;           // код от кейбокса/мини-сейфа
    keyboxLocation?: string | null;       // где висит сейф
    smartLockInstructions?: string | null;// инструкция к умному замку
    conciergeInstructions?: string | null;// что сказать консьержу
    customAccessInstructions?: string | null;

    // 3. Памятка для гостя и быт
    wifiSsid?: string | null;
    wifiPassword?: string | null;
    houseRules?: string | null;           // правила дома (тишина, курение и т.д.)
    appliancesGuide?: string | null;      // инструкция к технике (бойлер, плита, кондиционер)
    wasteDisposal?: string | null;        // утилизация мусора
    emergencyContacts: IEmergencyContact[];

    createdAt: string;
    updatedAt: string;
}

export interface ICheckinGuideInput {
    addressDetails?: string | null;
    routeDescription?: string | null;
    parkingInfo?: string | null;
    intercomCode?: string | null;

    accessType: AccessType;
    keyboxCode?: string | null;
    keyboxLocation?: string | null;
    smartLockInstructions?: string | null;
    conciergeInstructions?: string | null;
    customAccessInstructions?: string | null;

    wifiSsid?: string | null;
    wifiPassword?: string | null;
    houseRules?: string | null;
    appliancesGuide?: string | null;
    wasteDisposal?: string | null;
    emergencyContacts?: IEmergencyContact[];
}

/**
 * Публичная версия памятки для гостя (с возможностью сокрытия секретов до заезда)
 */
export interface IGuestCheckinGuideView {
    listingId: string;
    addressDetails?: string | null;
    routeDescription?: string | null;
    parkingInfo?: string | null;
    accessType: AccessType;
    accessTypeLabel: string;

    // Секретные доступы (null, если время заезда еще не наступило)
    intercomCode: string | null;
    keyboxCode: string | null;
    keyboxLocation: string | null;
    smartLockInstructions: string | null;
    conciergeInstructions: string | null;
    customAccessInstructions: string | null;
    secretsUnlocked: boolean; // флаг: открыты ли секретные коды гостю

    wifiSsid?: string | null;
    wifiPassword?: string | null;
    houseRules?: string | null;
    appliancesGuide?: string | null;
    wasteDisposal?: string | null;
    emergencyContacts: IEmergencyContact[];
}

/**
 * Статусы онлайн-заселения
 */
export type CheckinStatus =
    | 'pending'    // ожидает дня заезда
    | 'ready'      // инструкции доступны, ожидается прибытие гостя
    | 'arrived'    // гость прибыл по адресу
    | 'inspecting' // фотофиксация состояния объекта и счетчиков
    | 'checked_in' // гость подтвердил успешное заселение
    | 'verified';  // заселение акцептовано владельцем

export const CHECKIN_STATUS_LABELS: Record<CheckinStatus, string> = {
    pending: 'Ожидает даты заезда',
    ready: 'Готово к заезду',
    arrived: 'Гость прибыл',
    inspecting: 'Фотофиксация объекта',
    checked_in: 'Заселение подтверждено',
    verified: 'Заселение завершено',
};
