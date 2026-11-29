import React, { useEffect, useState } from 'react';
import { Building2, KeyRound, ShieldAlert, User } from 'lucide-react';
import { apiRequest } from '../../api/client';
import type { PublicUser } from '../../types';
import { BrandLogo } from '../common/BrandLogo';

interface AuthGateProps {
  isolatedAdminSite?: boolean;
  demoPersonasEnabled?: boolean;
  superAdminDomain?: string;
  onAuthenticated: (token: string, user: PublicUser) => void;
  onCancel: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  isolatedAdminSite = false,
  demoPersonasEnabled = false,
  superAdminDomain = 'superadmin.dhroon.digital',
  onAuthenticated,
  onCancel,
}) => {
  const [surface, setSurface] = useState<'CUSTOMER' | 'REGISTER'>('CUSTOMER');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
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
  const [adminStatus, setAdminStatus] = useState<{ envConfigured: boolean; claimed: boolean } | null>(null);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminMfaCode, setAdminMfaCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isolatedAdminSite) {
      apiRequest<{ envConfigured: boolean; claimed: boolean }>('/api/v1/auth/admin/status')
        .then(setAdminStatus)
        .catch(() => setAdminStatus(null));
    }
  }, [isolatedAdminSite]);

  const handleCustomerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/v1/auth/login', {
        method: 'POST',
        body: { identifier: loginIdentifier, password: loginPassword },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoPersona = async (persona: 'INDIVIDUAL' | 'ORG_CEO' | 'ORG_ADMIN') => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/v1/auth/demo-session', {
        method: 'POST',
        body: { persona },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open sample session.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/v1/auth/register', {
        method: 'POST',
        body: regForm,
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
    setError(null);
    setBusy(true);
    try {
      const needsClaim = adminStatus && !adminStatus.envConfigured && !adminStatus.claimed;
      const endpoint = needsClaim ? '/api/v1/auth/admin/claim' : '/api/v1/auth/admin/login';
      const body = needsClaim
        ? { password: adminPassword, mfaCode: adminMfaCode }
        : {
            email: adminEmail.trim() || undefined,
            password: adminPassword,
            mfaCode: adminMfaCode,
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

  if (isolatedAdminSite) {
    return (
      <div className="min-h-[calc(100vh-65px)] bg-[#F8FAFC] py-14 px-6 flex items-start justify-center">
        <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8">
          <form onSubmit={handleSuperAdminSubmit} className="space-y-4">
            <div className="mb-2">
              <BrandLogo variant="light" size="sm" label="Vektor Operations" />
            </div>
            <div className="flex items-start gap-3 pb-4 border-b border-[#E2E8F0]">
              <ShieldAlert className="w-5 h-5 text-[#0F172A] shrink-0 mt-0.5" />
              <div>
                <div className="font-mono text-xs text-[#475569] mb-1">{superAdminDomain}</div>
                <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                  {isFirstRunClaim
                    ? 'First-Run Super Admin Credential Setup'
                    : 'Super Admin Operations Sign In'}
                </h2>
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                  {isFirstRunClaim
                    ? 'No environment SUPER_ADMIN_PASSCODE is configured yet. Set your Super Admin password and bind a 6-digit Authenticator code to lock bootstrap access.'
                    : 'Dedicated administrative origin. Requires Super Admin password and 6-digit Authenticator MFA.'}
                </p>
              </div>
            </div>

            {!isFirstRunClaim && (
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Staff Admin Email <span className="font-normal text-[#64748B]">(leave blank for Primary Super Admin)</span>
                </label>
                <input
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="staff@dhroon.digital (optional)"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F172A]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">
                {isFirstRunClaim ? 'Choose Super Admin Password (8+ chars)' : 'Super Admin Password'}
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F172A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">
                6-Digit Authenticator MFA Code
              </label>
              <input
                type="text"
                required
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                value={adminMfaCode}
                onChange={(e) => setAdminMfaCode(e.target.value)}
                placeholder="Enter 6 digits from your Authenticator app"
                className="w-full px-3 py-2 font-mono text-sm border border-[#CBD5E1] rounded-lg tabular-nums focus:outline-none focus:border-[#0F172A]"
              />
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="text-xs text-[#64748B] hover:text-[#0F172A]"
              >
                Return to Public Store
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 text-sm font-medium text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50"
              >
                {busy
                  ? 'Verifying...'
                  : isFirstRunClaim
                  ? 'Claim Super Admin & Sign In'
                  : 'Verify MFA & Enter Console'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-65px)] bg-[#F8FAFC] py-12 px-6">
      <div
        className={`mx-auto ${
          demoPersonasEnabled
            ? 'max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-start'
            : 'max-w-xl'
        }`}
      >
        <div className={`${demoPersonasEnabled ? 'lg:col-span-7 ' : ''}bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <BrandLogo variant="light" size="sm" label="Vektor Systems" />
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-[#E2E8F0] w-fit">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSurface('CUSTOMER');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  surface === 'CUSTOMER' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                Customer Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSurface('REGISTER');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  surface === 'REGISTER' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                Create Account
              </button>
            </div>
          </div>

          {surface === 'CUSTOMER' && (
            <form onSubmit={handleCustomerLogin} className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                  Sign in with Email or Mobile
                </h2>
                <p className="text-xs text-[#64748B] mt-1">
                  Password authentication is mandatory per platform policy. Social and passwordless login are disabled.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Registered Email or Mobile
                </label>
                <input
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="name@company.example or +880..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1E40AF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1E40AF]"
                />
              </div>
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
                  {error}
                </div>
              )}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="text-xs text-[#64748B] hover:text-[#0F172A]"
                >
                  Back to Store
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50"
                >
                  {busy ? 'Authenticating...' : 'Sign In'}
                </button>
              </div>
            </form>
          )}

          {surface === 'REGISTER' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                  Register Customer or Organization Account
                </h2>
                <p className="text-xs text-[#64748B] mt-1">
                  Organization accounts appoint one Owner/CEO and enter Super Admin verification review.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRegForm((p) => ({ ...p, accountType: 'INDIVIDUAL' }))}
                  className={`p-3 border rounded-lg text-left transition-colors ${
                    regForm.accountType === 'INDIVIDUAL'
                      ? 'border-[#1E40AF] bg-blue-50/40'
                      : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                    <User className="w-3.5 h-3.5 text-[#1E40AF]" />
                    <span>Individual</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-1">Personal licenses & devices</div>
                </button>
                <button
                  type="button"
                  onClick={() => setRegForm((p) => ({ ...p, accountType: 'ORGANIZATION' }))}
                  className={`p-3 border rounded-lg text-left transition-colors ${
                    regForm.accountType === 'ORGANIZATION'
                      ? 'border-[#1E40AF] bg-blue-50/40'
                      : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                    <Building2 className="w-3.5 h-3.5 text-[#1E40AF]" />
                    <span>Organization (CEO)</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-1">Teams, branches & seat billing</div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={regForm.fullName}
                    onChange={(e) => setRegForm((p) => ({ ...p, fullName: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Mobile Number</label>
                  <input
                    type="text"
                    required
                    value={regForm.mobile}
                    onChange={(e) => setRegForm((p) => ({ ...p, mobile: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Password (8+ chars)</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regForm.password}
                    onChange={(e) => setRegForm((p) => ({ ...p, password: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              {regForm.accountType === 'ORGANIZATION' && (
                <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">
                        Legal Organization Name
                      </label>
                      <input
                        type="text"
                        required
                        value={regForm.orgName}
                        onChange={(e) => setRegForm((p) => ({ ...p, orgName: e.target.value }))}
                        className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">Country</label>
                      <input
                        type="text"
                        required
                        value={regForm.country}
                        onChange={(e) => setRegForm((p) => ({ ...p, country: e.target.value }))}
                        className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Registered Business Address
                    </label>
                    <input
                      type="text"
                      required
                      value={regForm.address}
                      onChange={(e) => setRegForm((p) => ({ ...p, address: e.target.value }))}
                      className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
                  {error}
                </div>
              )}
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50"
                >
                  {busy ? 'Creating Account...' : 'Create Account'}
                </button>
              </div>
            </form>
          )}
        </div>

        {demoPersonasEnabled && (
          <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A] mb-2">
              <KeyRound className="w-4 h-4 text-[#1E40AF]" />
              <span>Sandbox Customer & Org Personas</span>
            </div>
            <p className="text-xs text-[#64748B] leading-relaxed mb-4">
              Inspect tenant isolation, license device bindings, and single-CEO organization governance
              using pre-populated customer accounts.
            </p>

            <div className="space-y-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemoPersona('INDIVIDUAL')}
                className="w-full p-3.5 text-left border border-[#E2E8F0] rounded-lg hover:bg-slate-50 transition-colors"
              >
                <div className="text-xs font-semibold text-[#0F172A]">Elena Rostova · Individual Customer</div>
                <div className="text-[11px] text-[#64748B] mt-0.5">
                  Owns Vektor StructCAD (Annual) & Vektor Ledger Pro (Lifetime Perpetual)
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemoPersona('ORG_CEO')}
                className="w-full p-3.5 text-left border border-[#E2E8F0] rounded-lg hover:bg-slate-50 transition-colors"
              >
                <div className="text-xs font-semibold text-[#0F172A]">Tariq Rahman · Organization CEO</div>
                <div className="text-[11px] text-[#64748B] mt-0.5">
                  Sole Owner/CEO of Apex Structural & Builders Ltd. Full governance, billing & succession authority.
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemoPersona('ORG_ADMIN')}
                className="w-full p-3.5 text-left border border-[#E2E8F0] rounded-lg hover:bg-slate-50 transition-colors"
              >
                <div className="text-xs font-semibold text-[#0F172A]">Nadia Karim · Delegated Branch Admin</div>
                <div className="text-[11px] text-[#64748B] mt-0.5">
                  Scoped to Dhaka Head Office. Blocked from permission self-escalation and CEO-only exports.
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
