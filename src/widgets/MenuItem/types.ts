import React from "react";

export type MenuSubItem = {
    name: string;
    href: string;
};

export type MenuItemProps = {
    icon: React.ReactElement;
    name: string;
    href: string;
    isClosed?: boolean;
    children?: MenuSubItem[];
};
