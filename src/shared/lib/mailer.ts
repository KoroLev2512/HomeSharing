import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'localhost',
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
})

const defaultFrom = process.env.SMTP_FROM ?? 'noreply@homesharing.ru'

async function safelySendMail(options: nodemailer.SendMailOptions): Promise<void> {
    try {
        if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
            console.warn('[MAILER] SMTP credentials not configured. Mocking email delivery:', {
                to: options.to,
                subject: options.subject,
            })
            return
        }
        await transporter.sendMail(options)
    } catch (error) {
        console.error('[MAILER] Failed to send email:', error)
        // В development не роняем запрос, если SMTP недоступен
        if (process.env.NODE_ENV !== 'production') {
            console.warn('[MAILER] Dev fallback: ignoring SMTP delivery failure')
            return
        }
        throw error
    }
}

export async function sendPasswordResetEmail(to: string, resetLink: string): Promise<void> {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV EMAIL MOCK] ====================`)
        console.log(`📨 Получатель: ${to}`)
        console.log(`📌 Тема: Сброс пароля — HomeSharing`)
        console.log(`🔗 Ссылка для сброса: ${resetLink}`)
        console.log(`ℹ️  (Для реальной отправки укажите SMTP_HOST, SMTP_USER, SMTP_PASS в .env.local)`)
        console.log(`==========================================================\n`)
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: 'Сброс пароля — HomeSharing',
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 2.5rem 1.5rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <h1 style="font-size: 1.25rem; font-weight: 600; margin: 0 0 1rem; color: #0f172a;">Сброс пароля</h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem;">
                    Мы получили запрос на сброс пароля для вашего аккаунта HomeSharing.<br>
                    Ссылка действительна в течение 1 часа.
                </p>
                <div style="text-align: center; margin: 2rem 0;">
                    <a href="${resetLink}"
                       style="display: inline-block; padding: 0.85rem 2rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                        Сбросить пароль
                    </a>
                </div>
                <p style="margin: 1.5rem 0 0; font-size: 0.85rem; color: #94a3b8; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 1rem;">
                    Если вы не запрашивали сброс пароля — просто проигнорируйте это письмо. Ваш аккаунт в безопасности.
                </p>
            </div>
        `,
    })
}

export async function sendOtpEmail(to: string, otpCode: string): Promise<void> {
    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `${otpCode} — Код подтверждения входа HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 2.5rem 1.5rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <h1 style="font-size: 1.25rem; font-weight: 600; margin: 0 0 0.5rem; color: #0f172a; text-align: center;">Вход по одноразовому коду</h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.5; font-size: 0.95rem; text-align: center;">
                    Используйте этот код для подтверждения входа в аккаунт:
                </p>
                <div style="margin: 1.5rem 0; padding: 1.25rem; background: #f8fafc; border-radius: 0.75rem; text-align: center; border: 1px dashed #cbd5e1;">
                    <span style="font-family: monospace, Courier, monospace; font-size: 2.25rem; font-weight: 700; letter-spacing: 0.35em; color: #0f172a;">${otpCode}</span>
                </div>
                <p style="margin: 0 0 1rem; color: #64748b; line-height: 1.5; font-size: 0.875rem; text-align: center;">
                    Код действителен в течение <strong>10 минут</strong>.
                </p>
                <p style="margin: 1.5rem 0 0; font-size: 0.85rem; color: #94a3b8; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 1rem;">
                    Никому не сообщайте этот код. Если вы не запрашивали авторизацию, проигнорируйте это сообщение.
                </p>
            </div>
        `,
    })
}

export interface SendInvitationParams {
    propertyTitle: string
    address: string
    inviteLink: string
    hostName: string
    role?: string
    startDate?: string | null
    endDate?: string | null
    comment?: string | null
}

