"use client";

import classNames from "classnames";
import React from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Footer } from "@/widgets/Footer";
import styles from "./styles.module.scss";

// Разделы личного кабинета и формы авторизации, где футер не должен отображаться
const CABINET_OR_AUTH_PREFIXES = [
    '/host',
    '/settings',
    '/profile',
    '/bookings',
    '/messages',
    '/notifications',
    '/admin',
    '/stays',
    '/contracts',
    '/checkin',
    '/checkout',
    '/onboarding',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/esia',
];

const ContentWrapper = ({ children }: React.PropsWithChildren) => {
    const pathname = usePathname();
    const { status } = useSession();

    // Футер скрывается в личном кабинете:
    // 1) Внутри всех подразделов кабинета (host, settings, bookings, messages, stays и т.д.)
    // 2) На главной (/), когда пользователь авторизован и отображается «Центр управления»
    // 3) В целом для любого авторизованного пользователя в приложении
    const isCabinetRoute = CABINET_OR_AUTH_PREFIXES.some((prefix) => pathname?.startsWith(prefix));
    const isCommandCenter = pathname === '/' && status === 'authenticated';
    const isPersonalCabinet = status === 'authenticated' || isCabinetRoute || isCommandCenter;

    return (
        <div
            className={classNames(
                styles.outerWrapper
            )}
        >
            <main className={styles.wrapper}>
                {children}
                {!isPersonalCabinet && <Footer />}
            </main>
        </div>
    );
};

export default ContentWrapper;
