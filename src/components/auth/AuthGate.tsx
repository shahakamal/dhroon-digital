import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  Smartphone,
  User,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import type { PublicUser } from '../../types';
import { BrandLogo } from '../common/BrandLogo';
import { InternationalPhoneInput } from '../common/InternationalPhoneInput';

interface AuthGateProps {
  isolatedAdminSite?: boolean;
  superAdminDomain?: string;
  pendingCheckoutCount?: number;
  onAuthenticated: (token: string, user: PublicUser) => void;
  onCancel: () => void;
}

interface OtpSendResponse {
  sent: boolean;
  normalizedMobile: string;
  maskedMobile: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  deliveryMode: 'SMS_GATEWAY' | 'SANDBOX_PREVIEW';
  previewCode?: string;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  isolatedAdminSite = false,
  superAdminDomain = 'superadmin.dhroon.digital',
  pendingCheckoutCount = 0,
  onAuthenticated,
  onCancel,
}) => {
  const [surface, setSurface] = useState<'SIGN_IN' | 'REGISTER'>('SIGN_IN');
  const [signInMethod, setSignInMethod] = useState<'PASSWORD' | 'MOBILE_OTP' | 'RESET_PASSWORD'>('PASSWORD');

  // Password sign-in state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Mobile OTP sign-in state
  const [otpLoginMobile, setOtpLoginMobile] = useState('');
  const [otpLoginNormalized, setOtpLoginNormalized] = useState('');
  const [otpLoginCode, setOtpLoginCode] = useState('');
  const [otpLoginSent, setOtpLoginSent] = useState(false);
  const [otpLoginCooldown, setOtpLoginCooldown] = useState(0);
  const [otpLoginPreviewCode, setOtpLoginPreviewCode] = useState<string | null>(null);

  // Password reset via SMS OTP state
  const [resetMobile, setResetMobile] = useState('');
  const [resetNormalized, setResetNormalized] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetPreviewCode, setResetPreviewCode] = useState<string | null>(null);

  // Registration & inline mobile verification state
  const [regForm, setRegForm] = useState({
    fullName: '',
    email: '',
    mobile: '',
    password: '',
    accountType: 'INDIVIDUAL' as 'INDIVIDUAL' | 'ORGANIZATION',
    orgName: '',
    orgType: 'Private Limited Enterprise',
    country: '',
    address: '',
  });
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regOtpSent, setRegOtpSent] = useState(false);
  const [regOtpCode, setRegOtpCode] = useState('');
  const [regOtpCooldown, setRegOtpCooldown] = useState(0);
  const [regOtpPreviewCode, setRegOtpPreviewCode] = useState<string | null>(null);
  const [regVerifiedMobile, setRegVerifiedMobile] = useState<string | null>(null);
  const [regVerificationToken, setRegVerificationToken] = useState<string | null>(null);

  // Super Admin state
  const [adminStatus, setAdminStatus] = useState<{
    envConfigured: boolean;
    claimed: boolean;
    mfaRequired?: boolean;
  } | null>(null);
  const [adminStatusError, setAdminStatusError] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminMfaCode, setAdminMfaCode] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);

  const loadAdminStatus = () => {
    setAdminStatusError(false);
    apiRequest<{ envConfigured: boolean; claimed: boolean; mfaRequired?: boolean }>(
      '/api/v1/auth/admin/status',
    )
      .then(setAdminStatus)
      .catch(() => {
        setAdminStatus(null);
        setAdminStatusError(true);
      });
  };

  useEffect(() => {
    if (isolatedAdminSite) {
      loadAdminStatus();
    }
  }, [isolatedAdminSite]);

  useEffect(() => {
    if (otpLoginCooldown <= 0) return;
    const id = window.setInterval(() => {
      setOtpLoginCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [otpLoginCooldown]);

  useEffect(() => {
    if (regOtpCooldown <= 0) return;
    const id = window.setInterval(() => {
      setRegOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [regOtpCooldown]);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResetCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resetCooldown]);

  const clearFeedback = () => {
    setError(null);
    setInfoNote(null);
  };

  const formatPrefillPhone = (raw: string): string => {
    const cleaned = raw.trim().replace(/[\s\-().]/g, '');
    if (!cleaned || cleaned.includes('@')) return '';
    if (cleaned.startsWith('00')) return `+${cleaned.slice(2)}`;
    if (/^01[3-9][0-9]{8}$/.test(cleaned)) return `+880${cleaned.slice(1)}`;
    if (/^8801[3-9][0-9]{8}$/.test(cleaned)) return `+${cleaned}`;
    if (/^\+[1-9][0-9]{6,14}$/.test(cleaned)) return cleaned;
    return '';
  };

  const switchToMobileOtpWithPrefill = () => {
    const prefill = formatPrefillPhone(loginIdentifier);
    if (prefill && !otpLoginMobile) {
      setOtpLoginMobile(prefill);
    }
    clearFeedback();
    setSignInMethod('MOBILE_OTP');
  };

  const switchToPasswordResetWithPrefill = () => {
    const prefill = formatPrefillPhone(loginIdentifier || otpLoginMobile);
    if (prefill && !resetMobile) {
      setResetMobile(prefill);
    }
    clearFeedback();
    setSignInMethod('RESET_PASSWORD');
  };

  const handleCustomerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const trimmedIdentifier = loginIdentifier.trim();
    if (!trimmedIdentifier) {
      setError('Enter your registered email or mobile number.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/v1/auth/login', {
        method: 'POST',
        body: { identifier: trimmedIdentifier, password: loginPassword },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendLoginOtp = async () => {
    clearFeedback();
    if (!otpLoginMobile.trim()) {
      setError('Enter your registered mobile number first.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await apiRequest<OtpSendResponse>('/api/v1/auth/mobile-otp/send', {
        method: 'POST',
        body: { mobile: otpLoginMobile, purpose: 'SIGN_IN' },
      });
      setOtpLoginNormalized(res.normalizedMobile);
      setOtpLoginSent(true);
      setOtpLoginCooldown(res.resendCooldownSeconds || 30);
      setOtpLoginPreviewCode(res.deliveryMode === 'SANDBOX_PREVIEW' && res.previewCode ? res.previewCode : null);
      setInfoNote(
        res.deliveryMode === 'SMS_GATEWAY'
          ? `Verification code sent to ${res.maskedMobile}.`
          : `Verification code generated for ${res.maskedMobile}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification code.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleOtpLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/v1/auth/login-otp', {
        method: 'POST',
        body: { mobile: otpLoginNormalized || otpLoginMobile, code: otpLoginCode },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetOtp = async () => {
    clearFeedback();
    if (!resetMobile.trim()) {
      setError('Enter your registered mobile number first.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await apiRequest<OtpSendResponse>('/api/v1/auth/mobile-otp/send', {
        method: 'POST',
        body: { mobile: resetMobile, purpose: 'PASSWORD_RESET' },
      });
      setResetNormalized(res.normalizedMobile);
      setResetOtpSent(true);
      setResetCooldown(res.resendCooldownSeconds || 30);
      setResetPreviewCode(res.deliveryMode === 'SANDBOX_PREVIEW' && res.previewCode ? res.previewCode : null);
      setInfoNote(
        res.deliveryMode === 'SMS_GATEWAY'
          ? `Password reset code sent to ${res.maskedMobile}.`
          : `Password reset code generated for ${res.maskedMobile}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send password reset code.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (resetNewPassword.length < 8 || resetNewPassword.length > 128) {
      setError('New password must be between 8 and 128 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/v1/auth/password-reset-otp', {
        method: 'POST',
        body: {
          mobile: resetNormalized || resetMobile,
          code: resetCode,
          newPassword: resetNewPassword,
        },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendRegOtp = async () => {
    clearFeedback();
    if (!regForm.mobile.trim()) {
      setError('Enter your mobile number to receive a verification code.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await apiRequest<OtpSendResponse>('/api/v1/auth/mobile-otp/send', {
        method: 'POST',
        body: { mobile: regForm.mobile, purpose: 'REGISTER' },
      });
      setRegForm((prev) => ({ ...prev, mobile: res.normalizedMobile }));
      setRegOtpSent(true);
      setRegOtpCooldown(res.resendCooldownSeconds || 30);
      setRegOtpPreviewCode(res.deliveryMode === 'SANDBOX_PREVIEW' && res.previewCode ? res.previewCode : null);
      setInfoNote(
        res.deliveryMode === 'SMS_GATEWAY'
          ? `6-digit SMS code sent to ${res.maskedMobile}.`
          : `Verification code ready for ${res.maskedMobile}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification code.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyRegOtp = async () => {
    clearFeedback();
    if (!/^\d{6}$/.test(regOtpCode.trim())) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await apiRequest<{
        verified: boolean;
        normalizedMobile: string;
        mobileVerificationToken: string;
      }>('/api/v1/auth/mobile-otp/verify', {
        method: 'POST',
        body: { mobile: regForm.mobile, code: regOtpCode.trim() },
      });
      setRegVerifiedMobile(res.normalizedMobile);
      setRegVerificationToken(res.mobileVerificationToken);
      setRegForm((prev) => ({ ...prev, mobile: res.normalizedMobile }));
      setRegOtpSent(false);
      setRegOtpPreviewCode(null);
      setInfoNote('Mobile number verified. Complete the remaining fields to create your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!regVerificationToken || !regVerifiedMobile) {
      setError('Verify your mobile number with the 6-digit code before creating your account.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/v1/auth/register', {
        method: 'POST',
        body: {
          ...regForm,
          mobile: regVerifiedMobile,
          mobileVerificationToken: regVerificationToken,
        },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSuperAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const needsClaim = adminStatus && !adminStatus.envConfigured && !adminStatus.claimed;
      const endpoint = needsClaim ? '/api/v1/auth/admin/claim' : '/api/v1/auth/admin/login';
      const body = needsClaim
        ? { password: adminPassword }
        : {
            email: adminEmail.trim() || undefined,
            password: adminPassword,
            ...(adminMfaCode.trim() ? { mfaCode: adminMfaCode.trim() } : {}),
          };
      const res = await apiRequest<{ token: string; user: PublicUser }>(endpoint, {
        method: 'POST',
        body,
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Super Admin authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const isFirstRunClaim = Boolean(adminStatus && !adminStatus.envConfigured && !adminStatus.claimed);
  const mfaRequired = Boolean(adminStatus?.mfaRequired);

  // =========================================================================
  // SUPER ADMIN OPERATIONS SIGN-IN
  // =========================================================================
  if (isolatedAdminSite) {
    if (adminStatus === null) {
      return (
        <div className="min-h-[calc(100vh-65px)] bg-[#F8FAFC] py-12 px-6 flex items-start justify-center">
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-7 sm:p-8 space-y-4">
            <BrandLogo variant="light" size="sm" label="Dhroon Operations" />
            {adminStatusError ? (
              <div className="space-y-3">
                <p className="text-xs text-[#DC2626]">
                  Could not verify Super Admin console status. Check server connection and retry.
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={loadAdminStatus}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={onCancel}
                    className="text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    Return to Storefront
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#64748B]">Checking Super Admin console status...</p>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-[calc(100vh-65px)] bg-[#F8FAFC] py-12 px-6 flex items-start justify-center">
        <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-7 sm:p-8">
          <form onSubmit={handleSuperAdminSubmit} className="space-y-5">
            <div className="space-y-3 pb-4 border-b border-[#E2E8F0]">
              <BrandLogo variant="light" size="sm" label="Dhroon Operations" />
              <div>
                <h1 className="font-display text-xl font-semibold text-[#0F172A] text-balance">
                  {isFirstRunClaim ? 'Set Up Super Admin Access' : 'Operations Console Sign In'}
                </h1>
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                  {isFirstRunClaim
                    ? 'Create your primary Super Admin password to claim operations console access.'
                    : mfaRequired
                    ? `${superAdminDomain} · Password and 6-digit Authenticator code required.`
                    : `${superAdminDomain} · Enter your Super Admin password to sign in.`}
                </p>
              </div>
            </div>

            {!isFirstRunClaim && (
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Staff Email <span className="font-normal text-[#64748B]">(optional for primary owner)</span>
                </label>
                <input
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="staff@dhroon.digital"
                  className="w-full h-11 px-3.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                {isFirstRunClaim ? 'New Super Admin Password (8+ chars)' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type={showAdminPassword ? 'text' : 'password'}
                  required
                  minLength={isFirstRunClaim ? 8 : undefined}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full h-11 pl-3.5 pr-11 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPassword((p) => !p)}
                  aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#0F172A]"
                >
                  {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {!isFirstRunClaim && (
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  6-Digit Authenticator Code{' '}
                  {!mfaRequired && (
                    <span className="font-normal text-[#64748B]">(optional — not paired yet)</span>
                  )}
                </label>
                <input
                  type="text"
                  required={mfaRequired}
                  inputMode="numeric"
                  pattern={mfaRequired ? '\\d{6}' : undefined}
                  autoComplete="one-time-code"
                  value={adminMfaCode}
                  onChange={(e) => setAdminMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={mfaRequired ? '000000' : 'Leave blank if 2FA not set up'}
                  className="w-full h-11 px-3.5 font-mono text-sm tracking-[0.25em] border border-[#CBD5E1] rounded-lg tabular-nums placeholder:tracking-normal placeholder:font-sans placeholder:text-xs focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10"
                />
                {!mfaRequired && (
                  <p className="text-[11px] text-[#64748B] mt-1">
                    No Authenticator app is linked yet — sign in with your password, then pair Google/Microsoft Authenticator in Security settings if desired.
                  </p>
                )}
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 px-5 text-sm font-medium text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy
                ? 'Verifying...'
                : isFirstRunClaim
                ? 'Claim Super Admin & Sign In'
                : mfaRequired
                ? 'Verify & Enter Console'
                : 'Sign In to Console'}
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Storefront</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const inputClass =
    'w-full h-11 px-3.5 text-sm text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15 transition-colors';

  // =========================================================================
  // CUSTOMER SIGN IN & VERIFIED REGISTRATION
  // =========================================================================
  return (
    <div className="min-h-[calc(100vh-65px)] bg-[#F8FAFC] py-10 sm:py-14 px-6">
      <div className="max-w-[980px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Context & Quick Demo Access Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Software Store</span>
            </button>
            <h1
              className="font-display font-semibold tracking-tight text-[#0F172A] text-balance"
              style={{ fontSize: 'clamp(1.6rem, 2.5vw, 2.1rem)', lineHeight: 1.15 }}
            >
              Your desktop licenses, downloads, and team seats in one place.
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed">
              Sign in with your password or verified mobile number to download installers, activate Windows PCs, and manage billing.
            </p>
          </div>

          <div className="border-t border-[#E2E8F0] divide-y divide-[#E2E8F0] text-xs">
            <div className="py-3.5">
              <div className="font-semibold text-[#0F172A]">Mobile-Verified Accounts</div>
              <div className="text-[#64748B] mt-0.5 leading-relaxed">
                Every new account verifies its mobile number via 6-digit SMS code to protect license keys and renewals.
              </div>
            </div>
            <div className="py-3.5">
              <div className="font-semibold text-[#0F172A]">Offline Grace Protection</div>
              <div className="text-[#64748B] mt-0.5 leading-relaxed">
                Work uninterrupted offline on Windows PCs while keeping local business data completely safe.
              </div>
            </div>
            <div className="py-3.5">
              <div className="font-semibold text-[#0F172A]">Instant License Activation</div>
              <div className="text-[#64748B] mt-0.5 leading-relaxed">
                Online gateway and verified bank orders activate immediately inside your portal in your selected currency.
              </div>
            </div>
          </div>
        </div>

        {/* Right Primary Form Card */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-[#E2E8F0]">
            <BrandLogo variant="light" size="sm" label="Dhroon Digital" />

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setSurface('SIGN_IN');
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  surface === 'SIGN_IN'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setSurface('REGISTER');
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  surface === 'REGISTER'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Create Account
              </button>
            </div>
          </div>

          {pendingCheckoutCount > 0 && (
            <div className="mt-5 p-3.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-[#1E40AF] flex items-center justify-between gap-3">
              <span>
                Sign in or create an account to finish your checkout ({pendingCheckoutCount}{' '}
                {pendingCheckoutCount === 1 ? 'item' : 'items'} in cart).
              </span>
              <button
                type="button"
                onClick={onCancel}
                className="font-medium underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Back to Cart
              </button>
            </div>
          )}

          {/* ================= SIGN IN SURFACE ================= */}
          {surface === 'SIGN_IN' && (
            <div className="pt-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                    {signInMethod === 'RESET_PASSWORD' ? 'Reset your password' : 'Welcome back'}
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {signInMethod === 'RESET_PASSWORD'
                      ? 'Verify your registered mobile number to set a new password.'
                      : 'Sign in using your password or a 6-digit SMS code.'}
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                  <button
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setSignInMethod('PASSWORD');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      signInMethod === 'PASSWORD'
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Password</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setSignInMethod('MOBILE_OTP');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      signInMethod === 'MOBILE_OTP'
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Mobile OTP</span>
                  </button>
                </div>
              </div>

              {signInMethod === 'PASSWORD' ? (
                <form onSubmit={handleCustomerLogin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1.5">
                      Email or Mobile Number
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="name@example.com or 017... / +880..."
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-medium text-[#334155]">Password</label>
                      <button
                        type="button"
                        onClick={switchToPasswordResetWithPrefill}
                        className="text-xs font-medium text-[#1E40AF] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showLoginPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((p) => !p)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#0F172A]"
                      >
                        {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626] space-y-2">
                      <div>{error}</div>
                      <div className="flex flex-wrap items-center gap-3 pt-0.5">
                        <button
                          type="button"
                          onClick={switchToMobileOtpWithPrefill}
                          className="font-medium text-[#1E40AF] hover:underline cursor-pointer"
                        >
                          Sign in with Mobile OTP
                        </button>
                        <button
                          type="button"
                          onClick={switchToPasswordResetWithPrefill}
                          className="font-medium text-[#0F172A] hover:underline cursor-pointer"
                        >
                          Reset password via SMS
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-11 px-5 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {busy ? 'Signing In...' : 'Sign In'}
                  </button>
                </form>
              ) : signInMethod === 'MOBILE_OTP' ? (
                <form onSubmit={handleOtpLoginSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1.5">
                      Registered Mobile Number
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <InternationalPhoneInput
                        required
                        disabled={otpLoginSent}
                        value={otpLoginMobile}
                        onChange={setOtpLoginMobile}
                      />
                      {!otpLoginSent ? (
                        <button
                          type="button"
                          disabled={otpBusy}
                          onClick={handleSendLoginOtp}
                          className="h-11 px-4 text-xs font-medium text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {otpBusy ? 'Sending...' : 'Send Code'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setOtpLoginSent(false);
                            setOtpLoginCode('');
                            setOtpLoginPreviewCode(null);
                            clearFeedback();
                          }}
                          className="h-11 px-3.5 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Change
                        </button>
                      )}
                    </div>
                  </div>

                  {otpLoginSent && (
                    <div className="space-y-3 pt-1">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-medium text-[#334155]">
                            6-Digit Verification Code
                          </label>
                          <button
                            type="button"
                            disabled={otpBusy || otpLoginCooldown > 0}
                            onClick={handleSendLoginOtp}
                            className="text-xs font-medium text-[#1E40AF] hover:underline disabled:text-[#94A3B8] disabled:no-underline cursor-pointer"
                          >
                            {otpLoginCooldown > 0 ? `Resend in ${otpLoginCooldown}s` : 'Resend Code'}
                          </button>
                        </div>
                        <input
                          type="text"
                          required
                          inputMode="numeric"
                          maxLength={6}
                          value={otpLoginCode}
                          onChange={(e) => setOtpLoginCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className={`${inputClass} font-mono tracking-[0.25em] text-center tabular-nums`}
                        />
                      </div>

                      {otpLoginPreviewCode && (
                        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-[#1E40AF] flex items-center justify-between gap-3">
                          <span>
                            Verification code (preview mode):{' '}
                            <strong className="font-mono tracking-wider">{otpLoginPreviewCode}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setOtpLoginCode(otpLoginPreviewCode)}
                            className="font-medium underline shrink-0 cursor-pointer"
                          >
                            Fill code
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {infoNote && !error && (
                    <div className="p-3 bg-slate-50 border border-[#E2E8F0] rounded-lg text-xs text-[#334155]">
                      {infoNote}
                    </div>
                  )}

                  {error && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
                      {error}
                    </div>
                  )}

                  {otpLoginSent && (
                    <button
                      type="submit"
                      disabled={busy || otpLoginCode.length !== 6}
                      className="w-full h-11 px-5 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {busy ? 'Verifying...' : 'Verify & Sign In'}
                    </button>
                  )}
                </form>
              ) : (
                <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1.5">
                      Registered Mobile Number
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <InternationalPhoneInput
                        required
                        disabled={resetOtpSent}
                        value={resetMobile}
                        onChange={setResetMobile}
                      />
                      {!resetOtpSent ? (
                        <button
                          type="button"
                          disabled={otpBusy}
                          onClick={handleSendResetOtp}
                          className="h-11 px-4 text-xs font-medium text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {otpBusy ? 'Sending...' : 'Send Code'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setResetOtpSent(false);
                            setResetCode('');
                            setResetPreviewCode(null);
                            clearFeedback();
                          }}
                          className="h-11 px-3.5 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Change
                        </button>
                      )}
                    </div>
                  </div>

                  {resetOtpSent && (
                    <div className="space-y-3 pt-1">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-medium text-[#334155]">
                            6-Digit SMS Code
                          </label>
                          <button
                            type="button"
                            disabled={otpBusy || resetCooldown > 0}
                            onClick={handleSendResetOtp}
                            className="text-xs font-medium text-[#1E40AF] hover:underline disabled:text-[#94A3B8] disabled:no-underline cursor-pointer"
                          >
                            {resetCooldown > 0 ? `Resend in ${resetCooldown}s` : 'Resend Code'}
                          </button>
                        </div>
                        <input
                          type="text"
                          required
                          inputMode="numeric"
                          maxLength={6}
                          value={resetCode}
                          onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className={`${inputClass} font-mono tracking-[0.25em] text-center tabular-nums`}
                        />
                      </div>

                      {resetPreviewCode && (
                        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-[#1E40AF] flex items-center justify-between gap-3">
                          <span>
                            Reset code (preview mode):{' '}
                            <strong className="font-mono tracking-wider">{resetPreviewCode}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setResetCode(resetPreviewCode)}
                            className="font-medium underline shrink-0 cursor-pointer"
                          >
                            Fill code
                          </button>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-[#334155] mb-1.5">
                          New Password (8+ characters)
                        </label>
                        <div className="relative">
                          <input
                            type={showResetPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            maxLength={128}
                            autoComplete="new-password"
                            value={resetNewPassword}
                            onChange={(e) => setResetNewPassword(e.target.value)}
                            placeholder="Enter a new password"
                            className={`${inputClass} pr-11`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetPassword((p) => !p)}
                            aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#0F172A]"
                          >
                            {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {infoNote && !error && (
                    <div className="p-3 bg-slate-50 border border-[#E2E8F0] rounded-lg text-xs text-[#334155]">
                      {infoNote}
                    </div>
                  )}

                  {error && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
                      {error}
                    </div>
                  )}

                  {resetOtpSent && (
                    <button
                      type="submit"
                      disabled={busy || resetCode.length !== 6 || resetNewPassword.length < 8}
                      className="w-full h-11 px-5 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {busy ? 'Updating Password...' : 'Reset Password & Sign In'}
                    </button>
                  )}

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        setSignInMethod('PASSWORD');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Password Sign-In</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="pt-4 border-t border-[#E2E8F0] text-center text-xs text-[#64748B]">
                New to Dhroon Digital?{' '}
                <button
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setSurface('REGISTER');
                  }}
                  className="font-medium text-[#1E40AF] hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </div>
            </div>
          )}

          {/* ================= REGISTER SURFACE ================= */}
          {surface === 'REGISTER' && (
            <form onSubmit={handleRegister} className="pt-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">Create your account</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Verify your mobile number once to activate downloads, trials, and orders.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRegForm((p) => ({ ...p, accountType: 'INDIVIDUAL' }))}
                  className={`p-3 border rounded-lg text-left transition-colors cursor-pointer ${
                    regForm.accountType === 'INDIVIDUAL'
                      ? 'border-[#1E40AF] bg-blue-50/50'
                      : 'border-[#E2E8F0] hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                    <User className="w-3.5 h-3.5 text-[#1E40AF]" />
                    <span>Individual</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">Personal PCs & licenses</div>
                </button>
                <button
                  type="button"
                  onClick={() => setRegForm((p) => ({ ...p, accountType: 'ORGANIZATION' }))}
                  className={`p-3 border rounded-lg text-left transition-colors cursor-pointer ${
                    regForm.accountType === 'ORGANIZATION'
                      ? 'border-[#1E40AF] bg-blue-50/50'
                      : 'border-[#E2E8F0] hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                    <Building2 className="w-3.5 h-3.5 text-[#1E40AF]" />
                    <span>Organization</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">Company branches & teams</div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={regForm.fullName}
                    onChange={(e) => setRegForm((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder="Your full name"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">Email Address</label>
                  <input
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="name@example.com"
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Mobile Number + Built-In SMS OTP Verification */}
              <div className="pt-1 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#334155]">
                    Mobile Number <span className="font-normal text-[#64748B]">(verification required)</span>
                  </label>
                  {regVerifiedMobile && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#16A34A]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verified</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <InternationalPhoneInput
                    required
                    disabled={Boolean(regVerifiedMobile)}
                    value={regForm.mobile}
                    onChange={(next) => {
                      setRegForm((p) => ({ ...p, mobile: next }));
                      if (regVerifiedMobile || regVerificationToken || regOtpSent) {
                        setRegVerifiedMobile(null);
                        setRegVerificationToken(null);
                        setRegOtpSent(false);
                        setRegOtpCode('');
                        setRegOtpPreviewCode(null);
                      }
                    }}
                  />

                  {regVerifiedMobile ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRegVerifiedMobile(null);
                        setRegVerificationToken(null);
                        setRegOtpSent(false);
                        setRegOtpCode('');
                        setRegOtpPreviewCode(null);
                        clearFeedback();
                      }}
                      className="h-11 px-3.5 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Change
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={otpBusy || regOtpCooldown > 0}
                      onClick={handleSendRegOtp}
                      className="h-11 px-4 text-xs font-medium text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {otpBusy
                        ? 'Sending...'
                        : regOtpCooldown > 0
                        ? `Resend (${regOtpCooldown}s)`
                        : regOtpSent
                        ? 'Resend Code'
                        : 'Send Code'}
                    </button>
                  )}
                </div>

                {regOtpSent && !regVerifiedMobile && (
                  <div className="p-3.5 bg-slate-50 border border-[#E2E8F0] rounded-lg space-y-2.5">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={regOtpCode}
                        onChange={(e) => setRegOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit code"
                        className="flex-1 h-10 px-3 bg-white border border-[#CBD5E1] rounded-lg font-mono text-sm tracking-[0.2em] text-center tabular-nums focus:outline-none focus:border-[#1E40AF]"
                      />
                      <button
                        type="button"
                        disabled={otpBusy || regOtpCode.length !== 6}
                        onClick={handleVerifyRegOtp}
                        className="h-10 px-4 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {otpBusy ? 'Checking...' : 'Verify Number'}
                      </button>
                    </div>
                    {regOtpPreviewCode && (
                      <div className="text-xs text-[#1E40AF] flex items-center justify-between gap-2">
                        <span>
                          Preview SMS code:{' '}
                          <strong className="font-mono tracking-wider">{regOtpPreviewCode}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setRegOtpCode(regOtpPreviewCode)}
                          className="font-medium underline cursor-pointer"
                        >
                          Fill code
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Password (minimum 8 characters)
                </label>
                <div className="relative">
                  <input
                    type={showRegPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={regForm.password}
                    onChange={(e) => setRegForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Choose a strong password"
                    className={`${inputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword((p) => !p)}
                    aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#0F172A]"
                  >
                    {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {regForm.accountType === 'ORGANIZATION' && (
                <div className="pt-3 border-t border-[#E2E8F0] space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1.5">
                        Organization Name
                      </label>
                      <input
                        type="text"
                        required
                        value={regForm.orgName}
                        onChange={(e) => setRegForm((p) => ({ ...p, orgName: e.target.value }))}
                        placeholder="Company Ltd."
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1.5">Country</label>
                      <input
                        type="text"
                        required
                        value={regForm.country}
                        onChange={(e) => setRegForm((p) => ({ ...p, country: e.target.value }))}
                        placeholder="e.g. United States, UK, Bangladesh"
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1.5">
                      Business Address
                    </label>
                    <input
                      type="text"
                      required
                      value={regForm.address}
                      onChange={(e) => setRegForm((p) => ({ ...p, address: e.target.value }))}
                      placeholder="Street, city, postal code"
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {infoNote && !error && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                  {infoNote}
                </div>
              )}

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !regVerificationToken}
                className="w-full h-11 px-5 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {busy
                  ? 'Creating Account...'
                  : regVerificationToken
                  ? 'Create Account'
                  : 'Verify Mobile Number to Continue'}
              </button>

              <div className="pt-3 border-t border-[#E2E8F0] text-center text-xs text-[#64748B]">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setSurface('SIGN_IN');
                  }}
                  className="font-medium text-[#1E40AF] hover:underline cursor-pointer"
                >
                  Sign in here
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