export async function sendInvitationEmail(to: string, params: SendInvitationParams): Promise<void> {
    const datesText = params.startDate && params.endDate
        ? `${params.startDate} — ${params.endDate}`
        : params.startDate
        ? `с ${params.startDate}`
        : 'Бессрочно / по согласованию'

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV INVITATION EMAIL] ====================`)
        console.log(`📨 Получатель: ${to}`)
        console.log(`🏠 Объект: ${params.propertyTitle}`)
        console.log(`🔗 Ссылка приглашения: ${params.inviteLink}`)
        console.log(`================================================================\n`)
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Приглашение на заселение: ${params.propertyTitle} — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Вам отправлено приглашение
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Владелец <strong>${params.hostName}</strong> приглашает вас заселиться в объект недвижимости через платформу HomeSharing.
                </p>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.875rem; padding: 1.25rem; margin: 1.5rem 0;">
                    <h2 style="font-size: 1.1rem; font-weight: 600; margin: 0 0 0.5rem; color: #0f172a;">${params.propertyTitle}</h2>
                    <p style="margin: 0 0 0.5rem; color: #64748b; font-size: 0.9rem;">📍 ${params.address}</p>
                    <p style="margin: 0 0 0.5rem; color: #475569; font-size: 0.9rem;">🗓 <strong>Даты проживания:</strong> ${datesText}</p>
                    ${params.comment ? `<p style="margin: 0.75rem 0 0; padding-top: 0.75rem; border-top: 1px dashed #cbd5e1; color: #334155; font-size: 0.9rem; font-style: italic;">«${params.comment}»</p>` : ''}
                </div>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.inviteLink}"
                       style="display: inline-block; padding: 0.9rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 1rem; font-weight: 600; box-shadow: 0 4px 10px -2px rgba(15,23,42,0.2);">
                        Посмотреть и принять приглашение
                    </a>
                </div>

                <p style="margin: 0; color: #94a3b8; font-size: 0.85rem; text-align: center; line-height: 1.5;">
                    Если кнопка не работает, скопируйте ссылку в браузер:<br>
                    <a href="${params.inviteLink}" style="color: #3b82f6; word-break: break-all;">${params.inviteLink}</a>
                </p>
            </div>
        `,
    })
}

