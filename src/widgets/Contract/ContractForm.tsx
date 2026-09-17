'use client';

import React, { useState } from 'react';
import type { IContract, IContractDraftInput, LegalMode } from '@/shared/types/contract';
import { ContractsService } from '@/shared/lib/contractsService';
import styles from './styles.module.scss';

interface ContractFormProps {
    contract: IContract;
    onSaveSuccess?: (updated: IContract) => void;
    onNext?: (updated: IContract) => void;
    readOnly?: boolean;
}

export const ContractForm: React.FC<ContractFormProps> = ({
    contract,
    onSaveSuccess,
    onNext,
    readOnly = false,
}) => {
    const [hostData, setHostData] = useState({
        fullName: contract.hostData?.fullName || '',
        phone: contract.hostData?.phone || '',
        email: contract.hostData?.email || '',
        legalMode: (contract.hostData?.legalMode || 'individual') as LegalMode,
        birthDate: contract.hostData?.birthDate || '',
        passportSeries: contract.hostData?.passportSeries || '',
        passportNumber: contract.hostData?.passportNumber || '',
        passportIssuedBy: contract.hostData?.passportIssuedBy || '',
        passportIssuedDate: contract.hostData?.passportIssuedDate || '',
        passportDepartmentCode: contract.hostData?.passportDepartmentCode || '',
        registrationAddress: contract.hostData?.registrationAddress || '',
        inn: contract.hostData?.inn || '',
        kpp: contract.hostData?.kpp || '',
    });

    const [tenantData, setTenantData] = useState({
        fullName: contract.tenantData?.fullName || '',
        phone: contract.tenantData?.phone || '',
        email: contract.tenantData?.email || contract.tenantEmail || '',
        birthDate: contract.tenantData?.birthDate || '',
        passportSeries: contract.tenantData?.passportSeries || '',
        passportNumber: contract.tenantData?.passportNumber || '',
        passportIssuedBy: contract.tenantData?.passportIssuedBy || '',
        passportIssuedDate: contract.tenantData?.passportIssuedDate || '',
        passportDepartmentCode: contract.tenantData?.passportDepartmentCode || '',
        registrationAddress: contract.tenantData?.registrationAddress || '',
    });

    const [propertyData, setPropertyData] = useState({
        title: contract.propertyData?.title || '',
        city: contract.propertyData?.city || '',
        address: contract.propertyData?.address || '',
        cadastralNumber: contract.propertyData?.cadastralNumber || '',
        propertyType: contract.propertyData?.propertyType || 'Квартира',
        area: contract.propertyData?.area ? String(contract.propertyData.area) : '',
        rooms: contract.propertyData?.rooms ? String(contract.propertyData.rooms) : '',
    });

    const [startDate, setStartDate] = useState(contract.startDate || '');
    const [endDate, setEndDate] = useState(contract.endDate || '');
    const [checkInTime, setCheckInTime] = useState(contract.checkInTime || '14:00');
    const [checkOutTime, setCheckOutTime] = useState(contract.checkOutTime || '12:00');

    const [price, setPrice] = useState(String(contract.price ?? ''));
    const [deposit, setDeposit] = useState(String(contract.deposit ?? '0'));
    const [prepayment, setPrepayment] = useState(String(contract.prepayment ?? '0'));
    const [paymentDay, setPaymentDay] = useState(String(contract.paymentDay || '5'));
    const [depositReturnDays, setDepositReturnDays] = useState(String(contract.depositReturnDays || '3'));

    const [utilitiesPolicy, setUtilitiesPolicy] = useState<'included' | 'meters' | 'fixed'>(
        contract.utilitiesPolicy || 'included'
    );
    const [utilitiesFixedAmount, setUtilitiesFixedAmount] = useState(
        contract.utilitiesFixedAmount ? String(contract.utilitiesFixedAmount) : ''
    );

    const [maxGuests, setMaxGuests] = useState(String(contract.maxGuests || '1'));
    const [petsPolicy, setPetsPolicy] = useState<'allowed' | 'not_allowed' | 'by_agreement'>(
        contract.petsPolicy || 'not_allowed'
    );
    const [smokingPolicy, setSmokingPolicy] = useState<'strictly_forbidden' | 'allowed_balcony'>(
        contract.smokingPolicy || 'strictly_forbidden'
    );
    const [specialConditions, setSpecialConditions] = useState(contract.specialConditions || '');
    const [inventoryItems, setInventoryItems] = useState(contract.inventoryItems || '');

    const [saving, setSaving] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const validate = (strict = false): string | null => {
        if (strict) {
            if (!hostData.fullName.trim()) return 'Укажите ФИО наймодателя (владельца)';
            if (!tenantData.fullName.trim()) return 'Укажите ФИО нанимателя (арендатора)';
            if (!propertyData.address.trim()) return 'Укажите адрес сдаваемого помещения';
        }

        if (startDate && endDate) {
            if (new Date(endDate) <= new Date(startDate)) {
                return 'Дата выезда должна быть позже даты заезда';
            }
        }

        if (price !== '' && (isNaN(Number(price)) || Number(price) < 0)) {
            return 'Стоимость проживания должна быть неотрицательным числом';
        }

        if (deposit !== '' && (isNaN(Number(deposit)) || Number(deposit) < 0)) {
            return 'Размер залога должен быть неотрицательным числом';
        }

        if (prepayment !== '' && (isNaN(Number(prepayment)) || Number(prepayment) < 0)) {
            return 'Размер предоплаты должен быть неотрицательным числом';
        }

        return null;
    };

    const buildDraftPayload = (): IContractDraftInput => ({
        hostData,
        tenantData,
        propertyData: {
            ...propertyData,
            area: propertyData.area ? Number(propertyData.area) : undefined,
            rooms: propertyData.rooms ? Number(propertyData.rooms) : undefined,
        },
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        checkInTime,
        checkOutTime,
        price: price !== '' ? Number(price) : 0,
        deposit: deposit !== '' ? Number(deposit) : 0,
        prepayment: prepayment !== '' ? Number(prepayment) : 0,
        paymentDay: paymentDay !== '' ? Number(paymentDay) : 5,
        depositReturnDays: depositReturnDays !== '' ? Number(depositReturnDays) : 3,
        utilitiesPolicy,
        utilitiesFixedAmount: utilitiesPolicy === 'fixed' && utilitiesFixedAmount !== '' ? Number(utilitiesFixedAmount) : 0,
        maxGuests: maxGuests !== '' ? Number(maxGuests) : 1,
        petsPolicy,
        smokingPolicy,
        specialConditions: specialConditions.trim() || null,
        inventoryItems: inventoryItems.trim() || null,
    });

    const handleSave = async (isNext = false) => {
        setError(null);
        setSuccessMessage(null);

        const valErr = validate(isNext);
        if (valErr) {
            setError(valErr);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }

        setSaving(true);
        try {
            const payload = buildDraftPayload();
            const updated = await ContractsService.updateDraft(contract.id, payload);
            setSuccessMessage('Параметры договора успешно сохранены');
            setTimeout(() => setSuccessMessage(null), 4000);
            if (isNext && onNext) {
                onNext(updated);
            } else if (onSaveSuccess) {
                onSaveSuccess(updated);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Не удалось сохранить параметры договора');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <form
            className={styles.formRoot}
            onSubmit={(e) => {
                e.preventDefault();
                void handleSave(false);
            }}
        >
            {error && <div className={styles.errorBanner}>{error}</div>}
            {successMessage && <div className={styles.successBanner}>{successMessage}</div>}

            {/* 1. Стороны договора */}
            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>1. Стороны договора найма</h2>
                <p className={styles.sectionSubtitle}>
                    Реквизиты и паспортные данные участников сделки для включения в договор
                </p>

                {/* Наймодатель */}
                <div className={styles.subBlock}>
                    <h3 className={styles.subBlockTitle}>Наймодатель (Владелец)</h3>
                    <div className={styles.grid2}>
                        <div className={styles.field}>
                            <label className={styles.label}>ФИО полностью *</label>
                            <input
                                type="text"
                                className={styles.input}
                                value={hostData.fullName}
                                onChange={(e) => setHostData({ ...hostData, fullName: e.target.value })}
                                placeholder="Иванов Иван Иванович"
                                disabled={readOnly}
                                required
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.label}>Юридический статус</label>
                            <select
                                className={styles.select}
                                value={hostData.legalMode}
                                onChange={(e) => setHostData({ ...hostData, legalMode: e.target.value as LegalMode })}
                                disabled={readOnly}
                            >
                                <option value="individual">Физическое лицо</option>
                                <option value="self_employed">Самозанятый (НПД)</option>
                                <option value="ip">Индивидуальный предприниматель (ИП)</option>
                                <option value="ooo">Юридическое лицо (ООО)</option>
                            </select>
                        </div>
                    </div>

                    <div className={styles.grid2}>
                        <div className={styles.field}>
                            <label className={styles.label}>Телефон</label>
                            <input
                                type="tel"
                                className={styles.input}
                                value={hostData.phone}
                                onChange={(e) => setHostData({ ...hostData, phone: e.target.value })}
                                placeholder="+7 (999) 000-00-00"
                                disabled={readOnly}
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.label}>Email</label>
                            <input
                                type="email"
                                className={styles.input}
                                value={hostData.email}
                                onChange={(e) => setHostData({ ...hostData, email: e.target.value })}
                                placeholder="owner@example.com"
                                disabled={readOnly}
                            />
                        </div>
                    </div>

                    <div className={styles.grid4}>
                        <div className={styles.field}>
                            <label className={styles.label}>Серия паспорта</label>
                            <input
                                type="text"
                                maxLength={4}
                                className={styles.input}
                                value={hostData.passportSeries}
                                onChange={(e) => setHostData({ ...hostData, passportSeries: e.target.value })}
                                placeholder="1234"
                                disabled={readOnly}
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.label}>Номер паспорта</label>
                            <input
                                type="text"
                                maxLength={6}
                                className={styles.input}
                                value={hostData.passportNumber}
                                onChange={(e) => setHostData({ ...hostData, passportNumber: e.target.value })}
                                placeholder="567890"
                                disabled={readOnly}
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.label}>Код подразделения</label>
                            <input
                                type="text"
                                maxLength={7}
                                className={styles.input}
                                value={hostData.passportDepartmentCode}
                                onChange={(e) => setHostData({ ...hostData, passportDepartmentCode: e.target.value })}
                                placeholder="770-001"
                                disabled={readOnly}
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.label}>Дата выдачи</label>
                            <input
                                type="date"
                                className={styles.input}
                                value={hostData.passportIssuedDate}
                                onChange={(e) => setHostData({ ...hostData, passportIssuedDate: e.target.value })}
                                disabled={readOnly}
                            />
                        </div>
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label}>Кем выдан паспорт</label>
                        <input
                            type="text"
                            className={styles.input}
                            value={hostData.passportIssuedBy}
                            onChange={(e) => setHostData({ ...hostData, passportIssuedBy: e.target.value })}
                            placeholder="ГУ МВД России по г. Москве"
                            disabled={readOnly}
                        />
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label}>Адрес постоянной регистрации</label>
                        <input
                            type="text"
                            className={styles.input}
                            value={hostData.registrationAddress}
                            onChange={(e) => setHostData({ ...hostData, registrationAddress: e.target.value })}
                            placeholder="г. Москва, ул. Примерная, д. 1, кв. 10"
                            disabled={readOnly}
                        />
                    </div>

                    {(hostData.legalMode === 'ip' || hostData.legalMode === 'ooo' || hostData.legalMode === 'self_employed') && (
                        <div className={styles.grid2}>
                            <div className={styles.field}>
                                <label className={styles.label}>ИНН</label>
                                <input
                                    type="text"
                                    className={styles.input}
                                    value={hostData.inn}
                                    onChange={(e) => setHostData({ ...hostData, inn: e.target.value })}
                                    placeholder="12-значный для ИП/самозанятого, 10-значный для ООО"
                                    disabled={readOnly}
                                />
                            </div>
                            {hostData.legalMode === 'ooo' && (
                                <div className={styles.field}>
                                    <label className={styles.label}>КПП</label>
                                    <input
                                        type="text"
                                        className={styles.input}
                                        value={hostData.kpp}
                                        onChange={(e) => setHostData({ ...hostData, kpp: e.target.value })}
                                        placeholder="9 цифр"
                                        disabled={readOnly}
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Наниматель */}
                <div className={styles.subBlock}>
                    <h3 className={styles.subBlockTitle}>Наниматель (Арендатор)</h3>
                    <div className={styles.grid2}>
                        <div className={styles.field}>
                            <label className={styles.label}>ФИО полностью *</label>
                            <input
                                type="text"
                                className={styles.input}
                                value={tenantData.fullName}
                                onChange={(e) => setTenantData({ ...tenantData, fullName: e.target.value })}
                                placeholder="Петров Петр Петрович"
                                disabled={readOnly}
                                required
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.label}>Дата рождения</label>
                            <input
                                type="date"
                                className={styles.input}
                                value={tenantData.birthDate}
                                onChange={(e) => setTenantData({ ...tenantData, birthDate: e.target.value })}
                                disabled={readOnly}
                            />
                        </div>
                    </div>

                    <div className={styles.grid2}>
                        <div className={styles.field}>
                            <label className={styles.label}>Телефон</label>
                            <input
                                type="tel"
                                className={styles.input}
                                value={tenantData.phone}
                                onChange={(e) => setTenantData({ ...tenantData, phone: e.target.value })}
                                placeholder="+7 (999) 000-00-00"
                                disabled={readOnly}
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.label}>Email</label>
                            <input
                                type="email"
                                className={styles.input}
                                value={tenantData.email}
                                onChange={(e) => setTenantData({ ...tenantData, email: e.target.value })}
                                placeholder="tenant@example.com"
                                disabled={readOnly}
                            />
                        </div>
                    </div>

                    <div className={styles.grid4}>
                        <div className={styles.field}>
                            <label className={styles.label}>Серия паспорта</label>
                            <input
                                type="text"
                                maxLength={4}
                                className={styles.input}
                                value={tenantData.passportSeries}
                                onChange={(e) => setTenantData({ ...tenantData, passportSeries: e.target.value })}
                                placeholder="4321"
                                disabled={readOnly}
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.label}>Номер паспорта</label>
                            <input
                                type="text"
                                maxLength={6}
                                className={styles.input}
                                value={tenantData.passportNumber}
                                onChange={(e) => setTenantData({ ...tenantData, passportNumber: e.target.value })}
                                placeholder="098765"
                                disabled={readOnly}
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.label}>Код подразделения</label>
                            <input
                                type="text"
                                maxLength={7}
                                className={styles.input}
                                value={tenantData.passportDepartmentCode}
                                onChange={(e) => setTenantData({ ...tenantData, passportDepartmentCode: e.target.value })}
                                placeholder="780-002"
                                disabled={readOnly}
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.label}>Дата выдачи</label>
                            <input
                                type="date"
                                className={styles.input}
                                value={tenantData.passportIssuedDate}
                                onChange={(e) => setTenantData({ ...tenantData, passportIssuedDate: e.target.value })}
                                disabled={readOnly}
                            />
                        </div>
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label}>Кем выдан паспорт</label>
                        <input
                            type="text"
                            className={styles.input}
                            value={tenantData.passportIssuedBy}
                            onChange={(e) => setTenantData({ ...tenantData, passportIssuedBy: e.target.value })}
                            placeholder="Отделом УФМС России..."
                            disabled={readOnly}
                        />
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label}>Адрес регистрации по паспорту</label>
                        <input
                            type="text"
                            className={styles.input}
                            value={tenantData.registrationAddress}
                            onChange={(e) => setTenantData({ ...tenantData, registrationAddress: e.target.value })}
                            placeholder="г. Санкт-Петербург, Невский пр., д. 50, кв. 15"
                            disabled={readOnly}
                        />
                    </div>
                </div>
            </section>

            {/* 2. Предмет договора (Помещение) */}
            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>2. Предмет договора (Помещение)</h2>
                <div className={styles.grid2}>
                    <div className={styles.field}>
                        <label className={styles.label}>Название объекта *</label>
                        <input
                            type="text"
                            className={styles.input}
                            value={propertyData.title}
                            onChange={(e) => setPropertyData({ ...propertyData, title: e.target.value })}
                            placeholder="Уютная 2-комнатная квартира в центре"
                            disabled={readOnly}
                            required
                        />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Тип помещения</label>
                        <select
                            className={styles.select}
                            value={propertyData.propertyType}
                            onChange={(e) => setPropertyData({ ...propertyData, propertyType: e.target.value })}
                            disabled={readOnly}
                        >
                            <option value="Квартира">Квартира</option>
                            <option value="Апартаменты">Апартаменты</option>
                            <option value="Комната">Комната</option>
                            <option value="Дом / Коттедж">Дом / Коттедж</option>
                        </select>
                    </div>
                </div>

                <div className={styles.grid2}>
                    <div className={styles.field}>
                        <label className={styles.label}>Город *</label>
                        <input
                            type="text"
                            className={styles.input}
                            value={propertyData.city}
                            onChange={(e) => setPropertyData({ ...propertyData, city: e.target.value })}
                            placeholder="Москва"
                            disabled={readOnly}
                            required
                        />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Адрес (улица, дом, квартира) *</label>
                        <input
                            type="text"
                            className={styles.input}
                            value={propertyData.address}
                            onChange={(e) => setPropertyData({ ...propertyData, address: e.target.value })}
                            placeholder="ул. Ленина, д. 10, кв. 25"
                            disabled={readOnly}
                            required
                        />
                    </div>
                </div>

                <div className={styles.grid3}>
                    <div className={styles.field}>
                        <label className={styles.label}>Кадастровый номер (при наличии)</label>
                        <input
                            type="text"
                            className={styles.input}
                            value={propertyData.cadastralNumber}
                            onChange={(e) => setPropertyData({ ...propertyData, cadastralNumber: e.target.value })}
                            placeholder="77:01:0001001:1234"
                            disabled={readOnly}
                        />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Площадь (м²)</label>
                        <input
                            type="number"
                            min="1"
                            className={styles.input}
                            value={propertyData.area}
                            onChange={(e) => setPropertyData({ ...propertyData, area: e.target.value })}
                            placeholder="54"
                            disabled={readOnly}
                        />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Количество комнат</label>
                        <input
                            type="number"
                            min="1"
                            className={styles.input}
                            value={propertyData.rooms}
                            onChange={(e) => setPropertyData({ ...propertyData, rooms: e.target.value })}
                            placeholder="2"
                            disabled={readOnly}
                        />
                    </div>
                </div>
            </section>

            {/* 3. Сроки найма */}
            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>3. Сроки найма и порядок заезда</h2>
                <div className={styles.grid2}>
                    <div className={styles.field}>
                        <label className={styles.label}>Дата заезда (начала найма) *</label>
                        <input
                            type="date"
                            className={styles.input}
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            disabled={readOnly}
                            required
                        />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Дата выезда (окончания найма) *</label>
                        <input
                            type="date"
                            className={styles.input}
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            disabled={readOnly}
                            required
                        />
                    </div>
                </div>

                <div className={styles.grid2}>
                    <div className={styles.field}>
                        <label className={styles.label}>Время заезда (с которого доступно заселение)</label>
                        <input
                            type="time"
                            className={styles.input}
                            value={checkInTime}
                            onChange={(e) => setCheckInTime(e.target.value)}
                            disabled={readOnly}
                        />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Время выезда (расчётный час освобождения)</label>
                        <input
                            type="time"
                            className={styles.input}
                            value={checkOutTime}
                            onChange={(e) => setCheckOutTime(e.target.value)}
                            disabled={readOnly}
                        />
                    </div>
                </div>
            </section>

            {/* 4. Финансовые условия и порядок расчетов */}
            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>4. Финансовые условия и порядок расчетов</h2>
                <div className={styles.grid3}>
                    <div className={styles.field}>
                        <label className={styles.label}>Арендная плата (₽/месяц) *</label>
                        <input
                            type="number"
                            min="0"
                            className={styles.input}
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                            placeholder="50000"
                            disabled={readOnly}
                            required
                        />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>День оплаты (число каждого месяца)</label>
                        <input
                            type="number"
                            min="1"
                            max="31"
                            className={styles.input}
                            value={paymentDay}
                            onChange={(e) => setPaymentDay(e.target.value)}
                            placeholder="5"
                            disabled={readOnly}
                        />
                        <span className={styles.helperText}>Например, до 5-го числа</span>
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Обеспечительный платёж / Залог (₽)</label>
                        <input
                            type="number"
                            min="0"
                            className={styles.input}
                            value={deposit}
                            onChange={(e) => setDeposit(e.target.value)}
                            placeholder="25000"
                            disabled={readOnly}
                        />
                    </div>
                </div>

                <div className={styles.grid2}>
                    <div className={styles.field}>
                        <label className={styles.label}>Срок возврата залога (рабочих дней после выезда)</label>
                        <input
                            type="number"
                            min="1"
                            max="30"
                            className={styles.input}
                            value={depositReturnDays}
                            onChange={(e) => setDepositReturnDays(e.target.value)}
                            placeholder="3"
                            disabled={readOnly}
                        />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Предоплата (₽)</label>
                        <input
                            type="number"
                            min="0"
                            className={styles.input}
                            value={prepayment}
                            onChange={(e) => setPrepayment(e.target.value)}
                            placeholder="0"
                            disabled={readOnly}
                        />
                    </div>
                </div>

                <div className={styles.grid2}>
                    <div className={styles.field}>
                        <label className={styles.label}>Коммунальные платежи</label>
                        <select
                            className={styles.select}
                            value={utilitiesPolicy}
                            onChange={(e) => setUtilitiesPolicy(e.target.value as any)}
                            disabled={readOnly}
                        >
                            <option value="included">Включены в стоимость аренды</option>
                            <option value="meters">Оплачиваются отдельно по показаниям счётчиков</option>
                            <option value="fixed">Фиксированная доплата сверх аренды</option>
                        </select>
                    </div>
                    {utilitiesPolicy === 'fixed' && (
                        <div className={styles.field}>
                            <label className={styles.label}>Сумма фиксированной доплаты (₽/мес)</label>
                            <input
                                type="number"
                                min="0"
                                className={styles.input}
                                value={utilitiesFixedAmount}
                                onChange={(e) => setUtilitiesFixedAmount(e.target.value)}
                                placeholder="5000"
                                disabled={readOnly}
                            />
                        </div>
                    )}
                </div>
            </section>

            {/* 5. Правила проживания и особые условия */}
            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>5. Правила проживания и особые условия</h2>
                <div className={styles.grid3}>
                    <div className={styles.field}>
                        <label className={styles.label}>Максимально число проживающих</label>
                        <input
                            type="number"
                            min="1"
                            max="20"
                            className={styles.input}
                            value={maxGuests}
                            onChange={(e) => setMaxGuests(e.target.value)}
                            disabled={readOnly}
                        />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Проживание с животными</label>
                        <select
                            className={styles.select}
                            value={petsPolicy}
                            onChange={(e) => setPetsPolicy(e.target.value as any)}
                            disabled={readOnly}
                        >
                            <option value="not_allowed">Запрещено</option>
                            <option value="allowed">Разрешено</option>
                            <option value="by_agreement">По предварительному согласованию</option>
                        </select>
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Курение в помещении</label>
                        <select
                            className={styles.select}
                            value={smokingPolicy}
                            onChange={(e) => setSmokingPolicy(e.target.value as any)}
                            disabled={readOnly}
                        >
                            <option value="strictly_forbidden">Строго запрещено</option>
                            <option value="allowed_balcony">Разрешено только на балконе</option>
                        </select>
                    </div>
                </div>

                <div className={styles.field}>
                    <label className={styles.label}>Особые условия и правила</label>
                    <textarea
                        className={styles.textarea}
                        value={specialConditions}
                        onChange={(e) => setSpecialConditions(e.target.value)}
                        placeholder="Например: Соблюдение режима тишины с 22:00 до 08:00. Запрет на проведение шумных вечеринок."
                        disabled={readOnly}
                        rows={3}
                    />
                </div>

                <div className={styles.field}>
                    <label className={styles.label}>Опись ценного имущества (кратко)</label>
                    <textarea
                        className={styles.textarea}
                        value={inventoryItems}
                        onChange={(e) => setInventoryItems(e.target.value)}
                        placeholder="Например: Стиральная машина Bosch, Холодильник Samsung, Телевизор LG 55'', Двуспальная кровать с ортопедическим матрасом."
                        disabled={readOnly}
                        rows={3}
                    />
                </div>
            </section>

            {!readOnly && (
                <div className={styles.footerActions}>
                    <button
                        type="submit"
                        disabled={saving}
                        className={styles.secondaryBtn}
                    >
                        {saving ? 'Сохранение...' : 'Сохранить черновик'}
                    </button>

                    <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSave(true)}
                        className={styles.primaryBtn}
                    >
                        {saving ? 'Сохранение...' : 'Далее: перейти к генерации договора →'}
                    </button>
                </div>
            )}
        </form>
    );
};
