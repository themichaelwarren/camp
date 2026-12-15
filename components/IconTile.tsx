import React from 'react';
import type { Tone } from '../utils';

const SIZES = { sm: 'w-7 h-7 text-xs', md: 'w-9 h-9 text-sm', lg: 'w-11 h-11 text-base' } as const;

/** An icon in a soft tinted circle (styles/app.css, "Pastel tints"). */
const IconTile: React.FC<{ icon: string; tone: Tone; size?: keyof typeof SIZES; className?: string; brand?: boolean }> = ({ icon, tone, size = 'md', className = '', brand }) => (
  <span className={`camp-tile camp-tone-${tone} ${SIZES[size]} ${className}`} aria-hidden="true">
    <i className={`${brand ? 'fa-brands' : 'fa-solid'} ${icon}`}></i>
  </span>
);

export default IconTile;