export async function sendInvitationDeclinedEmail(to: string, params: {
    propertyTitle: string;
    tenantName?: string | null;
    tenantEmail: string;
    hostName: string;
    invitationUrl: string;
}): Promise<void> {
    const tenantDisplay = params.tenantName ? `${params.tenantName} (${params.tenantEmail})` : params.tenantEmail;

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV INVITATION DECLINED EMAIL] ====================`)
        console.log(`📨 Получатель: ${to}`)
        console.log(`👤 Арендатор: ${tenantDisplay}`)
        console.log(`🏠 Объект: ${params.propertyTitle}`)
        console.log(`🔗 Карточка приглашения: ${params.invitationUrl}`)
        console.log(`========================================================================\n`)
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Отказ от приглашения: ${params.propertyTitle} — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Арендатор отказался от приглашения
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Здравствуйте, <strong>${params.hostName}</strong>!<br>
                    Арендатор <strong>${tenantDisplay}</strong> отклонил приглашение на проживание в помещении <strong>«${params.propertyTitle}»</strong>.
                </p>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.invitationUrl}"
                       style="display: inline-block; padding: 0.85rem 2rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Перейти к карточке приглашения
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendInvitationCancelledEmail(to: string, params: {
    propertyTitle: string;
    hostName: string;
}): Promise<void> {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV INVITATION CANCELLED EMAIL] ====================`)
        console.log(`📨 Получатель: ${to}`)
        console.log(`🏠 Объект: ${params.propertyTitle}`)
        console.log(`👤 Владелец: ${params.hostName}`)
        console.log(`ℹ️  Статус: Приглашение отозвано владельцем`)
        console.log(`=========================================================================\n`)
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Приглашение отозвано: ${params.propertyTitle} — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Приглашение отозвано владельцем
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Владелец <strong>${params.hostName}</strong> отозвал приглашение на проживание в помещении <strong>«${params.propertyTitle}»</strong>.
                    Ранее отправленная ссылка более недействительна.
                </p>
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 1rem; text-align: center; color: #64748b; font-size: 0.875rem;">
                    Если у вас остались вопросы, вы можете связаться с владельцем помещения напрямую.
                </div>
            </div>
        `,
    });
}

export async function sendInvitationUpdatedEmail(to: string, params: {
    propertyTitle: string;
    hostName: string;
    inviteLink: string;
    startDate?: string | null;
    endDate?: string | null;
    price?: number | null;
    deposit?: number | null;
    prepayment?: number | null;
    comment?: string | null;
}): Promise<void> {
    const datesText = params.startDate && params.endDate
        ? `${params.startDate} — ${params.endDate}`
        : params.startDate
        ? `с ${params.startDate}`
        : 'По согласованию';

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV INVITATION UPDATED EMAIL] ====================`)
        console.log(`📨 Получатель: ${to}`)
        console.log(`🏠 Объект: ${params.propertyTitle}`)
        console.log(`👤 Владелец: ${params.hostName}`)
        console.log(`🔗 Ссылка: ${params.inviteLink}`)
        console.log(`========================================================================\n`)
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Обновлены условия приглашения: ${params.propertyTitle} — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Условия приглашения обновлены
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Владелец <strong>${params.hostName}</strong> обновил параметры проживания в помещении <strong>«${params.propertyTitle}»</strong>.
                </p>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 1.25rem; margin: 1.5rem 0; display: flex; flex-direction: column; gap: 0.5rem; font-size: 0.9rem;">
                    <p style="margin: 0; color: #475569;"><strong>Даты проживания:</strong> ${datesText}</p>
                    ${params.price ? `<p style="margin: 0; color: #475569;"><strong>Стоимость:</strong> ${params.price.toLocaleString('ru-RU')} ₽ / месяц</p>` : ''}
                    ${params.deposit ? `<p style="margin: 0; color: #475569;"><strong>Залог:</strong> ${params.deposit.toLocaleString('ru-RU')} ₽</p>` : ''}
                    ${params.prepayment ? `<p style="margin: 0; color: #475569;"><strong>Предоплата:</strong> ${params.prepayment.toLocaleString('ru-RU')} ₽</p>` : ''}
                    ${params.comment ? `<p style="margin: 0.5rem 0 0; padding-top: 0.5rem; border-top: 1px dashed #cbd5e1; color: #334155; font-style: italic;">«${params.comment}»</p>` : ''}
                </div>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.inviteLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Посмотреть обновлённое приглашение
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendContractSentForSigningEmail(to: string, params: {
    contractNumber: string;
    propertyTitle: string;
    address: string;
    hostName: string;
    viewLink: string;
    price: number;
    startDate: string;
    endDate: string;
}): Promise<void> {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV CONTRACT SENT FOR SIGNING EMAIL] ====================`)
        console.log(`📨 Получатель: ${to}`)
        console.log(`📄 Договор: ${params.contractNumber}`)
        console.log(`🏠 Объект: ${params.propertyTitle} (${params.address})`)
        console.log(`👤 Наймодатель: ${params.hostName}`)
        console.log(`🔗 Ссылка на подписание: ${params.viewLink}`)
        console.log(`===============================================================================\n`)
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Договор найма жилого помещения ${params.contractNumber} направлен на подписание — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Договор найма готов к подписанию
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Владелец <strong>${params.hostName}</strong> сформировал договор <strong>${params.contractNumber}</strong> и направил его вам на ознакомление и подписание.
                </p>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 1.25rem; margin: 1.5rem 0; display: flex; flex-direction: column; gap: 0.5rem; font-size: 0.9rem;">
                    <p style="margin: 0; color: #475569;"><strong>Помещение:</strong> ${params.propertyTitle}</p>
                    <p style="margin: 0; color: #475569;"><strong>Адрес:</strong> ${params.address}</p>
                    <p style="margin: 0; color: #475569;"><strong>Срок найма:</strong> с ${params.startDate} по ${params.endDate}</p>
                    <p style="margin: 0; color: #475569;"><strong>Арендная плата:</strong> ${params.price.toLocaleString('ru-RU')} ₽ / месяц</p>
                </div>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Перейти к договору и подписать
                    </a>
                </div>
                <p style="margin: 0; color: #94a3b8; font-size: 0.8rem; text-align: center;">
                    Вы сможете проверить все пункты договора перед подписанием простой электронной подписью (ПЭП).
                </p>
            </div>
        `,
    });
}

