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


