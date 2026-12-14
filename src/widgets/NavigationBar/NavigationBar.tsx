"use client";

import React, {useMemo, useState, useEffect, useRef} from "react";
import Image from "next/image";
import {Logotype} from "@/shared/ui/Logotype";
import {Menu} from "@/widgets/Menu";
import {MenuItem} from "@/widgets/MenuItem";
import {MenuItemProps} from "@/widgets/MenuItem/types";
import {useAppStore} from "@/shared/store/appStore";
import classNames from "classnames";
import {usePathname, useRouter} from "next/navigation";
import compact from "lodash/compact";
import {
    AdminPanelIcon,
    HostCabinetIcon,
    NavBookingsIcon,
    NavCatalogIcon,
    NavFavoritesIcon,
    NavHomeIcon,
    NavMessagesIcon,
    NavNotificationsIcon,
    SettingsIcon,
    ProfileIcon
} from "@/shared/icons";
import {useSession, signOut} from "next-auth/react";
import {Burger} from "../../shared/ui/Burger";
import Link from "next/link";
import { MeService } from "@/shared/lib/meService";

import styles from "./styles.module.scss";

const NavigationBarToggle = ({ menuPageIsOpen }: { menuPageIsOpen: boolean }): React.JSX.Element => {
    const toggleMenuPage = useAppStore(state => state.toggleMenuPage);
    const toggleProfilePage = useAppStore(state => state.toggleProfilePage);
    const profilePageIsClose = useAppStore(state => state.profilePageIsClose);
    return (
        <button
            type="button"
            className={styles.burger}
            aria-expanded={menuPageIsOpen}
            aria-controls="nav-side-panel"
            aria-label={menuPageIsOpen ? 'Закрыть меню' : 'Открыть меню'}
            onClick={() => {
                toggleMenuPage();
                if (profilePageIsClose && window.innerWidth <= 720) {
                    toggleProfilePage();
                }
            }}
        >
            <Burger
                menuPageIsOpen={menuPageIsOpen}
            />
        </button>
    );
};