export async function sendContractSigningOtpEmail(to: string, params: {
    contractNumber: string;
    code: string;
    role: 'host' | 'tenant';
}): Promise<void> {
    const roleTitle = params.role === 'host' ? 'Наймодателя' : 'Нанимателя';

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV CONTRACT SIGNING OTP EMAIL] ====================`);
        console.log(`📨 Получатель: ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`👤 Роль: ${roleTitle}`);
        console.log(`🔑 Код подтверждения ПЭП: ${params.code}`);
        console.log(`==========================================================================\n`);
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Код для подписания договора найма ${params.contractNumber}: ${params.code} — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Подтверждение простой электронной подписи
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Вы запросили код для подписания договора найма жилого помещения <strong>${params.contractNumber}</strong> в роли ${roleTitle}.
                </p>

                <div style="background: #f1f5f9; border-radius: 0.75rem; padding: 1.5rem; text-align: center; margin: 1.5rem 0;">
                    <span style="font-size: 0.85rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; display: block; margin-bottom: 0.5rem;">Ваш одноразовый проверочный код</span>
                    <span style="font-size: 2.25rem; font-weight: 700; color: #0f172a; letter-spacing: 0.25em; font-family: monospace;">${params.code}</span>
                </div>

                <p style="margin: 0 0 0.75rem; color: #64748b; font-size: 0.85rem; line-height: 1.5;">
                    Код действует в течение 10 минут. В соответствии с Федеральным законом от 06.04.2011 № 63-ФЗ «Об электронной подписи», ввод этого кода признается простой электронной подписью, равнозначной собственноручной подписи.
                </p>
                <p style="margin: 0; color: #94a3b8; font-size: 0.8rem;">
                    Никому не сообщайте этот код. Если вы не запрашивали подписание договора, проигнорируйте данное письмо.
                </p>
            </div>
        `,
    });
}

export async function sendContractPartySignedEmail(to: string, params: {
    contractNumber: string;
    signerRole: 'host' | 'tenant';
    signerName: string;
    viewLink: string;
}): Promise<void> {
    const signerRoleTitle = params.signerRole === 'host' ? 'Наймодатель' : 'Наниматель';

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV CONTRACT PARTY SIGNED EMAIL] ====================`);
        console.log(`📨 Получатель: ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`✍️ Подписал: ${signerRoleTitle} (${params.signerName})`);
        console.log(`🔗 Ссылка: ${params.viewLink}`);
        console.log(`===========================================================================\n`);
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `${signerRoleTitle} подписал(а) договор найма ${params.contractNumber} — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Договор подписан одной из сторон
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    ${signerRoleTitle} <strong>${params.signerName}</strong> успешно подписал(а) договор найма жилого помещения <strong>${params.contractNumber}</strong> простой электронной подписью.
                </p>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Перейти к договору
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendContractFullySignedEmail(to: string, params: {
    contractNumber: string;
    propertyTitle: string;
    viewLink: string;
}): Promise<void> {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV CONTRACT FULLY SIGNED EMAIL] ====================`);
        console.log(`📨 Получатель: ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`🏠 Объект: ${params.propertyTitle}`);
        console.log(`🎉 Статус: Полностью подписан обеими сторонами!`);
        console.log(`🔗 Ссылка: ${params.viewLink}`);
        console.log(`===========================================================================\n`);
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Договор ${params.contractNumber} успешно подписан обеими сторонами! — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <div style="text-align: center; margin-bottom: 1rem;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: #dcfce7; color: #15803d; border-radius: 50%; font-size: 1.5rem;">✓</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Договор найма полностью подписан
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Поздравляем! Договор найма жилого помещения <strong>${params.contractNumber}</strong> (${params.propertyTitle}) успешно подписан обеими сторонами (Наймодателем и Нанимателем) с использованием простой электронной подписи (63-ФЗ).
                </p>

                <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 0.75rem; padding: 1.25rem; margin: 1.5rem 0; font-size: 0.9rem; color: #166534; text-align: center;">
                    Документ вступил в юридическую силу. Вы можете сохранить электронную копию договора или распечатать её в любое время.
                </div>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #16a34a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Открыть подписанный договор
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendContractDeclinedEmail(to: string, params: {
    contractNumber: string;
    propertyTitle: string;
    declinerRole: 'host' | 'tenant';
    declinerName: string;
    reason: string;
    comment?: string | null;
    viewLink: string;
}): Promise<void> {
    const roleTitle = params.declinerRole === 'host' ? 'Наймодатель' : 'Наниматель';

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV CONTRACT DECLINED EMAIL] ====================`);
        console.log(`📨 Получатель: ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`🏠 Объект: ${params.propertyTitle}`);
        console.log(`🚫 Отклонил: ${roleTitle} (${params.declinerName})`);
        console.log(`❓ Причина: ${params.reason}${params.comment ? ` — ${params.comment}` : ''}`);
        console.log(`=======================================================================\n`);
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Отказ от подписания договора ${params.contractNumber} — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <div style="text-align: center; margin-bottom: 1rem;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: #fee2e2; color: #dc2626; border-radius: 50%; font-size: 1.5rem;">✕</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Отказ от заключения договора найма
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    ${roleTitle} <strong>${params.declinerName}</strong> отказался(ась) от подписания договора <strong>${params.contractNumber}</strong> (${params.propertyTitle}).
                </p>

                <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 0.75rem; padding: 1.25rem; margin: 1.5rem 0; font-size: 0.9rem; color: #991b1b;">
                    <p style="margin: 0 0 0.5rem;"><strong>Причина отказа:</strong> ${params.reason}</p>
                    ${params.comment ? `<p style="margin: 0; color: #b91c1c;"><em>«${params.comment}»</em></p>` : ''}
                </div>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Перейти к карточке договора
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendContractMoveInCancelledEmail(to: string, params: {
    contractNumber: string;
    propertyTitle: string;
    cancellerRole: 'host' | 'tenant';
    cancellerName: string;
    reason: string;
    comment?: string | null;
    viewLink: string;
}): Promise<void> {
    const roleTitle = params.cancellerRole === 'host' ? 'Наймодатель' : 'Наниматель';

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV CONTRACT MOVE-IN CANCELLED EMAIL] ====================`);
        console.log(`📨 Получатель: ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`🏠 Объект: ${params.propertyTitle}`);
        console.log(`🛑 Инициатор отмены заселения: ${roleTitle} (${params.cancellerName})`);
        console.log(`❓ Причина: ${params.reason}${params.comment ? ` — ${params.comment}` : ''}`);
        console.log(`================================================================================\n`);
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Заселение по договору ${params.contractNumber} отменено — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <div style="text-align: center; margin-bottom: 1rem;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: #fee2e2; color: #dc2626; border-radius: 50%; font-size: 1.5rem;">⚠️</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Заселение отменено
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Уведомляем, что заселение по договору найма <strong>${params.contractNumber}</strong> (${params.propertyTitle}) отменено до даты заезда.
                </p>

                <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 0.75rem; padding: 1.25rem; margin: 1.5rem 0; font-size: 0.9rem; color: #991b1b;">
                    <p style="margin: 0 0 0.5rem;"><strong>Инициатор отмены:</strong> ${roleTitle} (${params.cancellerName})</p>
                    <p style="margin: 0 0 0.5rem;"><strong>Причина:</strong> ${params.reason}</p>
                    ${params.comment ? `<p style="margin: 0; color: #b91c1c;"><em>«${params.comment}»</em></p>` : ''}
                </div>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 1rem; margin: 1.5rem 0; font-size: 0.85rem; color: #64748b; line-height: 1.5;">
                    Цифровые ключи и доступы в помещение аннулированы. Порядок возврата денежных средств регулируется условиями Раздела 7 заключенного договора найма.
                </div>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Перейти к карточке договора
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendContractActivatedEmail(to: string, params: {
    contractNumber: string;
    propertyTitle: string;
    viewLink: string;
}): Promise<void> {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV CONTRACT ACTIVATED EMAIL] ====================`);
        console.log(`📨 Получатель: ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`🏠 Объект: ${params.propertyTitle}`);
        console.log(`🟢 Статус: Договор вступил в силу (Действует)`);
        console.log(`🔗 Ссылка: ${params.viewLink}`);
        console.log(`========================================================================\n`);
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Договор ${params.contractNumber} вступил в силу — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <div style="text-align: center; margin-bottom: 1rem;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: #dcfce7; color: #16a34a; border-radius: 50%; font-size: 1.5rem;">🔑</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Договор найма действует
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Заселение по договору <strong>${params.contractNumber}</strong> (${params.propertyTitle}) подтверждено. Период проживания начался.
                </p>
                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Перейти к договору
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendContractCompletedEmail(to: string, params: {
    contractNumber: string;
    propertyTitle: string;
    returnDepositConfirmed: boolean;
    viewLink: string;
}): Promise<void> {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV CONTRACT COMPLETED EMAIL] ====================`);
        console.log(`📨 Получатель: ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`🏠 Объект: ${params.propertyTitle}`);
        console.log(`🏁 Статус: Договор найма успешно завершён`);
        console.log(`💰 Возврат залога: ${params.returnDepositConfirmed ? 'Подтвержден' : 'Согласно договоренностям'}`);
        console.log(`🔗 Ссылка: ${params.viewLink}`);
        console.log(`========================================================================\n`);
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Договор ${params.contractNumber} успешно завершён — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <div style="text-align: center; margin-bottom: 1rem;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: #f1f5f9; color: #475569; border-radius: 50%; font-size: 1.5rem;">🏁</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Договор найма завершён
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Срок найма по договору <strong>${params.contractNumber}</strong> (${params.propertyTitle}) окончен. Все обязательства сторон признаны исполненными.
                </p>
                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Перейти к договору
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendGuestArrivedEmail(to: string, params: {
    contractNumber: string;
    propertyTitle: string;
    propertyAddress: string;
    tenantName: string;
    arrivedAt: string;
    note?: string | null;
    viewLink: string;
}): Promise<void> {
    const formattedDate = new Date(params.arrivedAt).toLocaleString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV GUEST ARRIVED EMAIL] ====================`);
        console.log(`📨 Получатель (Наймодатель): ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`🏠 Объект: ${params.propertyTitle} (${params.propertyAddress})`);
        console.log(`👤 Гость: ${params.tenantName}`);
        console.log(`📍 Время прибытия: ${formattedDate}`);
        if (params.note) console.log(`💬 Примечание: ${params.note}`);
        console.log(`🔗 Ссылка: ${params.viewLink}`);
        console.log(`===================================================================\n`);
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Гость прибыл по адресу (${params.propertyTitle}) — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <div style="text-align: center; margin-bottom: 1rem;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: #dbeafe; color: #2563eb; border-radius: 50%; font-size: 1.5rem;">📍</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Гость прибыл на объект
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Наниматель <strong>${params.tenantName}</strong> подтвердил прибытие по договору найма <strong>${params.contractNumber}</strong>.
                </p>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 1.25rem; margin: 1.5rem 0; font-size: 0.9rem;">
                    <p style="margin: 0 0 0.5rem;"><strong>Объект:</strong> ${params.propertyTitle} (${params.propertyAddress})</p>
                    <p style="margin: 0 0 0.5rem;"><strong>Время фиксации:</strong> ${formattedDate}</p>
                    ${params.note ? `<p style="margin: 0; color: #475569;"><strong>Примечание гостя:</strong> «${params.note}»</p>` : ''}
                </div>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Открыть карточку договора
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendCheckinInspectionEmail(to: string, params: {
    contractNumber: string;
    propertyTitle: string;
    propertyAddress: string;
    tenantName: string;
    inspectedAt: string;
    photosCount: number;
    defectsCount: number;
    metersSummary?: string | null;
    viewLink: string;
}): Promise<void> {
    const formattedDate = new Date(params.inspectedAt).toLocaleString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV CHECKIN INSPECTION EMAIL] ====================`);
        console.log(`📨 Получатель (Наймодатель): ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`🏠 Объект: ${params.propertyTitle} (${params.propertyAddress})`);
        console.log(`👤 Гость: ${params.tenantName}`);
        console.log(`📸 Фотофиксация: ${params.photosCount} фото, дефектов: ${params.defectsCount}`);
        console.log(`📍 Время осмотра: ${formattedDate}`);
        if (params.metersSummary) console.log(`⚡ Показания счётчиков: ${params.metersSummary}`);
        console.log(`🔗 Ссылка: ${params.viewLink}`);
        console.log(`========================================================================\n`);
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Завершена фотофиксация состояния объекта (${params.propertyTitle}) — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <div style="text-align: center; margin-bottom: 1rem;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: #dcfce7; color: #15803d; border-radius: 50%; font-size: 1.5rem;">📸</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Фотофиксация состояния объекта при заезде
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Наниматель <strong>${params.tenantName}</strong> завершил осмотр и фотофиксацию объекта по договору <strong>${params.contractNumber}</strong>.
                </p>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 1.25rem; margin: 1.5rem 0; font-size: 0.9rem;">
                    <p style="margin: 0 0 0.5rem;"><strong>Объект:</strong> ${params.propertyTitle} (${params.propertyAddress})</p>
                    <p style="margin: 0 0 0.5rem;"><strong>Время осмотра:</strong> ${formattedDate}</p>
                    <p style="margin: 0 0 0.5rem;"><strong>Загружено фото:</strong> ${params.photosCount}</p>
                    <p style="margin: 0 0 0.5rem;"><strong>Зафиксировано дефектов:</strong> ${params.defectsCount > 0 ? `<span style="color: #b91c1c; font-weight: 600;">${params.defectsCount}</span>` : '<span style="color: #15803d;">0 (замечаний нет)</span>'}</p>
                    ${params.metersSummary ? `<p style="margin: 0; color: #475569;"><strong>Счётчики:</strong> ${params.metersSummary}</p>` : ''}
                </div>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Посмотреть акт фотофиксации
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendGuestCheckoutReportEmail(to: string, params: {
    contractNumber: string;
    propertyTitle: string;
    propertyAddress: string;
    tenantName: string;
    submittedAt: string;
    photosCount: number;
    keysReturnMethod?: string;
    keysReturnMethodText?: string;
    keysReturnNote?: string | null;
    metersSummary?: string | null;
    guestComment?: string | null;
    viewLink: string;
}): Promise<void> {
    const formattedDate = new Date(params.submittedAt).toLocaleString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    const methodLabels: Record<string, string> = {
        keybox: 'Кейбокс / Мини-сейф',
        left_inside: 'Оставлены внутри',
        concierge: 'Консьерж / Охрана',
        in_person: 'Лично в руки',
    };
    const methodDisplay =
        params.keysReturnMethodText ||
        ((params.keysReturnMethod ? methodLabels[params.keysReturnMethod] || params.keysReturnMethod : 'Не указан') +
            (params.keysReturnNote ? ` (${params.keysReturnNote})` : ''));

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV GUEST CHECKOUT REPORT EMAIL] ====================`);
        console.log(`📨 Получатель (Наймодатель): ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`🏠 Объект: ${params.propertyTitle} (${params.propertyAddress})`);
        console.log(`👤 Гость: ${params.tenantName}`);
        console.log(`📸 Фотографий выезда: ${params.photosCount}`);
        console.log(`🔑 Способ возврата ключей: ${methodDisplay}`);
        console.log(`📍 Время отправки отчета: ${formattedDate}`);
        if (params.metersSummary) console.log(`⚡ Показания счётчиков: ${params.metersSummary}`);
        if (params.guestComment) console.log(`💬 Комментарий гостя: ${params.guestComment}`);
        console.log(`🔗 Ссылка: ${params.viewLink}`);
        console.log(`===========================================================================\n`);
    }

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Гость оформил выселение (${params.propertyTitle}) — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <div style="text-align: center; margin-bottom: 1rem;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: #e0e7ff; color: #4338ca; border-radius: 50%; font-size: 1.5rem;">📦</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Отчёт о выселении гостя
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Наниматель <strong>${params.tenantName}</strong> завершил проживание и отправил отчёт о сдаче объекта по договору <strong>${params.contractNumber}</strong>.
                </p>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 1.25rem; margin: 1.5rem 0; font-size: 0.9rem;">
                    <p style="margin: 0 0 0.5rem;"><strong>Объект:</strong> ${params.propertyTitle} (${params.propertyAddress})</p>
                    <p style="margin: 0 0 0.5rem;"><strong>Время выселения:</strong> ${formattedDate}</p>
                    <p style="margin: 0 0 0.5rem;"><strong>Фотофиксация:</strong> ${params.photosCount} фото</p>
                    <p style="margin: 0 0 0.5rem;"><strong>Ключи:</strong> ${methodDisplay}</p>
                    ${params.metersSummary ? `<p style="margin: 0 0 0.5rem; color: #475569;"><strong>Счётчики:</strong> ${params.metersSummary}</p>` : ''}
                    ${params.guestComment ? `<p style="margin: 0; color: #334155;"><strong>Комментарий гостя:</strong> «${params.guestComment}»</p>` : ''}
                </div>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Проверить отчёт и подтвердить выселение
                    </a>
                </div>
            </div>
        `,
    });
}

export async function sendCheckoutConfirmedEmail(to: string, params: {
    contractNumber: string;
    propertyTitle: string;
    propertyAddress: string;
    tenantName: string;
    confirmedAt: string;
    depositRefundAmount: number;
    depositDeductions?: { reason: string; amount: number }[];
    hostComment?: string | null;
    viewLink: string;
}): Promise<void> {
    const formattedDate = new Date(params.confirmedAt).toLocaleString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        console.log(`\n==================== [DEV CHECKOUT CONFIRMED EMAIL] ====================`);
        console.log(`📨 Получатель (Наниматель): ${to}`);
        console.log(`📄 Договор: ${params.contractNumber}`);
        console.log(`🏠 Объект: ${params.propertyTitle} (${params.propertyAddress})`);
        console.log(`👤 Наниматель: ${params.tenantName}`);
        console.log(`💰 Сумма к возврату залога: ${params.depositRefundAmount} ₽`);
        if (params.depositDeductions && params.depositDeductions.length > 0) {
            console.log(`✂️ Удержания: ${params.depositDeductions.map((d) => `${d.reason} (-${d.amount} ₽)`).join(', ')}`);
        }
        console.log(`📍 Время подтверждения: ${formattedDate}`);
        if (params.hostComment) console.log(`💬 Комментарий наймодателя: ${params.hostComment}`);
        console.log(`🔗 Ссылка: ${params.viewLink}`);
        console.log(`========================================================================\n`);
    }

    const deductionsHtml =
        params.depositDeductions && params.depositDeductions.length > 0
            ? `<div style="margin-top: 0.5rem; padding-top: 0.5rem; border-top: 1px dashed #cbd5e1;">
                <strong>Удержания из залога:</strong>
                <ul style="margin: 0.25rem 0 0; padding-left: 1.25rem; color: #dc2626;">
                    ${params.depositDeductions.map((d) => `<li>${d.reason}: -${d.amount.toLocaleString('ru-RU')} ₽</li>`).join('')}
                </ul>
              </div>`
            : '';

    await safelySendMail({
        from: defaultFrom,
        to,
        subject: `Выселение подтверждено наймодателем (${params.propertyTitle}) — HomeSharing`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 2.5rem 1.75rem; color: #1e293b; background: #ffffff; border-radius: 1rem; border: 1px solid #e2e8f0;">
                <div style="margin-bottom: 1.5rem; text-align: center;">
                    <span style="font-size: 1.5rem; font-weight: 700; color: #0f172a; letter-spacing: -0.025em;">HomeSharing</span>
                </div>
                <div style="text-align: center; margin-bottom: 1rem;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: #dcfce7; color: #166534; border-radius: 50%; font-size: 1.5rem;">✓</span>
                </div>
                <h1 style="font-size: 1.35rem; font-weight: 600; margin: 0 0 0.75rem; color: #0f172a; text-align: center;">
                    Выселение подтверждено
                </h1>
                <p style="margin: 0 0 1.5rem; color: #64748b; line-height: 1.6; font-size: 0.95rem; text-align: center;">
                    Наймодатель проверил отчет о выселении по договору <strong>${params.contractNumber}</strong> и подтвердил сдачу жилья.
                </p>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 1.25rem; margin: 1.5rem 0; font-size: 0.9rem;">
                    <p style="margin: 0 0 0.5rem;"><strong>Объект:</strong> ${params.propertyTitle} (${params.propertyAddress})</p>
                    <p style="margin: 0 0 0.5rem;"><strong>Время подтверждения:</strong> ${formattedDate}</p>
                    <p style="margin: 0 0 0.5rem;"><strong>Сумма возврата залога:</strong> <span style="font-size: 1.05rem; font-weight: 700; color: #166534;">${params.depositRefundAmount.toLocaleString('ru-RU')} ₽</span></p>
                    ${deductionsHtml}
                    ${params.hostComment ? `<p style="margin: 0.5rem 0 0; color: #334155;"><strong>Комментарий наймодателя:</strong> «${params.hostComment}»</p>` : ''}
                </div>

                <div style="text-align: center; margin: 2rem 0 1.5rem;">
                    <a href="${params.viewLink}"
                       style="display: inline-block; padding: 0.85rem 2.25rem; background: #0f172a; color: #ffffff;
                              text-decoration: none; border-radius: 0.75rem; font-size: 0.95rem; font-weight: 600;">
                        Перейти к карточке договора
                    </a>
                </div>
            </div>
        `,
    });
}






