import React, { useMemo } from 'react';

export interface CountryDialOption {
  code: string;
  iso: string;
  label: string;
  example: string;
}

export const COUNTRY_DIAL_OPTIONS: CountryDialOption[] = [
  { code: '+1', iso: 'US', label: 'US / Canada (+1)', example: '415 555 0148' },
  { code: '+44', iso: 'GB', label: 'United Kingdom (+44)', example: '7700 900123' },
  { code: '+880', iso: 'BD', label: 'Bangladesh (+880)', example: '1711 004821' },
  { code: '+91', iso: 'IN', label: 'India (+91)', example: '98100 12345' },
  { code: '+971', iso: 'AE', label: 'UAE (+971)', example: '50 123 4567' },
  { code: '+966', iso: 'SA', label: 'Saudi Arabia (+966)', example: '50 123 4567' },
  { code: '+65', iso: 'SG', label: 'Singapore (+65)', example: '8123 4567' },
  { code: '+60', iso: 'MY', label: 'Malaysia (+60)', example: '12 345 6789' },
  { code: '+49', iso: 'DE', label: 'Germany (+49)', example: '171 1234567' },
  { code: '+33', iso: 'FR', label: 'France (+33)', example: '6 12 34 56 78' },
  { code: '+61', iso: 'AU', label: 'Australia (+61)', example: '412 345 678' },
  { code: '+81', iso: 'JP', label: 'Japan (+81)', example: '90 1234 5678' },
  { code: '+82', iso: 'KR', label: 'South Korea (+82)', example: '10 1234 5678' },
  { code: '+92', iso: 'PK', label: 'Pakistan (+92)', example: '300 1234567' },
  { code: '+94', iso: 'LK', label: 'Sri Lanka (+94)', example: '71 234 5678' },
  { code: '+977', iso: 'NP', label: 'Nepal (+977)', example: '984 1234567' },
  { code: '+62', iso: 'ID', label: 'Indonesia (+62)', example: '812 3456 7890' },
  { code: '+63', iso: 'PH', label: 'Philippines (+63)', example: '917 123 4567' },
  { code: '+66', iso: 'TH', label: 'Thailand (+66)', example: '81 234 5678' },
  { code: '+84', iso: 'VN', label: 'Vietnam (+84)', example: '91 234 56 78' },
  { code: '+90', iso: 'TR', label: 'Turkey (+90)', example: '532 123 4567' },
  { code: '+39', iso: 'IT', label: 'Italy (+39)', example: '347 123 4567' },
  { code: '+34', iso: 'ES', label: 'Spain (+34)', example: '612 34 56 78' },
  { code: '+31', iso: 'NL', label: 'Netherlands (+31)', example: '6 12345678' },
  { code: '+41', iso: 'CH', label: 'Switzerland (+41)', example: '78 123 45 67' },
  { code: '+46', iso: 'SE', label: 'Sweden (+46)', example: '70 123 45 67' },
  { code: '+48', iso: 'PL', label: 'Poland (+48)', example: '501 234 567' },
  { code: '+55', iso: 'BR', label: 'Brazil (+55)', example: '11 91234 5678' },
  { code: '+52', iso: 'MX', label: 'Mexico (+52)', example: '55 1234 5678' },
  { code: '+27', iso: 'ZA', label: 'South Africa (+27)', example: '82 123 4567' },
  { code: '+234', iso: 'NG', label: 'Nigeria (+234)', example: '802 123 4567' },
  { code: '+254', iso: 'KE', label: 'Kenya (+254)', example: '712 345678' },
  { code: '+20', iso: 'EG', label: 'Egypt (+20)', example: '100 123 4567' },
];

const SORTED_BY_CODE_LENGTH = [...COUNTRY_DIAL_OPTIONS].sort((a, b) => b.code.length - a.code.length);

export function detectDefaultDialCode(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.startsWith('Asia/Dhaka')) return '+880';
    if (tz.startsWith('Asia/Kolkata') || tz.startsWith('Asia/Calcutta')) return '+91';
    if (tz.startsWith('Asia/Dubai')) return '+971';
    if (tz.startsWith('Asia/Riyadh')) return '+966';
    if (tz.startsWith('Asia/Singapore')) return '+65';
    if (tz.startsWith('Asia/Kuala_Lumpur')) return '+60';
    if (tz.startsWith('Europe/London')) return '+44';
    if (tz.startsWith('Europe/Berlin')) return '+49';
    if (tz.startsWith('Europe/Paris')) return '+33';
    if (tz.startsWith('Australia/')) return '+61';
    if (tz.startsWith('America/')) return '+1';
  } catch {
    // ignore
  }
  return '+1';
}

function splitInternationalValue(
  rawValue: string,
  fallbackDialCode: string,
): { dialCode: string; localValue: string } {
  const cleaned = rawValue.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) {
    return { dialCode: fallbackDialCode, localValue: '' };
  }
  if (!cleaned.startsWith('+')) {
    return { dialCode: fallbackDialCode, localValue: cleaned.replace(/\D/g, '') };
  }
  const matched = SORTED_BY_CODE_LENGTH.find((opt) => cleaned.startsWith(opt.code));
  if (matched) {
    return {
      dialCode: matched.code,
      localValue: cleaned.slice(matched.code.length),
    };
  }
  return { dialCode: 'CUSTOM', localValue: cleaned };
}

