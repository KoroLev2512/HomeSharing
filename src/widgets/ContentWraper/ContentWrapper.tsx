"use client";

import classNames from "classnames";
import React from "react";
import { usePathname } from "next/navigation";
import { Footer } from "@/widgets/Footer";
import styles from "./styles.module.scss";

const NO_FOOTER_ROUTES = [
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
];

const ContentWrapper = ({ children }: React.PropsWithChildren) => {
    const pathname = usePathname();
    const shouldHideFooter = NO_FOOTER_ROUTES.some((route) => pathname?.startsWith(route));

    return (
        <div
            className={classNames(
                styles.outerWrapper
            )}
        >
            <main className={styles.wrapper}>
                {children}
                {!shouldHideFooter && <Footer />}
            </main>
        </div>
    );
};

export default ContentWrapper;
