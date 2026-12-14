import React, { memo, useEffect, useState } from "react";
import { MenuItemProps } from "./types";
import styles from "./styles.module.scss";
import Link from "next/link";
import classNames from "classnames";
import { useAppStore } from "@/shared/store/appStore";

const isRouteMatch = (active: string, href: string): boolean => {
    if (!active) return false;
    return active === href || active.startsWith(`${href}/`);
};

const MenuItemComponent = ({
    icon,
    name,
    href = "#",
    active,
    isClosed,
    children,
}: MenuItemProps & { active: string }) => {
    const menuPageIsOpen = useAppStore((state) => state.menuPageIsOpen);
    const toggleMenuPage = useAppStore((state) => state.toggleMenuPage);

    const hasChildren = Boolean(children && children.length > 0);
    const isChildActive = Boolean(
        hasChildren && children!.some((child) => isRouteMatch(active, child.href)),
    );
    const [expanded, setExpanded] = useState<boolean>(isChildActive);

    useEffect(() => {
        if (isChildActive) {
            setExpanded(true);
        }
    }, [isChildActive]);

    const handleClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (window.innerWidth <= 720) {
            toggleMenuPage(false);
        }
    };

    if (hasChildren && !isClosed) {
        return (
            <div className={styles.menuGroup}>
                <button
                    type="button"
                    aria-expanded={expanded}
                    className={classNames(styles.menuItemButton, {
                        [styles.menuItemButtonActive]: isChildActive || expanded,
                    })}
                    onClick={(e) => {
                        e.stopPropagation();
                        setExpanded((prev) => !prev);
                    }}
                >
                    {icon}
                    <span className={styles.menuItemText}>{name}</span>
                    <svg
                        className={classNames(styles.chevron, { [styles.chevronOpen]: expanded })}
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                    >
                        <path
                            d="M4 6L8 10L12 6"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                </button>

                {expanded && (
                    <div className={styles.subMenu}>
                        {children!.map((child) => {
                            const childActive = isRouteMatch(active, child.href);
                            return (
                                <Link
                                    key={child.href}
                                    href={child.href}
                                    className={classNames(styles.subMenuItem, {
                                        [styles.subMenuItemActive]: childActive,
                                    })}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (window.innerWidth <= 720) {
                                            toggleMenuPage(false);
                                        }
                                    }}
                                >
                                    {child.name}
                                </Link>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    }

    return (
        <div
            className={classNames(styles.menuItem, {
                [styles.openNav]: menuPageIsOpen,
                [styles.active]: href === active || isChildActive,
                [styles.menuItemClosed]: isClosed,
            })}
            onClick={handleClick}
        >
            <Link
                href={href}
                onClick={(e) => {
                    e.stopPropagation();
                }}
            >
                {icon}
                <span className={classNames(styles.menuItemText, { [styles.toggleBeforeOpen]: menuPageIsOpen })}>
                    {name}
                </span>
            </Link>
        </div>
    );
};

export const MenuItem = memo(MenuItemComponent);
