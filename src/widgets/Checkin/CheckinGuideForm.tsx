"use client";

import React, { useState } from 'react';
import type { AccessType, ICheckinGuide, ICheckinGuideInput, IEmergencyContact } from '@/shared/types/checkin';
import { CheckinGuidesService } from '@/shared/lib/checkinGuidesService';
import { CheckinGuidePreview } from './CheckinGuidePreview';
import styles from './CheckinGuideForm.module.scss';

interface IProps {
    listingId: string;
    listingTitle: string;
    listingAddress: string;
    initialGuide?: ICheckinGuide | null;
    onSaved?: (guide: ICheckinGuide) => void;
}

type TabType = 'arrival' | 'access' | 'house';

export const CheckinGuideForm: React.FC<IProps> = ({
    listingId,
    listingTitle,
    listingAddress,
    initialGuide,
    onSaved,
}) => {
    const [mode, setMode] = useState<'edit' | 'preview'>('edit');
    const [activeTab, setActiveTab] = useState<TabType>('arrival');
    const [saving, setSaving] = useState(false);
    const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // 1. Маршрут
    const [addressDetails, setAddressDetails] = useState(initialGuide?.addressDetails || '');
    const [routeDescription, setRouteDescription] = useState(initialGuide?.routeDescription || '');
    const [parkingInfo, setParkingInfo] = useState(initialGuide?.parkingInfo || '');
    const [intercomCode, setIntercomCode] = useState(initialGuide?.intercomCode || '');

    // 2. Доступ
    const [accessType, setAccessType] = useState<AccessType>(initialGuide?.accessType || 'keybox');
    const [keyboxCode, setKeyboxCode] = useState(initialGuide?.keyboxCode || '');
    const [keyboxLocation, setKeyboxLocation] = useState(initialGuide?.keyboxLocation || '');
    const [smartLockInstructions, setSmartLockInstructions] = useState(initialGuide?.smartLockInstructions || '');
    const [conciergeInstructions, setConciergeInstructions] = useState(initialGuide?.conciergeInstructions || '');
    const [customAccessInstructions, setCustomAccessInstructions] = useState(initialGuide?.customAccessInstructions || '');

    // 3. Памятка и быт
    const [wifiSsid, setWifiSsid] = useState(initialGuide?.wifiSsid || '');
    const [wifiPassword, setWifiPassword] = useState(initialGuide?.wifiPassword || '');
    const [houseRules, setHouseRules] = useState(
        initialGuide?.houseRules || 'Соблюдайте режим тишины с 22:00 до 08:00. Курение в квартире строго запрещено.',
    );
    const [appliancesGuide, setAppliancesGuide] = useState(initialGuide?.appliancesGuide || '');
    const [wasteDisposal, setWasteDisposal] = useState(initialGuide?.wasteDisposal || '');
    const [emergencyContacts, setEmergencyContacts] = useState<IEmergencyContact[]>(
        initialGuide?.emergencyContacts && initialGuide.emergencyContacts.length > 0
            ? initialGuide.emergencyContacts
            : [{ name: 'Арендодатель', phone: '+7 (999) 000-00-00', role: 'Владелец' }],
    );

    const currentData: ICheckinGuideInput = {
        addressDetails,
        routeDescription,
        parkingInfo,
        intercomCode,
        accessType,
        keyboxCode,
        keyboxLocation,
        smartLockInstructions,
        conciergeInstructions,
        customAccessInstructions,
        wifiSsid,
        wifiPassword,
        houseRules,
        appliancesGuide,
        wasteDisposal,
        emergencyContacts,
    };

    const handleAddContact = () => {
        setEmergencyContacts((prev) => [...prev, { name: '', phone: '', role: '' }]);
    };

    const handleRemoveContact = (index: number) => {
        setEmergencyContacts((prev) => prev.filter((_, i) => i !== index));
    };

    const handleContactChange = (index: number, field: keyof IEmergencyContact, value: string) => {
        setEmergencyContacts((prev) => {
            const copy = [...prev];
            copy[index] = { ...copy[index], [field]: value };
            return copy;
        });
    };

    const handleSave = async () => {
        setSaving(true);
        setStatusMsg(null);
        try {
            const saved = await CheckinGuidesService.saveGuide(listingId, currentData);
            setStatusMsg({ type: 'success', text: 'Инструкции по заселению успешно сохранены!' });
            onSaved?.(saved);
        } catch (err) {
            setStatusMsg({
                type: 'error',
                text: err instanceof Error ? err.message : 'Не удалось сохранить инструкции',
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className={styles.formRoot}>
            {/* Top Toolbar */}
            <div className={styles.topBar}>
                <div className={styles.modeSwitch}>
                    <button
                        type="button"
                        className={`${styles.modeTab} ${mode === 'edit' ? styles.modeTabActive : ''}`}
                        onClick={() => setMode('edit')}
                    >
                        ✏️ Редактирование
                    </button>
                    <button
                        type="button"
                        className={`${styles.modeTab} ${mode === 'preview' ? styles.modeTabActive : ''}`}
                        onClick={() => setMode('preview')}
                    >
                        📱 Предпросмотр для гостя
                    </button>
                </div>

                <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className={styles.saveBtn}
                >
                    {saving ? 'Сохранение...' : '💾 Сохранить инструкции'}
                </button>
            </div>

            {statusMsg && (
                <div
                    className={`${styles.statusMessage} ${
                        statusMsg.type === 'success' ? styles.statusSuccess : styles.statusError
                    }`}
                >
                    {statusMsg.type === 'success' ? '✅' : '⚠️'} {statusMsg.text}
                </div>
            )}

            {mode === 'preview' ? (
                <CheckinGuidePreview
                    data={currentData}
                    listingTitle={listingTitle}
                    listingAddress={listingAddress}
                />
            ) : (
                <>
                    {/* Navigation Tabs */}
                    <div className={styles.navTabs}>
                        <button
                            type="button"
                            className={`${styles.navTab} ${activeTab === 'arrival' ? styles.navTabActive : ''}`}
                            onClick={() => setActiveTab('arrival')}
                        >
                            📍 1. Маршрут и прибытие
                        </button>
                        <button
                            type="button"
                            className={`${styles.navTab} ${activeTab === 'access' ? styles.navTabActive : ''}`}
                            onClick={() => setActiveTab('access')}
                        >
                            🔐 2. Бесконтактный доступ
                        </button>
                        <button
                            type="button"
                            className={`${styles.navTab} ${activeTab === 'house' ? styles.navTabActive : ''}`}
                            onClick={() => setActiveTab('house')}
                        >
                            📋 3. Памятка и быт
                        </button>
                    </div>

                    {/* Tab 1: Маршрут и прибытие */}
                    {activeTab === 'arrival' && (
                        <div className={styles.section}>
                            <div>
                                <h3 className={styles.sectionTitle}>📍 Маршрут, подъезд и домофон</h3>
                                <p className={styles.sectionSubtitle}>
                                    Помогите гостю быстро сориентироваться на месте и без задержек зайти в подъезд.
                                </p>
                            </div>

                            <div className={styles.grid2}>
                                <div className={styles.field}>
                                    <label className={styles.label}>Подъезд, этаж, номер квартиры и ориентиры</label>
                                    <input
                                        type="text"
                                        className={styles.input}
                                        placeholder="Подъезд 2, этаж 4, кв. 42 (налево от лифта)"
                                        value={addressDetails}
                                        onChange={(e) => setAddressDetails(e.target.value)}
                                    />
                                    <span className={styles.hint}>
                                        Уточняющие детали, которые дополняют основной адрес дома.
                                    </span>
                                </div>

                                <div className={styles.field}>
                                    <label className={styles.label}>Код домофона (секретный доступ)</label>
                                    <input
                                        type="text"
                                        className={styles.input}
                                        placeholder="#4242 или звонок в кв. 42"
                                        value={intercomCode}
                                        onChange={(e) => setIntercomCode(e.target.value)}
                                    />
                                    <span className={styles.hint}>
                                        🔒 Этот код будет открыт гостю только ко времени заезда.
                                    </span>
                                </div>
                            </div>

                            <div className={styles.field}>
                                <label className={styles.label}>Как добраться от транспорта / ориентиры</label>
                                <textarea
                                    className={styles.textarea}
                                    placeholder="От метро «Арбатская» 5 минут пешком. Зайдите в арку дома 12, вход во двор через калитку..."
                                    value={routeDescription}
                                    onChange={(e) => setRouteDescription(e.target.value)}
                                    rows={3}
                                />
                            </div>

                            <div className={styles.field}>
                                <label className={styles.label}>Парковка для авто</label>
                                <textarea
                                    className={styles.textarea}
                                    placeholder="Бесплатная парковка во дворе под шлагбаумом. Для открытия шлагбаума позвоните по номеру..."
                                    value={parkingInfo}
                                    onChange={(e) => setParkingInfo(e.target.value)}
                                    rows={2}
                                />
                            </div>
                        </div>
                    )}

                    {/* Tab 2: Бесконтактный доступ */}
                    {activeTab === 'access' && (
                        <div className={styles.section}>
                            <div>
                                <h3 className={styles.sectionTitle}>🔐 Способ бесконтактного доступа</h3>
                                <p className={styles.sectionSubtitle}>
                                    Выберите способ, с помощью которого гость попадет в помещение без личной встречи.
                                </p>
                            </div>

                            <div className={styles.field}>
                                <label className={styles.label}>Тип доступа</label>
                                <div className={styles.accessTypesGrid}>
                                    {/* Keybox */}
                                    <div
                                        className={`${styles.accessTypeCard} ${
                                            accessType === 'keybox' ? styles.accessTypeCardSelected : ''
                                        }`}
                                        onClick={() => setAccessType('keybox')}
                                    >
                                        <div className={styles.accessTypeTitle}>📦 Мини-сейф (Keybox)</div>
                                        <div className={styles.accessTypeDesc}>
                                            Ключ находится в настенном кодовом сейфе возле двери или на этаже.
                                        </div>
                                    </div>

                                    {/* Smart lock */}
                                    <div
                                        className={`${styles.accessTypeCard} ${
                                            accessType === 'smart_lock' ? styles.accessTypeCardSelected : ''
                                        }`}
                                        onClick={() => setAccessType('smart_lock')}
                                    >
                                        <div className={styles.accessTypeTitle}>⚡ Электронный замок</div>
                                        <div className={styles.accessTypeDesc}>
                                            Умный IoT-замок с временным пин-кодом или мобильным ключом.
                                        </div>
                                    </div>

                                    {/* Concierge */}
                                    <div
                                        className={`${styles.accessTypeCard} ${
                                            accessType === 'concierge' ? styles.accessTypeCardSelected : ''
                                        }`}
                                        onClick={() => setAccessType('concierge')}
                                    >
                                        <div className={styles.accessTypeTitle}>👤 Консьерж / Охрана</div>
                                        <div className={styles.accessTypeDesc}>
                                            Ключ выдается консьержем на входе по фамилии или кодовому слову.
                                        </div>
                                    </div>

                                    {/* Custom */}
                                    <div
                                        className={`${styles.accessTypeCard} ${
                                            accessType === 'custom' ? styles.accessTypeCardSelected : ''
                                        }`}
                                        onClick={() => setAccessType('custom')}
                                    >
                                        <div className={styles.accessTypeTitle}>🛠️ Индивидуальный</div>
                                        <div className={styles.accessTypeDesc}>
                                            Особая инструкция передачи или альтернативный способ.
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Specific fields depending on accessType */}
                            {accessType === 'keybox' && (
                                <div className={styles.grid2}>
                                    <div className={styles.field}>
                                        <label className={styles.label}>Код от сейфа с ключами</label>
                                        <input
                                            type="text"
                                            className={styles.input}
                                            placeholder="например: 1984"
                                            value={keyboxCode}
                                            onChange={(e) => setKeyboxCode(e.target.value)}
                                        />
                                        <span className={styles.hint}>
                                            🔒 Код будет открыт гостю только ко времени заезда.
                                        </span>
                                    </div>
                                    <div className={styles.field}>
                                        <label className={styles.label}>Где расположен сейф</label>
                                        <input
                                            type="text"
                                            className={styles.input}
                                            placeholder="Справа от входной двери за декоративным щитком"
                                            value={keyboxLocation}
                                            onChange={(e) => setKeyboxLocation(e.target.value)}
                                        />
                                    </div>
                                </div>
                            )}

                            {accessType === 'smart_lock' && (
                                <div className={styles.field}>
                                    <label className={styles.label}>Инструкция по открытию умного замка</label>
                                    <textarea
                                        className={styles.textarea}
                                        placeholder="Коснитесь сенсорной панели для активации, введите персональный 6-значный код и нажмите #..."
                                        value={smartLockInstructions}
                                        onChange={(e) => setSmartLockInstructions(e.target.value)}
                                        rows={3}
                                    />
                                    <span className={styles.hint}>
                                        Инструкция будет дополнена автоматическим кодом из политики доступа IoT.
                                    </span>
                                </div>
                            )}

                            {accessType === 'concierge' && (
                                <div className={styles.field}>
                                    <label className={styles.label}>Инструкция для консьержа / охраны</label>
                                    <textarea
                                        className={styles.textarea}
                                        placeholder="Подойдите к стойке консьержа в подъезде 1, назовите номер квартиры 42 и вашу фамилию. Ключ уже оставлен в конверте."
                                        value={conciergeInstructions}
                                        onChange={(e) => setConciergeInstructions(e.target.value)}
                                        rows={3}
                                    />
                                </div>
                            )}

                            {accessType === 'custom' && (
                                <div className={styles.field}>
                                    <label className={styles.label}>Индивидуальная инструкция по доступу</label>
                                    <textarea
                                        className={styles.textarea}
                                        placeholder="Подробно опишите, как гостю получить доступ в квартиру..."
                                        value={customAccessInstructions}
                                        onChange={(e) => setCustomAccessInstructions(e.target.value)}
                                        rows={4}
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {/* Tab 3: Памятка и быт */}
                    {activeTab === 'house' && (
                        <div className={styles.section}>
                            <div>
                                <h3 className={styles.sectionTitle}>📋 Памятка для гостя, Wi-Fi и быт</h3>
                                <p className={styles.sectionSubtitle}>
                                    Предоставьте всю необходимую информацию для комфортного и безопасного проживания.
                                </p>
                            </div>

                            {/* Wi-Fi */}
                            <div className={styles.grid2}>
                                <div className={styles.field}>
                                    <label className={styles.label}>Имя сети Wi-Fi (SSID)</label>
                                    <input
                                        type="text"
                                        className={styles.input}
                                        placeholder="Home_Arbat_5G"
                                        value={wifiSsid}
                                        onChange={(e) => setWifiSsid(e.target.value)}
                                    />
                                </div>
                                <div className={styles.field}>
                                    <label className={styles.label}>Пароль от Wi-Fi</label>
                                    <input
                                        type="text"
                                        className={styles.input}
                                        placeholder="SecretWiFiPass2026"
                                        value={wifiPassword}
                                        onChange={(e) => setWifiPassword(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className={styles.field}>
                                <label className={styles.label}>Правила дома</label>
                                <textarea
                                    className={styles.textarea}
                                    placeholder="Соблюдайте тишину с 22:00 до 08:00. Курение строго запрещено. Без шумных вечеринок..."
                                    value={houseRules}
                                    onChange={(e) => setHouseRules(e.target.value)}
                                    rows={2}
                                />
                            </div>

                            <div className={styles.field}>
                                <label className={styles.label}>Инструкция по бытовой технике</label>
                                <textarea
                                    className={styles.textarea}
                                    placeholder="Кондиционер: пульт на тумбочке у ТВ. Бойлер: включен автоматически, регулятор температуры в ванной..."
                                    value={appliancesGuide}
                                    onChange={(e) => setAppliancesGuide(e.target.value)}
                                    rows={3}
                                />
                            </div>

                            <div className={styles.field}>
                                <label className={styles.label}>Вынос мусора</label>
                                <textarea
                                    className={styles.textarea}
                                    placeholder="Мусорные контейнеры расположены во дворе справа от выхода из арки..."
                                    value={wasteDisposal}
                                    onChange={(e) => setWasteDisposal(e.target.value)}
                                    rows={2}
                                />
                            </div>

                            {/* Emergency Contacts */}
                            <div className={styles.field}>
                                <label className={styles.label}>Экстренные контакты</label>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    {emergencyContacts.map((contact, idx) => (
                                        <div key={idx} className={styles.contactRow}>
                                            <input
                                                type="text"
                                                className={styles.input}
                                                placeholder="Имя / Служба"
                                                value={contact.name}
                                                onChange={(e) => handleContactChange(idx, 'name', e.target.value)}
                                            />
                                            <input
                                                type="text"
                                                className={styles.input}
                                                placeholder="Телефон"
                                                value={contact.phone}
                                                onChange={(e) => handleContactChange(idx, 'phone', e.target.value)}
                                            />
                                            <input
                                                type="text"
                                                className={styles.input}
                                                placeholder="Роль (напр. Владелец, УК)"
                                                value={contact.role || ''}
                                                onChange={(e) => handleContactChange(idx, 'role', e.target.value)}
                                            />
                                            {emergencyContacts.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveContact(idx)}
                                                    className={styles.removeBtn}
                                                    title="Удалить контакт"
                                                >
                                                    ✕
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                    <button
                                        type="button"
                                        onClick={handleAddContact}
                                        className={styles.addBtn}
                                    >
                                        + Добавить контакт
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};
