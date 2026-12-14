import React from 'react';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md';
  label?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'light',
  size = 'md',
  label,
}) => {
  const isDarkSurface = variant === 'dark';
  const iconSize = size === 'sm' ? 24 : 28;

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="29"
          height="29"
          rx="7"
          fill={isDarkSurface ? '#1E40AF' : '#0F172A'}
          stroke={isDarkSurface ? '#60A5FA' : '#1E40AF'}
          strokeWidth="1.5"
        />
        <path
          d="M10 9H16.5C20.642 9 23.5 11.858 23.5 16C23.5 20.142 20.642 23 16.5 23H10V9Z"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M13.5 13V19"
          stroke="#93C5FD"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="17.5" cy="16" r="1.75" fill="#38BDF8" />
      </svg>
      {label !== undefined && (
        <span
          className={`font-display font-bold tracking-tight ${
            size === 'sm' ? 'text-base' : 'text-lg'
          } ${isDarkSurface ? 'text-white' : 'text-[#0F172A]'}`}
        >
          {label}
        </span>
      )}
    </span>
  );
};
