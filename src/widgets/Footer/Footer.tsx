import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import styles from './Footer.module.scss';

const LANDING_URL = 'https://homesharing-landing.vercel.app';

interface FooterProps {
    className?: string;
    landingBaseUrl?: string;
}

export const Footer: React.FC<FooterProps> = ({
    className = '',
    landingBaseUrl = LANDING_URL,
}) => {
    const currentYear = new Date().getFullYear();

    return (
        <footer className={`${styles.footer} ${className}`.trim()}>
            <div className={styles.footerContent}>
                <div className={styles.footerMain}>
                    <div className={styles.footerLeft}>
                        <div className={styles.footerLogo}>
                            <Link href="/">
                                <Image
                                    src="/icons/footer/footer_logo_1.svg"
                                    alt="HomeSharing"
                                    width={73}
                                    height={40}
                                    priority={false}
                                />
                            </Link>
                            <a href="https://fasie.ru/" target="_blank" rel="noopener noreferrer">
                                <Image
                                    src="/icons/footer/footer_lodo_2.svg"
                                    alt="Фонд содействия инновациям"
                                    width={78}
                                    height={40}
                                    priority={false}
                                />
                            </a>
                            <a href="https://univertechpred.ru/" target="_blank" rel="noopener noreferrer">
                                <Image
                                    src="/icons/footer/footer_logo_3.svg"
                                    alt="Платформа университетского технологического предпринимательства"
                                    width={53}
                                    height={40}
                                    priority={false}
                                />
                            </a>
                        </div>
                        <div className={styles.footerContact}>
                            <p className={styles.footerContactItem}>
                                <a href="mailto:info@home-share.ru">info@home-share.ru</a>
                            </p>
                        </div>
                    </div>
                    <div className={styles.footerRight}>
                        <nav className={styles.footerNav}>
                            <a href={`${landingBaseUrl}/#technologies`} className={styles.footerNavLink}>
                                Технологии
                            </a>
                            <a href={`${landingBaseUrl}/#about`} className={styles.footerNavLink}>
                                О нас
                            </a>
                            <a href={`${landingBaseUrl}/#for-whom`} className={styles.footerNavLink}>
                                Для кого
                            </a>
                            <a href={`${landingBaseUrl}/#advantages`} className={styles.footerNavLink}>
                                Преимущества
                            </a>
                            <a href={`${landingBaseUrl}/#tariffs`} className={styles.footerNavLink}>
                                Тарифы
                            </a>
                            <a href={`${landingBaseUrl}/#contacts`} className={styles.footerNavLink}>
                                Контакты
                            </a>
                        </nav>
                    </div>
                </div>
                <div className={styles.footerBottom}>
                    <div className={styles.footerLinks}>
                        <Link
                            href={`${landingBaseUrl}/privacy`}
                            className={styles.footerLink}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Политика конфиденциальности
                        </Link>
                        <Link
                            href={`${landingBaseUrl}/terms`}
                            className={styles.footerLink}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Пользовательское соглашение
                        </Link>
                    </div>
                    <div className={styles.footerCopyright}>
                        © ООО «Хоумшеринг», {currentYear}
                    </div>
                </div>
            </div>
        </footer>
    );
};
