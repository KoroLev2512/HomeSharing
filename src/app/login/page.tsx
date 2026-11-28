'use client'

import { useEffect, useReducer, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { getProviders, signIn } from 'next-auth/react'
import type { ClientSafeProvider } from 'next-auth/react'
import Image from 'next/image'
import { Input } from '@/widgets/Input'
import {
    InputOTP,
    InputOTPGroup,
    InputOTPSeparator,
    InputOTPSlot,
} from '@/widgets/InputOTP'
import { supportedOAuthProviders, type SupportedOAuthProvider } from '@/shared/configs/authProviders'
import { EsiaIcon } from '@/shared/icons/EsiaIcon'
import styles from './styles.module.scss'

function oauthCallbackErrorMessage(code: string | null): string | null {
    if (!code) return null
    const map: Record<string, string> = {
        Configuration: 'Сервер не настроен для этого способа входа (OAuth).',
        AccessDenied: 'Вход отменён или доступ запрещён.',
        Verification: 'Ссылка входа устарела или уже использована.',
        OAuthSignin: 'Не удалось начать OAuth-вход.',
        OAuthCallback:
            'Ошибка после ответа провайдера (OAuth). Проверьте логи сервера, Supabase и переменные NEXTAUTH_URL / DATABASE_URL.',
        OAuthCreateAccount: 'Не удалось создать аккаунт через OAuth.',
        OAuthAccountNotLinked: 'Аккаунт уже привязан к другому способу входа.',
        Callback: 'Ошибка callback.',
        Default: 'Ошибка входа. Попробуйте снова.',
    }
    return map[code] ?? map.Default
}

type AuthMode = 'password' | 'otp'

type LoginState = {
    email: string
    password: string
    otp: string
    authMode: AuthMode
    otpSent: boolean
    error: string
    oauthProviders: Record<string, ClientSafeProvider> | null
    isSubmitting: boolean
}

const initialLoginState: LoginState = {
    email: '',
    password: '',
    otp: '',
    authMode: 'password',
    otpSent: false,
    error: '',
    oauthProviders: null,
    isSubmitting: false,
}

type LoginAction =
    | { type: 'setEmail'; value: string }
    | { type: 'setPassword'; value: string }
    | { type: 'setOtp'; value: string }
    | { type: 'setAuthMode'; value: AuthMode }
    | { type: 'setOtpSent'; value: boolean }
    | { type: 'setError'; value: string }
    | { type: 'clearError' }
    | { type: 'setOauthProviders'; value: Record<string, ClientSafeProvider> | null }
    | { type: 'setSubmitting'; value: boolean }

function loginReducer(state: LoginState, action: LoginAction): LoginState {
    switch (action.type) {
        case 'setEmail':
            return { ...state, email: action.value }
        case 'setPassword':
            return { ...state, password: action.value }
        case 'setOtp':
            return { ...state, otp: action.value }
        case 'setAuthMode':
            return { ...state, authMode: action.value, error: '', otp: '', otpSent: false }
        case 'setOtpSent':
            return { ...state, otpSent: action.value }
        case 'setError':
            return { ...state, error: action.value }
        case 'clearError':
            return { ...state, error: '' }
        case 'setOauthProviders':
            return { ...state, oauthProviders: action.value }
        case 'setSubmitting':
            return { ...state, isSubmitting: action.value }
        default:
            return state
    }
}

export default function LoginPage() {
    const [state, dispatch] = useReducer(loginReducer, initialLoginState)
    const { push } = useRouter()
    const [timer, setTimer] = useState<number>(0)
    const [copiedEmail, setCopiedEmail] = useState<boolean>(false)

    const handleCopyEmail = async () => {
        if (!state.email) return
        try {
            await navigator.clipboard.writeText(state.email)
            setCopiedEmail(true)
            setTimeout(() => setCopiedEmail(false), 2000)
        } catch {
            const textArea = document.createElement('textarea')
            textArea.value = state.email
            document.body.appendChild(textArea)
            textArea.select()
            document.execCommand('copy')
            document.body.removeChild(textArea)
            setCopiedEmail(true)
            setTimeout(() => setCopiedEmail(false), 2000)
        }
    }

    useEffect(() => {
        const sp = new URLSearchParams(window.location.search)
        const msg = oauthCallbackErrorMessage(sp.get('error'))
        if (msg) dispatch({ type: 'setError', value: msg })
    }, [])

    useEffect(() => {
        let cancelled = false
        getProviders()
            .then((p) => {
                if (!cancelled) dispatch({ type: 'setOauthProviders', value: p })
            })
            .catch(() => {
                if (!cancelled) dispatch({ type: 'setOauthProviders', value: null })
            })
        return () => {
            cancelled = true
        }
    }, [])

    useEffect(() => {
        if (timer <= 0) return
        const interval = setInterval(() => {
            setTimer((prev) => (prev > 0 ? prev - 1 : 0))
        }, 1000)
        return () => clearInterval(interval)
    }, [timer])

    const handleSendOtp = async () => {
        const trimmedEmail = state.email.trim()
        if (!trimmedEmail || !trimmedEmail.includes('@')) {
            dispatch({ type: 'setError', value: 'Пожалуйста, введите корректный email' })
            return
        }

        dispatch({ type: 'setSubmitting', value: true })
        dispatch({ type: 'clearError' })

        try {
            const res = await fetch('/api/auth/otp/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: trimmedEmail }),
            })
            const data = await res.json()
            if (!res.ok) {
                dispatch({ type: 'setError', value: data.error || 'Не удалось отправить код' })
            } else {
                dispatch({ type: 'setOtpSent', value: true })
                setTimer(60)
            }
        } catch {
            dispatch({ type: 'setError', value: 'Сетевая ошибка при отправке кода' })
        } finally {
            dispatch({ type: 'setSubmitting', value: false })
        }
    }

    const signInWithOtp = async (code: string) => {
        const result = await signIn('credentials', {
            email: state.email.trim(),
            otp: code.trim(),
            redirect: false,
        })

        const sp = new URLSearchParams(window.location.search)
        const rawCallbackUrl = sp.get('callbackUrl')
        const redirectUrl = (rawCallbackUrl && rawCallbackUrl.startsWith('/') && !rawCallbackUrl.startsWith('//'))
            ? rawCallbackUrl
            : '/'

        if (result?.error) {
            dispatch({ type: 'setError', value: 'Неверный или просроченный код' })
        } else if (result?.ok) {
            push(redirectUrl)
        }
    }

    const handleOtpComplete = async (code: string) => {
        if (state.isSubmitting) return
        dispatch({ type: 'setSubmitting', value: true })
        dispatch({ type: 'clearError' })
        try {
            await signInWithOtp(code)
        } catch (err) {
            dispatch({
                type: 'setError',
                value: 'Ошибка при входе: ' + (err instanceof Error ? err.message : ''),
            })
        } finally {
            dispatch({ type: 'setSubmitting', value: false })
        }
    }

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault()
        dispatch({ type: 'setSubmitting', value: true })
        dispatch({ type: 'clearError' })

        try {
            if (state.authMode === 'otp') {
                if (!state.otpSent) {
                    await handleSendOtp()
                    return
                }

                if (!state.otp.trim()) {
                    dispatch({ type: 'setError', value: 'Введите 6-значный код из письма' })
                    dispatch({ type: 'setSubmitting', value: false })
                    return
                }

                await signInWithOtp(state.otp)
            } else {
                const result = await signIn('credentials', {
                    email: state.email.trim(),
                    password: state.password,
                    redirect: false,
                })

                const sp = new URLSearchParams(window.location.search)
                const rawCallbackUrl = sp.get('callbackUrl')
                const redirectUrl = (rawCallbackUrl && rawCallbackUrl.startsWith('/') && !rawCallbackUrl.startsWith('//'))
                    ? rawCallbackUrl
                    : '/'

                if (result?.error) {
                    dispatch({ type: 'setError', value: 'Неверная почта или пароль' })
                } else if (result?.ok) {
                    push(redirectUrl)
                }
            }
        } catch (err) {
            dispatch({
                type: 'setError',
                value: 'Ошибка при входе: ' + (err instanceof Error ? err.message : ''),
            })
        } finally {
            dispatch({ type: 'setSubmitting', value: false })
        }
    }

    const handleOAuthLogin = async (provider: SupportedOAuthProvider) => {
        dispatch({ type: 'setSubmitting', value: true })
        dispatch({ type: 'clearError' })
        try {
            const result = await signIn(provider, { callbackUrl: '/', redirect: false })
            if (result?.error) {
                dispatch({
                    type: 'setError',
                    value:
                        result.error === 'Configuration'
                            ? `Вход через ${provider} не настроен на сервере (проверьте переменные окружения).`
                            : `Не удалось войти через ${provider}: ${result.error}`,
                })
                dispatch({ type: 'setSubmitting', value: false })
                return
            }
            if (result?.url) {
                window.location.assign(result.url)
                return
            }
            dispatch({ type: 'setSubmitting', value: false })
        } catch {
            dispatch({ type: 'setError', value: 'Ошибка при входе через ' + provider })
            dispatch({ type: 'setSubmitting', value: false })
        }
    }

    const visibleOAuth = supportedOAuthProviders.filter((p) => state.oauthProviders && state.oauthProviders[p.id])
    const { email, password, otp, authMode, otpSent, error, isSubmitting } = state

    return (
        <div className={styles.wrapper}>
            <div className={styles.loginContainer}>
                <Link href="/listings" className={styles.backButton}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M15 18L9 12L15 6" stroke="#757575" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    <span>Назад</span>
                </Link>

                <div className={styles.header}>
                    <h1 className={styles.title}>Войдите в аккаунт</h1>
                    <p className={styles.description}>
                        {authMode === 'otp'
                            ? 'Мы отправим 6-значный код подтверждения. Если аккаунта ещё нет, он будет создан автоматически.'
                            : 'Войдите в систему, чтобы получить доступ к панели управления, настройкам и объектам.'}
                    </p>
                </div>

                <div className={styles.authTabs}>
                    <button
                        type="button"
                        className={`${styles.authTab} ${authMode === 'password' ? styles.authTabActive : ''}`}
                        onClick={() => dispatch({ type: 'setAuthMode', value: 'password' })}
                    >
                        По паролю
                    </button>
                    <button
                        type="button"
                        className={`${styles.authTab} ${authMode === 'otp' ? styles.authTabActive : ''}`}
                        onClick={() => dispatch({ type: 'setAuthMode', value: 'otp' })}
                    >
                        По коду на почту
                    </button>
                </div>

                {error && (
                    <div className={styles.error}>{error}</div>
                )}

                {authMode === 'otp' && otpSent && (
                    <div className={styles.otpInfo}>
                        Код отправлен на{' '}
                        <span className={styles.copyEmailWrapper}>
                            <button
                                type="button"
                                className={styles.copyEmailBtn}
                                onClick={handleCopyEmail}
                                title={copiedEmail ? 'Скопировано в буфер обмена' : 'Нажмите, чтобы скопировать'}
                            >
                                {email}
                            </button>
                            {copiedEmail && (
                                <span className={styles.copyTooltip} role="status">
                                    Скопировано!
                                </span>
                            )}
                        </span>
                        . Проверьте почту и введите код ниже.
                    </div>
                )}

                <form onSubmit={handleLogin} className={styles.form}>
                    <div className={styles.inputsBlock}>
                        <Input
                            label="Почта"
                            type="email"
                            value={email}
                            onChange={(e) => dispatch({ type: 'setEmail', value: e.target.value })}
                            placeholder="example@email.com"
                            required
                            disabled={isSubmitting || (authMode === 'otp' && otpSent)}
                            autoComplete="username"
                            size="medium"
                            state={isSubmitting ? "disabled" : error && email ? "error" : "enabled"}
                        />

                        {authMode === 'password' ? (
                            <Input
                                label="Пароль"
                                type="password"
                                value={password}
                                onChange={(e) => dispatch({ type: 'setPassword', value: e.target.value })}
                                placeholder="••••••••"
                                required
                                disabled={isSubmitting}
                                autoComplete="current-password"
                                size="medium"
                                showPasswordToggle={true}
                                state={isSubmitting ? "disabled" : error && password ? "error" : "enabled"}
                            />
                        ) : otpSent ? (
                            <>
                                <div className={styles.inputContainer}>
                                    <label className={styles.inputLabel}>Код подтверждения</label>
                                    <InputOTP
                                        id="otp-code"
                                        maxLength={6}
                                        value={otp}
                                        onChange={(val) => dispatch({ type: 'setOtp', value: val })}
                                        onComplete={handleOtpComplete}
                                        fullWidth
                                        disabled={isSubmitting}
                                        hasError={Boolean(error && otp)}
                                        autoFocus
                                    >
                                        <InputOTPGroup>
                                            <InputOTPSlot index={0} />
                                            <InputOTPSlot index={1} />
                                            <InputOTPSlot index={2} />
                                        </InputOTPGroup>
                                        <InputOTPSeparator />
                                        <InputOTPGroup>
                                            <InputOTPSlot index={3} />
                                            <InputOTPSlot index={4} />
                                            <InputOTPSlot index={5} />
                                        </InputOTPGroup>
                                    </InputOTP>
                                </div>
                                <div className={styles.otpActions}>
                                    <span>Не пришёл код?</span>
                                    <button
                                        type="button"
                                        onClick={handleSendOtp}
                                        disabled={timer > 0 || isSubmitting}
                                        className={styles.resendBtn}
                                    >
                                        {timer > 0 ? `Отправить снова через ${timer}с` : 'Отправить повторно'}
                                    </button>
                                </div>
                            </>
                        ) : null}
                    </div>

                    <button
                        className={styles.loginButton}
                        type="submit"
                        disabled={isSubmitting}
                    >
                        {isSubmitting
                            ? 'Загрузка...'
                            : authMode === 'otp'
                            ? !otpSent
                                ? 'Получить код'
                                : 'Подтвердить и войти'
                            : 'Войти'}
                    </button>
                </form>

                {visibleOAuth.length > 0 && (
                    <>
                        <div className={styles.divider}>
                            <span>или</span>
                        </div>

                        <div className={styles.oauthButtons}>
                            {visibleOAuth.map((provider) => (
                                <button
                                    key={provider.id}
                                    type="button"
                                    className={styles.oauthButton}
                                    onClick={() => void handleOAuthLogin(provider.id)}
                                    disabled={isSubmitting}
                                >
                                    {provider.id === 'esia' ? (
                                        <EsiaIcon />
                                    ) : (
                                        <Image
                                            src={provider.iconSrc}
                                            alt={provider.iconAlt}
                                            width={24}
                                            height={24}
                                            style={{ pointerEvents: 'none' }}
                                        />
                                    )}
                                    <span>Войти через {provider.label}</span>
                                </button>
                            ))}
                        </div>
                    </>
                )}

                {authMode === 'password' && (
                    <Link href="/forgot-password" className={styles.forgotPassword}>
                        Забыли пароль?
                    </Link>
                )}

                <div className={styles.separator}></div>

                <div className={styles.registerLink}>
                    <p>
                        Нет аккаунта?{' '}
                        <Link href="/register" className={styles.registerLinkText}>
                            Создать
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    )
}
