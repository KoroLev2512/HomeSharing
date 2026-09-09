import { AuthOptions } from "next-auth"
import GithubProvider from "next-auth/providers/github"
import GoogleProvider from "next-auth/providers/google"
import CredentialsProvider from "next-auth/providers/credentials"
import bcrypt from "bcrypt"
import { getServiceClient } from "@/shared/utils/supabase/service"
import { serverEnv } from "@/shared/configs/serverEnv"
import { createEsiaMockProvider } from "@/shared/lib/esiaProvider"
import { RentalEventLog } from "@/shared/lib/rentalEventLog"

const oauthProviders = []

if (serverEnv.github) {
    oauthProviders.push(
        GithubProvider({
            clientId: serverEnv.github.clientId,
            clientSecret: serverEnv.github.clientSecret,
        }),
    )
}

if (serverEnv.google) {
    oauthProviders.push(
        GoogleProvider({
            clientId: serverEnv.google.clientId,
            clientSecret: serverEnv.google.clientSecret,
        }),
    )
}

if (serverEnv.esiaMockEnabled) {
    oauthProviders.push(createEsiaMockProvider())
}

export const authOptions: AuthOptions = {
    providers: [
        ...oauthProviders,
        CredentialsProvider({
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "email" },
                password: { label: "Password", type: "password" },
                otp: { label: "OTP", type: "text" },
            },
            async authorize(credentials) {
                if (!credentials) {
                    console.error("[AUTH] Missing credentials object")
                    return null
                }

                const email = credentials.email?.toLowerCase().trim()
                if (!email) {
                    console.error("[AUTH] Missing email")
                    return null
                }

                const supabase = getServiceClient()

                // Сценарий 1: Авторизация по одноразовому коду (OTP)
                if (credentials.otp && credentials.otp.trim().length > 0) {
                    const otpCode = credentials.otp.trim()
                    const identifier = `otp:${email}`
                    const isDev = process.env.NODE_ENV !== 'production'
                    const isDevMasterCode = isDev && otpCode === '123456'

                    try {
                        if (!isDevMasterCode) {
                            const { data: tokenRecord, error: tokenError } = await supabase
                                .from('VerificationToken')
                                .select('*')
                                .eq('identifier', identifier)
                                .maybeSingle()

                            if (tokenError || !tokenRecord) {
                                console.error("[AUTH][OTP] Verification token not found for:", email)
                                return null
                            }

                            if (new Date(tokenRecord.expires) < new Date()) {
                                console.error("[AUTH][OTP] Verification token expired for:", email)
                                await supabase.from('VerificationToken').delete().eq('identifier', identifier)
                                return null
                            }

                            const isOtpValid = await bcrypt.compare(otpCode, tokenRecord.token)
                            if (!isOtpValid) {
                                console.error("[AUTH][OTP] Invalid OTP code for:", email)
                                return null
                            }

                            // Удаляем использованный токен
                            await supabase.from('VerificationToken').delete().eq('identifier', identifier)
                        } else {
                            console.log(`[AUTH][OTP] 🚀 Dev mode: master code 123456 accepted for ${email}`)
                            // Очищаем токен, если он был сгенерирован
                            await supabase.from('VerificationToken').delete().eq('identifier', identifier)
                        }

                        // Ищем пользователя или автоматически создаём нового
                        let { data: user } = await supabase
                            .from('User')
                            .select('*')
                            .eq('email', email)
                            .maybeSingle()

                        if (!user) {
                            const defaultName = email.split('@')[0]
                            const { data: newUser, error: createError } = await supabase
                                .from('User')
                                .insert({
                                    email,
                                    name: defaultName,
                                    password: null,
                                    isAdmin: false,
                                    isUser: true,
                                    isService: false,
                                })
                                .select()
                                .single()

                            if (createError || !newUser) {
                                console.error("[AUTH][OTP] Failed to auto-register user:", createError)
                                return null
                            }
                            user = newUser
                            console.log("[AUTH][OTP] New user auto-registered via OTP:", email)
                        }

                        void RentalEventLog.write({
                            eventType: 'user.login_otp',
                            aggregateType: 'user',
                            aggregateId: user.id,
                            actorUserId: user.id,
                            payload: { email, method: 'email_otp' },
                        })

                        const activeRole = (user.active_role as 'guest' | 'host') || (user.isService ? 'host' : 'guest')

                        return {
                            id: user.id,
                            email: user.email,
                            name: user.name,
                            image: user.image,
                            isAdmin: user.isAdmin ?? false,
                            isHost: user.isService ?? false,
                            isUser: user.isUser ?? true,
                            activeRole,
                            hasHostRole: Boolean(user.isService),
                            hasGuestRole: Boolean(user.isUser ?? true),
                        }
                    } catch (err) {
                        console.error("[AUTH][OTP] Error verifying OTP:", err)
                        return null
                    }
                }

                // Сценарий 2: Авторизация по паролю
                if (!credentials.password) {
                    console.error("[AUTH] Missing password")
                    return null
                }

                try {
                    const { data: user, error } = await supabase
                        .from('User')
                        .select('*')
                        .eq('email', email)
                        .maybeSingle()

                    if (error) {
                        console.error("[AUTH] Database error:", error)
                        return null
                    }

                    if (!user) {
                        console.error("[AUTH] User not found:", email)
                        return null
                    }

                    if (!user.password) {
                        console.error("[AUTH] User has no password (registered via OAuth or OTP):", email)
                        return null
                    }

                    // Verify password
                    const isPasswordValid = await bcrypt.compare(
                        credentials.password,
                        user.password
                    )

                    if (!isPasswordValid) {
                        console.error("[AUTH] Invalid password for user:", email)
                        return null
                    }

                    console.log("[AUTH] Successfully authenticated user with password:", user.email)

                    const activeRole = (user.active_role as 'guest' | 'host') || (user.isService ? 'host' : 'guest')

                    return {
                        id: user.id,
                        email: user.email,
                        name: user.name,
                        image: user.image,
                        isAdmin: user.isAdmin ?? false,
                        isHost: user.isService ?? false,
                        isUser: user.isUser ?? true,
                        activeRole,
                        hasHostRole: Boolean(user.isService),
                        hasGuestRole: Boolean(user.isUser ?? true),
                    }
                } catch (error) {
                    console.error("[AUTH] Authentication error:", error);
                    return null
                }
            }
        })
    ],
    session: {
        strategy: "jwt",
    },
    callbacks: {
        async jwt({ token, user, account, trigger, session }) {
            if (user && account?.provider === "esia") {
                try {
                    const supabase = getServiceClient()
                    const email = user.email ?? ""
                    let dbUser: any = null

                    if (email) {
                        const { data: existing } = await supabase
                            .from("User")
                            .select("*")
                            .eq("email", email)
                            .maybeSingle()
                        dbUser = existing
                    }

                    if (!dbUser) {
                        const { data: created, error: createError } = await supabase
                            .from("User")
                            .insert({
                                email: email || `esia-${user.id}@example.local`,
                                name: user.name ?? null,
                                image: null,
                                password: null,
                                isAdmin: false,
                                isUser: true,
                                isService: false,
                                active_role: 'guest',
                            })
                            .select()
                            .single()

                        if (createError) {
                            console.error("[AUTH][esia] Failed to create user:", createError)
                        }
                        dbUser = created
                    }

                    if (dbUser) {
                        token.id = dbUser.id
                        token.name = dbUser.name ?? user.name ?? null
                        token.email = dbUser.email ?? email
                        token.image = dbUser.image ?? null
                        token.picture = dbUser.image ?? null
                        token.isAdmin = dbUser.isAdmin ?? false
                        token.isHost = dbUser.isService ?? false
                        token.isUser = dbUser.isUser ?? true
                        token.activeRole = dbUser.active_role || (dbUser.isService ? 'host' : 'guest')
                        token.hasHostRole = dbUser.isService ?? false
                        token.hasGuestRole = dbUser.isUser ?? true

                        // Сохраняем esia_sub и esia_verified_at (§4.1 диплома)
                        const esiaSub = user.id ?? null
                        if (esiaSub && !dbUser.esia_sub) {
                            const now = new Date().toISOString()
                            await getServiceClient().from("User").update({
                                esia_sub: esiaSub,
                                esia_verified_at: now,
                            }).eq("id", dbUser.id)

                            // Событие в аудит-журнал (§3.4, §4.1)
                            void RentalEventLog.write({
                                eventType: 'user.esia_verified',
                                aggregateType: 'user',
                                aggregateId: dbUser.id,
                                actorUserId: dbUser.id,
                                payload: { esiaSub, email, verifiedAt: now },
                            })
                        }
                    } else if (user) {
                        // Не выходим из jwt до общего merge: при сбое Supabase иначе токен остаётся пустым и OAuth падает → редирект на /login.
                        token.id = user.id
                        token.name = user.name
                        token.email = user.email
                        token.image = user.image
                        token.picture = user.image
                        token.isAdmin = user.isAdmin ?? false
                        token.isHost = user.isHost ?? false
                        token.isUser = user.isUser ?? true
                        token.activeRole = user.activeRole || (user.isHost ? 'host' : 'guest')
                        token.hasHostRole = user.hasHostRole ?? Boolean(user.isHost)
                        token.hasGuestRole = user.hasGuestRole ?? Boolean(user.isUser ?? true)
                    }
                    return token
                } catch (err) {
                    console.error("[AUTH][esia] jwt linking failed:", err)
                }
            }

            if (user) {
                token.id = user.id
                token.name = user.name
                token.email = user.email
                token.image = user.image
                token.picture = user.image
                token.isAdmin = user.isAdmin
                token.isHost = user.isHost
                token.isUser = user.isUser
                token.activeRole = user.activeRole || (user.isHost ? 'host' : 'guest')
                token.hasHostRole = user.hasHostRole ?? Boolean(user.isHost)
                token.hasGuestRole = user.hasGuestRole ?? Boolean(user.isUser ?? true)
            }

            if (trigger === 'update' && session?.user) {
                if (typeof session.user.name !== 'undefined') token.name = session.user.name
                if (typeof session.user.email !== 'undefined') token.email = session.user.email
                if (typeof session.user.image !== 'undefined') {
                    token.image = session.user.image
                    token.picture = session.user.image
                }
                if (typeof session.user.isHost !== 'undefined') {
                    token.isHost = session.user.isHost
                    token.hasHostRole = session.user.isHost
                }
                if (typeof session.user.isAdmin !== 'undefined') token.isAdmin = session.user.isAdmin
                if (typeof session.user.isUser !== 'undefined') token.isUser = session.user.isUser
                if (typeof session.user.activeRole !== 'undefined') token.activeRole = session.user.activeRole
                if (typeof session.user.hasHostRole !== 'undefined') token.hasHostRole = session.user.hasHostRole
                if (typeof session.user.hasGuestRole !== 'undefined') token.hasGuestRole = session.user.hasGuestRole
            }
            return token
        },
        async session({ session, token }) {
            if (session.user) {
                session.user.id = token.id
                session.user.name = token.name ?? session.user.name
                session.user.email = token.email ?? session.user.email
                session.user.image = (token.image ?? token.picture) ?? session.user.image
                session.user.isAdmin = token.isAdmin
                session.user.isHost = token.isHost
                session.user.isUser = token.isUser
                session.user.activeRole = (token.activeRole as 'guest' | 'host') || (token.isHost ? 'host' : 'guest')
                session.user.hasHostRole = token.hasHostRole ?? Boolean(token.isHost)
                session.user.hasGuestRole = token.hasGuestRole ?? Boolean(token.isUser ?? true)
            }
            return session
        },
    },
    pages: {
        signIn: "/login",
    },
    secret: serverEnv.nextAuthSecret,
}
