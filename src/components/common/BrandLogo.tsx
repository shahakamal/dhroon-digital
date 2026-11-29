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
          d="M8.5 10.5L16 23.5L23.5 10.5"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 10.5L16 16.5L19.5 10.5"
          stroke="#93C5FD"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="24" r="1.6" fill="#38BDF8" />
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