export const NavigationBar = (): React.JSX.Element => {
    const [isMobile, setIsMobile] = useState(false);

    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(window.innerWidth <= 720);
        };
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    const menuPageIsOpen = useAppStore(state => state.menuPageIsOpen);
    const toggleMenuPage = useAppStore(state => state.toggleMenuPage);
    const hydrateMenuPage = useAppStore(state => state.hydrateMenuPage);
    const route = usePathname();
    const { replace, push } = useRouter();
    const { data: session, status, update: updateSession } = useSession();
    const [isSigningOut, setIsSigningOut] = useState(false);
    const [isSwitchingRole, setIsSwitchingRole] = useState(false);
    const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
    const roleDropdownRef = useRef<HTMLDivElement>(null);

    const isAuthenticated = status === 'authenticated' && !!session?.user;
    const activeRole = (session?.user?.activeRole as 'guest' | 'host') || (session?.user?.isHost ? 'host' : 'guest');
    const isHostActive = isAuthenticated && activeRole === 'host';
    const canSwitchRole = Boolean(session?.user?.isHost || session?.user?.hasHostRole || session?.user?.isAdmin);

    useEffect(() => {
        if (!roleDropdownOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (roleDropdownRef.current && !roleDropdownRef.current.contains(e.target as Node)) {
                setRoleDropdownOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setRoleDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [roleDropdownOpen]);

    useEffect(() => {
        if (!menuPageIsOpen) {
            setRoleDropdownOpen(false);
        }
    }, [menuPageIsOpen]);

    const handleRoleSwitch = async (targetRole: 'guest' | 'host') => {
        if (isSwitchingRole || activeRole === targetRole) return;
        setIsSwitchingRole(true);
        try {
            await MeService.switchActiveRole(targetRole);
            await updateSession?.({
                user: {
                    ...session?.user,
                    activeRole: targetRole,
                    isHost: targetRole === 'host' ? true : session?.user?.isHost,
                }
            });
        } catch (err) {
            console.error('Failed to switch role in NavigationBar:', err);
        } finally {
            setIsSwitchingRole(false);
        }
    };

    const MenuItems: MenuItemProps[] = useMemo(() => {
        if (!isAuthenticated) {
            return [
                {icon: <NavHomeIcon width={24} height={24} color="#000000" />, name: "Главная", href: "/listings"},
                {icon: <NavFavoritesIcon width={24} height={24} color="#000000" />, name: "Избранное", href: "/favorites"},
            ];
        }

        if (isHostActive) {
            return compact([
                {icon: <NavHomeIcon width={24} height={24} color="#000000" />, name: "Главная", href: "/"},
                {
                    icon: <HostCabinetIcon width={24} height={24} color="#000000" />,
                    name: "Кабинет арендодателя",
                    href: "/host/listings",
                    children: [
                        { name: "Мои помещения", href: "/host/listings" },
                        { name: "Мониторинг проживаний", href: "/host/stays" },
                        { name: "Заявки на бронирование", href: "/host/bookings" },
                        { name: "Приглашения", href: "/host/invitations" },
                        { name: "Договоры найма", href: "/host/contracts" },
                    ],
                },
                {icon: <NavMessagesIcon width={24} height={24} color="#000000" />, name: "Сообщения", href: "/messages"},
                {icon: <NavNotificationsIcon width={24} height={24} color="#000000" />, name: "Уведомления", href: "/notifications"},
                session?.user?.isAdmin ? {icon: <AdminPanelIcon width={24} height={24} color="#000000" />, name: "Администрирование", href: "/admin"} : null,
                {icon: <SettingsIcon width={20} height={20} color="#000000" />, name: "Параметры", href: "/settings"},
            ]);
        }

        return compact([
            {icon: <NavHomeIcon width={24} height={24} color="#000000" />, name: "Главная", href: "/"},
            {icon: <NavCatalogIcon width={24} height={24} color="#000000" />, name: "Каталог", href: "/listings"},
            {icon: <NavFavoritesIcon width={24} height={24} color="#000000" />, name: "Избранное", href: "/favorites"},
            {icon: <NavBookingsIcon width={24} height={24} color="#000000" />, name: "Бронирования", href: "/bookings"},
            {icon: <NavMessagesIcon width={24} height={24} color="#000000" />, name: "Сообщения", href: "/messages"},
            {icon: <NavNotificationsIcon width={24} height={24} color="#000000" />, name: "Уведомления", href: "/notifications"},
            session?.user?.isAdmin ? {icon: <AdminPanelIcon width={24} height={24} color="#000000" />, name: "Администрирование", href: "/admin"} : null,
            {icon: <SettingsIcon width={20} height={20} color="#000000" />, name: "Параметры", href: "/settings"},
        ]);
    }, [isAuthenticated, isHostActive, session?.user?.isAdmin]);

    const homeHref = isAuthenticated ? "/" : "/listings";

    useEffect(() => {
        hydrateMenuPage();
    }, [hydrateMenuPage]);

    const handleSignOut = async () => {
        if (isSigningOut) return;

        setIsSigningOut(true);

        try {
            await signOut({
                callbackUrl: '/listings'
            });
        } catch (error) {
            replace('/listings');
        } finally {
            setIsSigningOut(false);
        }
    };

    const handleLoginClick = () => {
        push('/login');
    };

    const showMenu = menuPageIsOpen;
    const isItemActive = (href: string): boolean => {
        if (!route) return false;
        return route === href || route.startsWith(`${href}/`);
    };

    useEffect(() => {
        if (!showMenu) return;
        const onMouseDown = (e: MouseEvent) => {
            const t = e.target as HTMLElement;
            if (t.closest('[data-nav-panel]')) return;
            toggleMenuPage(false);
        };
        document.addEventListener('mousedown', onMouseDown);
        return () => document.removeEventListener('mousedown', onMouseDown);
    }, [showMenu, toggleMenuPage]);

    if (isMobile) {
        return (
            <nav className={styles.mobileBar} aria-label="Мобильная навигация">
                <ul className={styles.mobileNav}>
                    {MenuItems.map((item, index) => (
                        <li key={`${item.href}-${index}`} className={styles.mobileItem}>
                            <Link
                                href={item.href ?? '#'}
                                className={classNames(styles.mobileLink, {
                                    [styles.mobileLinkActive]: Boolean(item.href && isItemActive(item.href)),
                                })}
                            >
                                {item.icon}
                                <span className={styles.mobileLabel}>{item.name}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </nav>
        );
    }

    return (
        <div 
            className={classNames(styles.container, {[styles.closedBar]: showMenu})}
        >
            <div className={styles.header}>
                <div className={classNames(styles.toggle, styles.logoContainer)}>
                    <Link href={homeHref}>
                        <Logotype isOpen={!showMenu}/>
                    </Link>
                </div>
                <div className={classNames(styles.burgerBtnOpen, {[styles.burgerBtnClose]: showMenu})}>
                    <NavigationBarToggle menuPageIsOpen={showMenu} />
                </div>
            </div>
            <div className={classNames({ [styles.navigationWrapper]: showMenu })}>
                <div
                    id="nav-side-panel"
                    data-nav-panel
                    className={classNames(styles.navigation, { [styles.openNav]: showMenu })}
                >
                    <Menu isClosed={showMenu} isMobile={isMobile}>
                        {MenuItems.map((item) => (
                            <MenuItem {...item} key={item.href ?? item.name} active={route ?? ""} isClosed={showMenu}/>
                        ))}
                    </Menu>
                </div>
            </div>
            <div className={styles.user}>
                {isAuthenticated ? (
                    showMenu ? (
                        // Компактный вид (закрытый навбар): аватар + иконка выхода
                        <div className={styles.userRowCompact}>
                            <Link
                                href="/settings"
                                className={styles.avatarSettingsLink}
                                aria-label="Параметры"
                                onClick={() => toggleMenuPage(false)}
                            >
                                <div className={styles.avatar}>
                                    <Image
                                        src={typeof session.user.image === 'string' && session.user.image ? session.user.image : '/users/user_1.webp'}
                                        alt="Аватар"
                                        width={40}
                                        height={40}
                                    />
                                </div>
                            </Link>
                            <button
                                type="button"
                                onClick={handleSignOut}
                                className={styles.signOutIconBtn}
                                aria-label="Выйти"
                                disabled={isSigningOut}
                            >
                                {/* Иконка выхода */}
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                                    <mask id="mask0_738_8845" style={{ maskType: 'alpha' } as any} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
                                        <rect width="24" height="24" fill="#D9D9D9"/>
                                    </mask>
                                    <g mask="url(#mask0_738_8845)">
                                        <path d="M5 21C4.45 21 3.97917 20.8042 3.5875 20.4125C3.19583 20.0208 3 19.55 3 19V5C3 4.45 3.19583 3.97917 3.5875 3.5875C3.97917 3.19583 4.45 3 5 3H11C11.2833 3 11.5208 3.09583 11.7125 3.2875C11.9042 3.47917 12 3.71667 12 4C12 4.28333 11.9042 4.52083 11.7125 4.7125C11.5208 4.90417 11.2833 5 11 5H5V19H11C11.2833 19 11.5208 19.0958 11.7125 19.2875C11.9042 19.4792 12 19.7167 12 20C12 20.2833 11.9042 20.5208 11.7125 20.7125C11.5208 20.9042 11.2833 21 11 21H5ZM17.175 13H10C9.71667 13 9.47917 12.9042 9.2875 12.7125C9.09583 12.5208 9 12.2833 9 12C9 11.7167 9.09583 11.4792 9.2875 11.2875C9.47917 11.0958 9.71667 11 10 11H17.175L15.3 9.125C15.1167 8.94167 15.025 8.71667 15.025 8.45C15.025 8.18333 15.1167 7.95 15.3 7.75C15.4833 7.55 15.7167 7.44583 16 7.4375C16.2833 7.42917 16.525 7.525 16.725 7.725L20.3 11.3C20.5 11.5 20.6 11.7333 20.6 12C20.6 12.2667 20.5 12.5 20.3 12.7L16.725 16.275C16.525 16.475 16.2875 16.5708 16.0125 16.5625C15.7375 16.5542 15.5 16.45 15.3 16.25C15.1167 16.05 15.0292 15.8125 15.0375 15.5375C15.0458 15.2625 15.1417 15.0333 15.325 14.85L17.175 13Z" fill="black"/>
                                    </g>
                                </svg>
                            </button>
                        </div>
                    ) : (
                        // Полный вид (открытый навбар): имя/почта/роль и кнопка Выйти
                        <div className={styles.userInfo}>
                            <Link
                                href="/settings"
                                className={styles.avatarSettingsLink}
                                aria-label="Параметры"
                                onClick={() => toggleMenuPage(false)}
                            >
                                <div className={styles.avatarFull}>
                                    <Image
                                        src={typeof session.user.image === 'string' && session.user.image ? session.user.image : '/users/user_1.webp'}
                                        alt="Аватар"
                                        width={56}
                                        height={56}
                                    />
                                </div>
                            </Link>
                            <div className={styles.username}>
                                {session.user.name || session.user.email}
                            </div>
                            <div className={styles.email}>
                                {session.user.email}
                            </div>
                            <div className={styles.roleSelectorWrapper} ref={roleDropdownRef}>
                                {canSwitchRole ? (
                                    <button
                                        type="button"
                                        className={classNames(styles.roleTrigger, {
                                            [styles.roleTriggerOpen]: roleDropdownOpen,
                                        })}
                                        onClick={() => setRoleDropdownOpen(prev => !prev)}
                                        disabled={isSwitchingRole}
                                        aria-haspopup="listbox"
                                        aria-expanded={roleDropdownOpen}
                                        aria-label="Сменить роль пользователя"
                                    >
                                        <span className={styles.roleLabel}>
                                            {isHostActive ? 'Владелец' : 'Гость'}
                                        </span>
                                        <svg
                                            className={classNames(styles.roleChevron, {
                                                [styles.roleChevronOpen]: roleDropdownOpen,
                                            })}
                                            width="16"
                                            height="16"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            aria-hidden="true"
                                        >
                                            <polyline points="6 9 12 15 18 9" />
                                        </svg>
                                    </button>
                                ) : (
                                    <div className={styles.roleStaticLabel}>
                                        {session.user.isAdmin ? 'Администратор' : (isHostActive ? 'Владелец' : 'Гость')}
                                    </div>
                                )}

                                {canSwitchRole && roleDropdownOpen && (
                                    <div className={styles.roleDropdownMenu} role="listbox" aria-label="Доступные роли">
                                        <button
                                            type="button"
                                            role="option"
                                            aria-selected={!isHostActive}
                                            className={classNames(styles.roleDropdownItem, {
                                                [styles.roleDropdownItemActive]: !isHostActive,
                                            })}
                                            onClick={() => {
                                                if (isHostActive) {
                                                    handleRoleSwitch('guest');
                                                }
                                                setRoleDropdownOpen(false);
                                            }}
                                            disabled={isSwitchingRole}
                                        >
                                            <span>Гость</span>
                                            {!isHostActive && (
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                    <polyline points="20 6 9 17 4 12" />
                                                </svg>
                                            )}
                                        </button>
                                        <button
                                            type="button"
                                            role="option"
                                            aria-selected={isHostActive}
                                            className={classNames(styles.roleDropdownItem, {
                                                [styles.roleDropdownItemActive]: isHostActive,
                                            })}
                                            onClick={() => {
                                                if (!isHostActive) {
                                                    handleRoleSwitch('host');
                                                }
                                                setRoleDropdownOpen(false);
                                            }}
                                            disabled={isSwitchingRole}
                                        >
                                            <span>Владелец</span>
                                            {isHostActive && (
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                    <polyline points="20 6 9 17 4 12" />
                                                </svg>
                                            )}
                                        </button>
                                    </div>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={handleSignOut}
                                className={styles.signOutButton}
                                disabled={isSigningOut}
                            >
                                {isSigningOut ? 'Выход...' : 'Выйти'}
                            </button>
                        </div>
                    )
                ) : status === 'loading' ? (
                    <div className={styles.loaderContainer} aria-hidden>
                        <div className={classNames(styles.userSkeletonAvatar, styles.userSkeletonShimmer)} />
                        {!showMenu && (
                            <div className={styles.userSkeletonLines}>
                                <div className={classNames(styles.userSkeletonLine, styles.userSkeletonShimmer)} />
                                <div className={classNames(styles.userSkeletonLine, styles.userSkeletonLineShort, styles.userSkeletonShimmer)} />
                            </div>
                        )}
                    </div>
                ) : (
                    <div className={styles.userInfo}>
                        <button
                            type="button"
                            onClick={handleLoginClick}
                            className={classNames(styles.loginLink, {[styles.loginLinkClosed]: showMenu})}
                        >
                            {showMenu ? (
                                <ProfileIcon width={24} height={24} />
                            ) : (
                                'Войти'
                            )}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};
