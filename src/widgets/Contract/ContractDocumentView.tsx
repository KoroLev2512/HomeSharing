'use client';

import React from 'react';
import type { IContract } from '@/shared/types/contract';
import { formatMoneyWithWords } from '@/shared/utils/numberToWordsRu';
import styles from './ContractDocumentView.module.scss';

interface ContractDocumentViewProps {
    contract: IContract;
}

export const ContractDocumentView: React.FC<ContractDocumentViewProps> = ({ contract }) => {
    const host = contract.hostData || {};
    const tenant = contract.tenantData || {};
    const prop = contract.propertyData || {};

    const hostLegalPrefix = host.legalMode === 'ip'
        ? `Индивидуальный предприниматель (ОГРНИП/ИНН ${host.inn || '—'})`
        : host.legalMode === 'self_employed'
        ? `Самозанятый гражданин (плательщик НПД, ИНН ${host.inn || '—'})`
        : 'Гражданин(ка) РФ';

    const city = prop.city || 'г. Москва';
    const contractDate = contract.createdAt
        ? new Date(contract.createdAt).toLocaleDateString('ru-RU', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
          })
        : new Date().toLocaleDateString('ru-RU', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
          });

    const startFormatted = contract.startDate
        ? new Date(contract.startDate).toLocaleDateString('ru-RU', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
          })
        : '«___» ________ 20__ г.';

    const endFormatted = contract.endDate
        ? new Date(contract.endDate).toLocaleDateString('ru-RU', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
          })
        : '«___» ________ 20__ г.';

    const utilitiesText = contract.utilitiesPolicy === 'included'
        ? 'Коммунальные услуги и потребленные ресурсы (электроэнергия, водоснабжение, водоотведение) включены в размер платы за наем Помещения.'
        : contract.utilitiesPolicy === 'meters'
        ? 'Оплата фактически потребленных коммунальных ресурсов (электроэнергия, горячее и холодное водоснабжение, водоотведение) осуществляется Нанимателем дополнительно по показаниям приборов индивидуального учета (счетчиков).'
        : `Коммунальные услуги оплачиваются Нанимателем дополнительно сверх платы за наем в фиксированном размере ${contract.utilitiesFixedAmount ? contract.utilitiesFixedAmount.toLocaleString('ru-RU') : '0'} руб. в месяц.`;

    const petsText = contract.petsPolicy === 'not_allowed'
        ? 'Содержание любых домашних животных в Помещении категорически запрещено.'
        : contract.petsPolicy === 'allowed'
        ? 'Содержание домашних животных в Помещении разрешено при условии соблюдения чистоты и сохранности имущества.'
        : 'Содержание домашних животных в Помещении допускается исключительно по предварительному согласованию с Наймодателем.';

    const smokingText = contract.smokingPolicy === 'strictly_forbidden'
        ? 'Курение любых табачных изделий, кальянов, электронных сигарет, систем нагревания табака и вейпов в Помещении строго запрещено.'
        : 'Курение допускается исключительно на открытом балконе при закрытой балконной двери.';

    const hostPassportText = host.passportSeries && host.passportNumber
        ? `паспорт: серия ${host.passportSeries} № ${host.passportNumber}, выдан ${host.passportIssuedDate || '—'} кем: ${host.passportIssuedBy || '—'}${host.passportDepartmentCode ? `, код подразделения: ${host.passportDepartmentCode}` : ''}`
        : 'паспортные данные не указаны';

    const tenantPassportText = tenant.passportSeries && tenant.passportNumber
        ? `паспорт: серия ${tenant.passportSeries} № ${tenant.passportNumber}, выдан ${tenant.passportIssuedDate || '—'} кем: ${tenant.passportIssuedBy || '—'}${tenant.passportDepartmentCode ? `, код подразделения: ${tenant.passportDepartmentCode}` : ''}`
        : 'паспортные данные не указаны';

    return (
        <article className={styles.documentSheet}>
            {(contract.status === 'declined' || contract.status === 'cancelled' || contract.status === 'terminated') && (
                <div className={styles.cancelledBanner}>
                    <div className={styles.cancelledTitle}>
                        {contract.status === 'declined'
                            ? 'ДОГОВОР АННУЛИРОВАН — ОТКАЗ ОТ ПОДПИСАНИЯ'
                            : contract.status === 'terminated'
                            ? 'ДОГОВОР ДОСРОЧНО РАСТОРГНУТ'
                            : 'ДОГОВОР РАСТОРГНУТ — ЗАСЕЛЕНИЕ ОТМЕНЕНО'}
                    </div>
                    {contract.terminationData && (
                        <div className={styles.cancelledMeta}>
                            Инициатор: {contract.terminationData.terminatedByRole === 'host' ? 'Наймодатель' : 'Наниматель'} • Причина: {contract.terminationData.reason}
                            {contract.terminationData.comment ? ` («${contract.terminationData.comment}»)` : ''} • Дата: {new Date(contract.terminationData.terminatedAt).toLocaleString('ru-RU')}
                        </div>
                    )}
                    {contract.cancellationData && !contract.terminationData && (
                        <div className={styles.cancelledMeta}>
                            Инициатор: {contract.cancellationData.cancelledByRole === 'host' ? 'Наймодатель' : 'Наниматель'} • Причина: {contract.cancellationData.reason}
                            {contract.cancellationData.comment ? ` («${contract.cancellationData.comment}»)` : ''} • Дата: {new Date(contract.cancellationData.cancelledAt).toLocaleString('ru-RU')}
                        </div>
                    )}
                </div>
            )}

            {contract.status === 'active' && (
                <div className={styles.cancelledBanner} style={{ borderColor: '#86efac', background: '#f0fdf4', color: '#166534' }}>
                    <div className={styles.cancelledTitle} style={{ color: '#15803d' }}>
                        ДОГОВОР НАЙМА ДЕЙСТВУЕТ
                    </div>
                    <div className={styles.cancelledMeta} style={{ color: '#166534' }}>
                        Период найма: с {new Date(contract.startDate).toLocaleDateString('ru-RU')} по {new Date(contract.endDate).toLocaleDateString('ru-RU')} • Статус: Проживание
                    </div>
                </div>
            )}

            {contract.status === 'completed' && (
                <div className={styles.cancelledBanner} style={{ borderColor: '#cbd5e1', background: '#f8fafc', color: '#475569' }}>
                    <div className={styles.cancelledTitle} style={{ color: '#0f172a' }}>
                        ДОГОВОР НАЙМА ЗАВЕРШЁН
                    </div>
                    {contract.completionData && (
                        <div className={styles.cancelledMeta} style={{ color: '#64748b' }}>
                            Дата завершения: {new Date(contract.completionData.completedAt).toLocaleString('ru-RU')} • Возврат залога: {contract.completionData.returnDepositConfirmed ? 'Произведен' : 'Согласно договоренностям'}
                            {contract.completionData.note ? ` • «${contract.completionData.note}»` : ''}
                        </div>
                    )}
                </div>
            )}

            {/* 1. Заголовок документа */}
            <header className={styles.docHeader}>
                <h1 className={styles.docTitle}>ДОГОВОР НАЙМА ЖИЛОГО ПОМЕЩЕНИЯ</h1>
                <div className={styles.docSubNumber}>
                    {contract.contractNumber ? `№ ${contract.contractNumber}` : '№ HS-2026-XXXXX'}
                </div>
                <div className={styles.metaRow}>
                    <span>{city}</span>
                    <span>{contractDate}</span>
                </div>
            </header>

            {/* 2. Преамбула */}
            <p className={styles.preamble}>
                <strong>{hostLegalPrefix} {host.fullName || 'Наймодатель'}</strong>, {hostPassportText},
                зарегистрированный(ая) по адресу: {host.registrationAddress || 'адрес регистрации не указан'}
                {host.inn ? `, ИНН: ${host.inn}` : ''}, именуемый(ая) в дальнейшем <strong>«Наймодатель»</strong>, с одной стороны, и
            </p>
            <p className={styles.preamble}>
                <strong>Гражданин(ка) {tenant.fullName || 'Наниматель'}</strong>, {tenantPassportText},
                зарегистрированный(ая) по адресу: {tenant.registrationAddress || 'адрес регистрации не указан'},
                именуемый(ая) в дальнейшем <strong>«Наниматель»</strong>, с другой стороны,
                совместно именуемые в дальнейшем «Стороны», а по отдельности — «Сторона», заключили настоящий Договор о нижеследующем:
            </p>

            {/* 3. Разделы договора */}
            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>1. Предмет договора</h2>
                <p className={styles.clause}>
                    1.1. Наймодатель передает, а Наниматель принимает во временное возмездное владение и пользование
                    для проживания изолированное жилое помещение (далее — «Помещение»): {prop.propertyType || 'жилое помещение'},
                    расположенное по адресу: <strong>{prop.address || 'Адрес не указан'}{prop.city ? `, ${prop.city}` : ''}</strong>
                    {prop.cadastralNumber ? `, кадастровый номер: ${prop.cadastralNumber}` : ''}
                    {prop.area ? `, общей площадью: ${prop.area} кв. м` : ''}
                    {prop.rooms ? `, количество комнат: ${prop.rooms}` : ''}.
                </p>
                <p className={styles.clause}>
                    1.2. Наймодатель гарантирует, что на момент заключения настоящего Договора Помещение не заложено, не арестовано,
                    не состоит в споре, не обременено правами третьих лиц, пригодно для постоянного проживания и отвечает установленным
                    санитарным и техническим нормам.
                </p>
                <p className={styles.clause}>
                    1.3. Помещение предоставляется Нанимателю исключительно для личного проживания. Использование Помещения в коммерческих,
                    производственных или иных целях категорически запрещено.
                </p>
            </section>

            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>2. Срок найма и порядок передачи помещения</h2>
                <p className={styles.clause}>
                    2.1. Срок найма Помещения устанавливается <strong>с {startFormatted} по {endFormatted}</strong> включительно.
                </p>
                <p className={styles.clause}>
                    2.2. Время заселения (заезда) в первый день срока найма — <strong>не ранее {contract.checkInTime || '14:00'}</strong>.
                    Время освобождения Помещения (выезда) в последний день срока найма — <strong>не позднее {contract.checkOutTime || '12:00'}</strong>.
                </p>
                <p className={styles.clause}>
                    2.3. Помещение, а также находящееся в нем имущество и оборудование передаются Нанимателю по Передаточному акту
                    (Описи имущества), являющемуся неотъемлемой частью настоящего Договора.
                </p>
            </section>

            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>3. Плата за наем и порядок расчётов</h2>
                <p className={styles.clause}>
                    3.1. Плата за наем Помещения составляет <strong>{formatMoneyWithWords(contract.price || 0)}</strong> в месяц.
                    Указанный размер платы является фиксированным и изменению в одностороннем порядке в течение срока действия настоящего Договора не подлежит.
                </p>
                <p className={styles.clause}>
                    3.2. Оплата производится Нанимателем ежемесячно авансовым платежом <strong>не позднее {contract.paymentDay || 5}-го числа</strong>
                    каждого расчетного месяца путем перечисления денежных средств по реквизитам Наймодателя либо через платежную систему платформы.
                </p>
                {contract.deposit > 0 && (
                    <p className={styles.clause}>
                        3.3. В качестве обеспечения надлежащего исполнения обязательств по сохранности имущества и оплате Наниматель вносит
                        обеспечительный платеж (залог) в размере <strong>{formatMoneyWithWords(contract.deposit)}</strong>.
                    </p>
                )}
                {contract.deposit > 0 && (
                    <p className={styles.clause}>
                        3.4. Обеспечительный платеж подлежит возврату Нанимателю в течение <strong>{contract.depositReturnDays || 3} рабочих дней</strong>
                        после прекращения настоящего Договора, освобождения Помещения и подписания акта возврата при отсутствии материальных претензий и задолженностей.
                    </p>
                )}
                {contract.prepayment > 0 && (
                    <p className={styles.clause}>
                        3.5. Предоплата при бронировании и заключении Договора составляет <strong>{formatMoneyWithWords(contract.prepayment)}</strong>
                        и засчитывается в счет платы за первый период найма.
                    </p>
                )}
                <p className={styles.clause}>
                    3.6. Порядок оплаты коммунальных услуг: {utilitiesText}
                </p>
            </section>

            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>4. Права и обязанности Сторон</h2>
                <p className={styles.clause}>
                    4.1. <strong>Наниматель обязуется:</strong> бережно относиться к Помещению и находящемуся в нем имуществу; соблюдать правила
                    пожарной безопасности, санитарно-эпидемиологические требования и режим тишины, установленный законодательством;
                    незамедлительно извещать Наймодателя обо всех аварийных и нештатных ситуациях; не производить переустройство,
                    перепланировку или ремонт без предварительного письменного согласия Наймодателя.
                </p>
                <p className={styles.clause}>
                    4.2. Наниматель не имеет права передавать Помещение в поднаем (субаренду) либо передавать свои права по настоящему Договору
                    третьим лицам без письменного согласия Наймодателя.
                </p>
                <p className={styles.clause}>
                    4.3. <strong>Наймодатель имеет право:</strong> осуществлять проверку порядка использования и сохранности Помещения не чаще
                    одного раза в месяц, уведомив Нанимателя не менее чем за 24 часа до визита; требовать возмещения ущерба, причиненного виновными
                    действиями Нанимателя либо проживающих с ним лиц.
                </p>
            </section>

            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>5. Правила проживания и особые условия</h2>
                <p className={styles.clause}>
                    5.1. Максимальное количество одновременно проживающих в Помещении лиц: <strong>не более {contract.maxGuests || 1} чел.</strong>
                </p>
                <p className={styles.clause}>
                    5.2. Домашние животные: {petsText}
                </p>
                <p className={styles.clause}>
                    5.3. Курение: {smokingText}
                </p>
                {contract.specialConditions && (
                    <p className={styles.clause}>
                        5.4. Дополнительные условия: <em>{contract.specialConditions}</em>
                    </p>
                )}
            </section>

            {contract.inventoryItems && (
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>6. Опись передаваемого имущества (Приложение)</h2>
                    <p className={styles.clause}>
                        6.1. В Помещении находится следующее имущество, мебель и бытовая техника, передаваемые Нанимателю в исправном состоянии:
                    </p>
                    <p className={styles.clause} style={{ paddingLeft: '1rem', fontStyle: 'italic' }}>
                        {contract.inventoryItems}
                    </p>
                </section>
            )}

            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>
                    {contract.inventoryItems ? '7' : '6'}. Ответственность Сторон и расторжение договора
                </h2>
                <p className={styles.clause}>
                    7.1. За нарушение сроков внесения платы за наем Наниматель уплачивает Наймодателю неустойку в размере 0.1% от суммы
                    задолженности за каждый календарный день просрочки.
                </p>
                <p className={styles.clause}>
                    7.2. Каждая из Сторон вправе в одностороннем порядке расторгнуть настоящий Договор, письменно уведомив другую Сторону
                    не менее чем за 30 (тридцать) календарных дней до предполагаемой даты расторжения.
                </p>
            </section>

            <section className={styles.section}>
                <h2 className={styles.sectionTitle}>
                    {contract.inventoryItems ? '8' : '7'}. Порядок подписания и юридическая сила
                </h2>
                <p className={styles.clause}>
                    8.1. Настоящий Договор составлен в форме электронного документа и подписывается Сторонами с использованием простой
                    электронной подписи (ПЭП) в информационной системе HomeSharing в соответствии с Федеральным законом от 06.04.2011 № 63-ФЗ
                    «Об электронной подписи».
                </p>
                <p className={styles.clause}>
                    8.2. Стороны признают юридическую силу документов, подписанных ПЭП, равной силе документов на бумажном носителе, скрепленных
                    собственноручными подписями.
                </p>
            </section>

            {/* 4. Реквизиты и подписи Сторон */}
            <footer className={styles.signaturesGrid}>
                {/* Наймодатель */}
                <div className={styles.partyColumn}>
                    <h3 className={styles.partyRoleTitle}>Наймодатель</h3>
                    <div className={styles.partyDetails}>
                        <div><strong>{host.fullName || '—'}</strong></div>
                        <div>{hostLegalPrefix}</div>
                        <div>{hostPassportText}</div>
                        <div>Адрес: {host.registrationAddress || '—'}</div>
                        {host.phone && <div>Тел.: {host.phone}</div>}
                        {host.email && <div>Email: {host.email}</div>}
                    </div>

                    <div className={`${styles.sigPlaceholderBox} ${contract.hostSignature ? styles.sigStampSigned : styles.sigBadgePending}`}>
                        {contract.hostSignature ? (
                            <>
                                <div className={styles.sigStampHeader}>
                                    <span className={styles.sigStampIcon}>✓</span>
                                    <span>ДОКУМЕНТ ПОДПИСАН ЭЛЕКТРОННОЙ ПОДПИСЬЮ</span>
                                </div>
                                <div className={styles.sigStampBody}>
                                    <div><strong>Сертификат:</strong> {contract.hostSignature.certificateInfo || 'ПЭП-HOST-VERIFIED'}</div>
                                    <div><strong>Владелец:</strong> {contract.hostSignature.signerName || host.fullName}</div>
                                    <div><strong>Действителен:</strong> с {new Date(contract.hostSignature.signedAt).toLocaleDateString('ru-RU')} (ПЭП по 63-ФЗ)</div>
                                    <div><strong>Дата подписания:</strong> {new Date(contract.hostSignature.signedAt).toLocaleString('ru-RU')}</div>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className={styles.sigTitle}>⏳ Ожидает подписания</div>
                                <div className={styles.sigDate}>Будет подписано кодом подтверждения на платформе</div>
                            </>
                        )}
                    </div>
                </div>

                {/* Наниматель */}
                <div className={styles.partyColumn}>
                    <h3 className={styles.partyRoleTitle}>Наниматель</h3>
                    <div className={styles.partyDetails}>
                        <div><strong>{tenant.fullName || '—'}</strong></div>
                        <div>Гражданин(ка) РФ</div>
                        <div>{tenantPassportText}</div>
                        <div>Адрес: {tenant.registrationAddress || '—'}</div>
                        {tenant.phone && <div>Тел.: {tenant.phone}</div>}
                        {tenant.email && <div>Email: {tenant.email}</div>}
                    </div>

                    <div className={`${styles.sigPlaceholderBox} ${contract.tenantSignature ? styles.sigStampSigned : styles.sigBadgePending}`}>
                        {contract.tenantSignature ? (
                            <>
                                <div className={styles.sigStampHeader}>
                                    <span className={styles.sigStampIcon}>✓</span>
                                    <span>ДОКУМЕНТ ПОДПИСАН ЭЛЕКТРОННОЙ ПОДПИСЬЮ</span>
                                </div>
                                <div className={styles.sigStampBody}>
                                    <div><strong>Сертификат:</strong> {contract.tenantSignature.certificateInfo || 'ПЭП-TENANT-VERIFIED'}</div>
                                    <div><strong>Владелец:</strong> {contract.tenantSignature.signerName || tenant.fullName}</div>
                                    <div><strong>Действителен:</strong> с {new Date(contract.tenantSignature.signedAt).toLocaleDateString('ru-RU')} (ПЭП по 63-ФЗ)</div>
                                    <div><strong>Дата подписания:</strong> {new Date(contract.tenantSignature.signedAt).toLocaleString('ru-RU')}</div>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className={styles.sigTitle}>⏳ Ожидает подписания</div>
                                <div className={styles.sigDate}>Будет подписано кодом подтверждения на платформе</div>
                            </>
                        )}
                    </div>
                </div>
            </footer>
        </article>
    );
};
