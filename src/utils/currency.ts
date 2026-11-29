export type CurrencyCode =
  | 'USD'
  | 'BDT'
  | 'SAR'
  | 'MYR'
  | 'INR'
  | 'EUR'
  | 'GBP'
  | 'AED'
  | 'QAR'
  | 'KWD'
  | 'OMR'
  | 'BHD'
  | 'SGD'
  | 'AUD'
  | 'CAD'
  | 'JPY';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
  country: string;
  rateFromUsd: number;
  decimals: number;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', country: 'United States', rateFromUsd: 1, decimals: 2 },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', country: 'Bangladesh', rateFromUsd: 119.5, decimals: 0 },
  { code: 'SAR', symbol: '﷼', name: 'Saudi Riyal', country: 'Saudi Arabia', rateFromUsd: 3.75, decimals: 2 },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', country: 'Malaysia', rateFromUsd: 4.45, decimals: 2 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', country: 'India', rateFromUsd: 84.5, decimals: 0 },
  { code: 'EUR', symbol: '€', name: 'Euro', country: 'Eurozone', rateFromUsd: 0.95, decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', country: 'United Kingdom', rateFromUsd: 0.79, decimals: 2 },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', country: 'United Arab Emirates', rateFromUsd: 3.67, decimals: 2 },
  { code: 'QAR', symbol: 'ر.ق', name: 'Qatari Riyal', country: 'Qatar', rateFromUsd: 3.64, decimals: 2 },
  { code: 'KWD', symbol: 'د.ك', name: 'Kuwaiti Dinar', country: 'Kuwait', rateFromUsd: 0.307, decimals: 2 },
  { code: 'OMR', symbol: 'ر.ع.', name: 'Omani Rial', country: 'Oman', rateFromUsd: 0.385, decimals: 2 },
  { code: 'BHD', symbol: '.د.ب', name: 'Bahraini Dinar', country: 'Bahrain', rateFromUsd: 0.377, decimals: 2 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', country: 'Singapore', rateFromUsd: 1.34, decimals: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', country: 'Australia', rateFromUsd: 1.54, decimals: 2 },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', country: 'Canada', rateFromUsd: 1.4, decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', country: 'Japan', rateFromUsd: 154, decimals: 0 },
];

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyMeta> = SUPPORTED_CURRENCIES.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<CurrencyCode, CurrencyMeta>,
);

export function resolveCurrency(code?: string): CurrencyMeta {
  if (!code) return CURRENCY_MAP.USD;
  const upper = code.trim().toUpperCase() as CurrencyCode;
  return CURRENCY_MAP[upper] ?? CURRENCY_MAP.USD;
}

export function isSupportedCurrencyCode(code?: string): code is CurrencyCode {
  if (!code) return false;
  return Object.prototype.hasOwnProperty.call(CURRENCY_MAP, code.trim().toUpperCase());
}

export function convertUsdAmount(amountUsd: number, currencyCode: CurrencyCode): number {
  const meta = CURRENCY_MAP[currencyCode] ?? CURRENCY_MAP.USD;
  const raw = amountUsd * meta.rateFromUsd;
  const factor = Math.pow(10, meta.decimals);
  return Math.round(raw * factor) / factor;
}

export function formatMoney(
  amountUsd: number,
  currencyCode: CurrencyCode = 'USD',
  options?: { compactDecimals?: boolean; includeCode?: boolean },
): string {
  const meta = CURRENCY_MAP[currencyCode] ?? CURRENCY_MAP.USD;
  const isNegative = amountUsd < 0;
  const absConverted = convertUsdAmount(Math.abs(amountUsd), meta.code);
  const decimals = options?.compactDecimals && absConverted % 1 === 0 ? 0 : meta.decimals;
  const formattedNumber = absConverted.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const sign = isNegative ? '-' : '';
  const suffix = options?.includeCode ? ` ${meta.code}` : '';
  return `${sign}${meta.symbol}${formattedNumber}${suffix}`;
}
