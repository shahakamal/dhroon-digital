import React from 'react';
import { SUPPORTED_CURRENCIES, type CurrencyCode } from '../../utils/currency';

interface CurrencySelectorProps {
  value: CurrencyCode;
  onChange: (code: CurrencyCode) => void;
  compact?: boolean;
  ariaLabel?: string;
}

export const CurrencySelector: React.FC<CurrencySelectorProps> = ({
  value,
  onChange,
  compact = false,
  ariaLabel = 'Select display currency',
}) => {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value as CurrencyCode)}
      className={`font-mono text-xs text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1E40AF] ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-1.5'
      }`}
    >
      {SUPPORTED_CURRENCIES.map((cur) => (
        <option key={cur.code} value={cur.code}>
          {compact
            ? cur.symbol === cur.code
              ? cur.code
              : `${cur.symbol} ${cur.code}`
            : cur.symbol === cur.code
            ? `${cur.code} · ${cur.country}`
            : `${cur.symbol} ${cur.code} · ${cur.country}`}
        </option>
      ))}
    </select>
  );
};
