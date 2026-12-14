export type CurrencyCode = 'BDT' | 'USDT';

export const DEFAULT_CURRENCY: CurrencyCode = 'BDT';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
  country: string;
  rateFromUsd: number;
  decimals: number;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', country: 'Bangladesh', rateFromUsd: 119.5, decimals: 0 },
  { code: 'USDT', symbol: 'USDT', name: 'Tether USD', country: 'Global', rateFromUsd: 1, decimals: 2 },
];

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyMeta> = SUPPORTED_CURRENCIES.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<CurrencyCode, CurrencyMeta>,
);

export function resolveCurrency(code?: string): CurrencyMeta {
  if (!code) return CURRENCY_MAP.BDT;
  const upper = code.trim().toUpperCase() as CurrencyCode;
  return CURRENCY_MAP[upper] ?? CURRENCY_MAP.BDT;
}

export function isSupportedCurrencyCode(code?: string): code is CurrencyCode {
  if (!code) return false;
  return Object.prototype.hasOwnProperty.call(CURRENCY_MAP, code.trim().toUpperCase());
}

export function convertUsdAmount(amountUsd: number, currencyCode: CurrencyCode): number {
  const meta = CURRENCY_MAP[currencyCode] ?? CURRENCY_MAP.BDT;
  const raw = amountUsd * meta.rateFromUsd;
  const factor = Math.pow(10, meta.decimals);
  return Math.round(raw * factor) / factor;
}

export function formatMoney(
  amountUsd: number,
  currencyCode: CurrencyCode = DEFAULT_CURRENCY,
  options?: { compactDecimals?: boolean; includeCode?: boolean },
): string {
  const meta = CURRENCY_MAP[currencyCode] ?? CURRENCY_MAP.BDT;
  const isNegative = amountUsd < 0;
  const absConverted = convertUsdAmount(Math.abs(amountUsd), meta.code);
  const decimals = options?.compactDecimals && absConverted % 1 === 0 ? 0 : meta.decimals;
  const formattedNumber = absConverted.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const sign = isNegative ? '-' : '';
  if (meta.code === 'USDT') {
    return `${sign}${formattedNumber} USDT`;
  }
  const suffix = options?.includeCode ? ` ${meta.code}` : '';
  return `${sign}${meta.symbol}${formattedNumber}${suffix}`;
}