interface InternationalPhoneInputProps {
  value: string;
  onChange: (fullNumber: string) => void;
  disabled?: boolean;
  required?: boolean;
  compact?: boolean;
  defaultDialCode?: string;
}

export const InternationalPhoneInput: React.FC<InternationalPhoneInputProps> = ({
  value,
  onChange,
  disabled = false,
  required = false,
  compact = false,
  defaultDialCode,
}) => {
  const initialDial = useMemo(() => defaultDialCode || detectDefaultDialCode(), [defaultDialCode]);
  const [selectedDial, setSelectedDial] = React.useState<string>(() => {
    const parsed = splitInternationalValue(value, initialDial);
    return parsed.dialCode;
  });

  const lastInternalValueRef = React.useRef<string>(value);

  // Sync dropdown only when an external value changes (e.g. demo preset or profile load)
  React.useEffect(() => {
    if (value === lastInternalValueRef.current) return;
    lastInternalValueRef.current = value;
    if (!value.trim()) {
      setSelectedDial(initialDial);
      return;
    }
    const parsed = splitInternationalValue(value, initialDial);
    setSelectedDial(parsed.dialCode);
  }, [value, initialDial]);

  const emitChange = (nextValue: string) => {
    lastInternalValueRef.current = nextValue;
    onChange(nextValue);
  };

  const localDisplay = useMemo(() => {
    if (selectedDial === 'CUSTOM') return value;
    const cleaned = value.trim().replace(/[\s\-().]/g, '');
    if (cleaned.startsWith(selectedDial)) {
      return cleaned.slice(selectedDial.length);
    }
    return cleaned.startsWith('+') ? cleaned : cleaned.replace(/\D/g, '');
  }, [value, selectedDial]);

  const activeOption = COUNTRY_DIAL_OPTIONS.find((o) => o.code === selectedDial);
  const heightClass = compact ? 'h-9 text-xs' : 'h-11 text-sm';

  const handleCountryChange = (nextDial: string) => {
    setSelectedDial(nextDial);
    if (nextDial === 'CUSTOM') {
      emitChange(value.startsWith('+') ? value : '+');
      return;
    }
    const digitsOnly = localDisplay.replace(/\D/g, '').replace(/^0+/, '');
    emitChange(digitsOnly ? `${nextDial}${digitsOnly}` : '');
  };

  const handleNumberInput = (raw: string) => {
    const trimmed = raw.trim();
    if (selectedDial === 'CUSTOM') {
      const digits = raw.replace(/\D/g, '');
      emitChange(digits ? `+${digits}` : trimmed.startsWith('+') ? '+' : '');
      return;
    }

    // If user pastes or types a full +country number directly, detect and preserve it cleanly
    if (trimmed.startsWith('+')) {
      const normalizedChars = `+${trimmed.slice(1).replace(/\D/g, '')}`;
      const matched = SORTED_BY_CODE_LENGTH.find((opt) => normalizedChars.startsWith(opt.code));
      if (matched) {
        setSelectedDial(matched.code);
      } else {
        setSelectedDial('CUSTOM');
      }
      emitChange(normalizedChars);
      return;
    }

    const rawDigits = raw.replace(/\D/g, '');
    if (/^8801[3-9][0-9]{8}$/.test(rawDigits)) {
      setSelectedDial('+880');
      emitChange(`+${rawDigits}`);
      return;
    }
    if (/^01[3-9][0-9]{8}$/.test(rawDigits)) {
      setSelectedDial('+880');
      emitChange(`+880${rawDigits.slice(1)}`);
      return;
    }

    const digits = rawDigits.replace(/^0+/, '');
    emitChange(digits ? `${selectedDial}${digits}` : '');
  };

  return (
    <div className="flex flex-1 min-w-0 gap-2">
      <select
        aria-label="Country dial code"
        disabled={disabled}
        value={selectedDial}
        onChange={(e) => handleCountryChange(e.target.value)}
        className={`${heightClass} w-[132px] sm:w-[152px] shrink-0 px-2.5 bg-white text-[#0F172A] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15 disabled:bg-slate-50 disabled:text-[#64748B]`}
      >
        {COUNTRY_DIAL_OPTIONS.map((opt) => (
          <option key={`${opt.iso}-${opt.code}`} value={opt.code}>
            {opt.iso} ({opt.code})
          </option>
        ))}
        <option value="CUSTOM">Other (+)</option>
      </select>

      <input
        type="tel"
        required={required}
        disabled={disabled}
        value={localDisplay}
        onChange={(e) => handleNumberInput(e.target.value)}
        placeholder={
          selectedDial === 'CUSTOM'
            ? '+CountryCode & Number'
            : activeOption
            ? activeOption.example
            : 'Phone number'
        }
        className={`${heightClass} flex-1 min-w-0 px-3.5 bg-white text-[#0F172A] border border-[#CBD5E1] rounded-lg placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15 disabled:bg-slate-50 disabled:text-[#64748B]`}
      />
    </div>
  );
};
