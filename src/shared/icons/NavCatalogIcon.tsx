import React from "react";
import { IconProps } from "./types";

export const NavCatalogIcon = ({ width = 20, height = 20, color = "#000000" }: IconProps): React.JSX.Element => {
    return (
        <svg width={width} height={height} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="3.75" y="3.75" width="6.75" height="6.75" rx="1.75" stroke={color} strokeWidth="1.8" />
            <rect x="13.5" y="3.75" width="6.75" height="6.75" rx="1.75" stroke={color} strokeWidth="1.8" />
            <rect x="3.75" y="13.5" width="6.75" height="6.75" rx="1.75" stroke={color} strokeWidth="1.8" />
            <rect x="13.5" y="13.5" width="6.75" height="6.75" rx="1.75" stroke={color} strokeWidth="1.8" />
        </svg>
    );
};
