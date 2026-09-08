import { NextResponse } from 'next/server'
import crypto from 'crypto'
import bcrypt from 'bcrypt'
import { getServiceClient } from '@/shared/utils/supabase/service'
import { sendOtpEmail } from '@/shared/lib/mailer'

export async function POST(req: Request) {
    try {
        const body = await req.json().catch(() => ({}))
        const rawEmail = typeof body.email === 'string' ? body.email : ''
        const email = rawEmail.toLowerCase().trim()

        if (!email || !email.includes('@')) {
            return NextResponse.json({ error: 'Укажите корректный адрес электронной почты' }, { status: 400 })
        }

        // Генерируем криптографически стойкий 6-значный цифровой код
        const otpCode = Math.floor(100000 + crypto.randomInt(900000)).toString()
        const tokenHash = await bcrypt.hash(otpCode, 10)
        const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString() // 10 минут
        const identifier = `otp:${email}`

        const supabase = getServiceClient()

        // Удаляем старые токены для этого email
        await supabase.from('VerificationToken').delete().eq('identifier', identifier)

        const { error: insertError } = await supabase.from('VerificationToken').insert({
            identifier,
            token: tokenHash,
            expires,
        })

        if (insertError) {
            console.error('[OTP_SEND] Failed to store OTP token:', insertError)
            return NextResponse.json({ error: 'Не удалось сгенерировать код. Попробуйте позже.' }, { status: 500 })
        }

        console.log(`[OTP_SEND] 🔑 Generated OTP for ${email}: [ ${otpCode} ] (valid until ${expires})`)

        // Отправляем email
        await sendOtpEmail(email, otpCode)

        return NextResponse.json({
            success: true,
            message: 'Код подтверждения отправлен на вашу почту',
            expiresInSeconds: 600,
        })
    } catch (error) {
        console.error('[OTP_SEND] Internal error:', error)
        return NextResponse.json({ error: 'Внутренняя ошибка сервера при отправке кода' }, { status: 500 })
    }
}
