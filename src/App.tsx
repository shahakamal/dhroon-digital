import { Suspense, useCallback, useEffect, useState } from 'react';
import { apiRequest } from './api/client';
import { AuthGate } from './components/auth/AuthGate';
import { BrandLogo } from './components/common/BrandLogo';
import { RouteErrorBoundary } from './components/common/RouteErrorBoundary';
import { PublicWebsite, type CartItem } from './components/store/PublicWebsite';
import type { CurrencyCode } from './utils/currency';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { generateSeoMetadata, syncHeadMetaTag, type StoreSectionId } from './utils/seo';
import { initWebVitalsMonitoring, setWebVitalsSurface } from './utils/webVitals';
import type {
  DomainConfig,
  KnowledgeArticle,
  MaintenanceConfig,
  PayledgerProviderCode,
  PayledgerPublicStatus,
  PaymentAccount,
  PaymentMethod,
  PublicBannerConfig,
  PublicUser,
  SoftwarePackage,
  SoftwareProduct,
  SoftwareRelease,
  TaxConfig,
} from './types';

const CustomerPortal = lazyWithRetry(() =>
  import('./components/portal/CustomerPortal').then((m) => ({ default: m.CustomerPortal })),
);
const SuperAdminPanel = lazyWithRetry(() =>
  import('./components/admin/SuperAdminPanel').then((m) => ({ default: m.SuperAdminPanel })),
);

type CustomerRoute = 'STORE' | 'LOGIN' | 'PORTAL';

function RouteFallback({ label }: { label: string }) {
  return (
    <div className="max-w-[1140px] mx-auto px-6 py-16 text-xs font-medium text-[#64748B]">
      {label}
    </div>
  );
}

function detectInitialAdminOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  const pathname = window.location.pathname.toLowerCase();
  return host.startsWith('superadmin.') || pathname === '/superadmin' || pathname.startsWith('/superadmin/');
}

function detectInitialStoreSection(): StoreSectionId {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.replace('#', '').toLowerCase();
  if (hash === 'catalog' || hash === 'licensing' || hash === 'organizations' || hash === 'releases' || hash === 'faq') {
    return hash;
  }
  return null;
}

export default function App() {
  const [isSuperAdminSite, setIsSuperAdminSite] = useState<boolean>(detectInitialAdminOrigin);
  const [route, setRoute] = useState<CustomerRoute>('STORE');
  const [storeSection, setStoreSection] = useState<StoreSectionId>(detectInitialStoreSection);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [currency, setCurrency] = useState<CurrencyCode>('BDT');
  // Auth token stored strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);

  const [products, setProducts] = useState<SoftwareProduct[]>([]);
  const [releases, setReleases] = useState<SoftwareRelease[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceConfig>({
    website: false,
    customerDashboard: false,
    licenseApi: false,
    updateServer: false,
    noticeMessage: '',
  });
  const [domainConfig, setDomainConfig] = useState<DomainConfig>({
    primaryDomain: 'dhroon.digital',
    superAdminDomain: 'superadmin.dhroon.digital',
  });
  const [taxConfig, setTaxConfig] = useState<TaxConfig>({
    enabled: false,
    label: 'VAT',
    ratePercent: 15,
    registrationNumber: '',
  });
  const [publicBanner, setPublicBanner] = useState<PublicBannerConfig>({
    enabled: false,
    tone: 'INFO',
    message: '',
    updatedAt: '',
  });
  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeArticle[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>([]);
  const [payledgerConfig, setPayledgerConfig] = useState<PayledgerPublicStatus>({
    enabled: false,
    webhookConfigured: false,
    baseUrl: 'https://payment.dhroon.xyz',
    providers: ['BKASH', 'NAGAD', 'ROCKET', 'UPAY', 'BANK'],
    webhookPath: '/api/v1/webhooks/payledger',
  });
  const [cart, setCart] = useState<CartItem[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutPaymentMethod, setCheckoutPaymentMethod] = useState<PaymentMethod>('PAYLEDGER');
  const [checkoutPayledgerProvider, setCheckoutPayledgerProvider] = useState<PayledgerProviderCode>('BKASH');
  const [checkoutCoupon, setCheckoutCoupon] = useState<{ code: string; discountPercent: number } | null>(null);
  const [returnToCheckoutAfterLogin, setReturnToCheckoutAfterLogin] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [pendingPayledgerUrl, setPendingPayledgerUrl] = useState<string | null>(null);
  const [issuedLicenseKeys, setIssuedLicenseKeys] = useState<string[]>([]);
  const [copiedBannerKey, setCopiedBannerKey] = useState<string | null>(null);
  const [portalInitialTab, setPortalInitialTab] = useState<'SUBSCRIPTIONS' | 'LICENSES'>('SUBSCRIPTIONS');

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await apiRequest<{
        products: SoftwareProduct[];
        releases: SoftwareRelease[];
        maintenance: MaintenanceConfig;
        domainConfig: DomainConfig;
        publicBanner?: PublicBannerConfig;
        paymentAccounts?: PaymentAccount[];
        payledger?: PayledgerPublicStatus;
        taxConfig?: TaxConfig;
        knowledgeBase?: KnowledgeArticle[];
        requestSurface: 'SUPER_ADMIN' | 'CUSTOMER_STORE';
      }>('/api/v1/public/bootstrap');
      setProducts(res.products);
      setReleases(res.releases);
      setMaintenance(res.maintenance);
      if (res.domainConfig) setDomainConfig(res.domainConfig);
      if (res.publicBanner) setPublicBanner(res.publicBanner);
      if (Array.isArray(res.paymentAccounts)) setPaymentAccounts(res.paymentAccounts);
      if (res.payledger) setPayledgerConfig(res.payledger);
      if (res.taxConfig) setTaxConfig(res.taxConfig);
      if (Array.isArray(res.knowledgeBase)) setKnowledgeBase(res.knowledgeBase);
      if (res.requestSurface === 'SUPER_ADMIN') {
        setIsSuperAdminSite(true);
      }
    } catch (err) {
      console.error('Failed to load catalog bootstrap:', err);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
    const stopVitals = initWebVitalsMonitoring();
    const handlePopState = () => {
      setIsSuperAdminSite(detectInitialAdminOrigin());
      setStoreSection(detectInitialStoreSection());
    };
    const handleHashChange = () => {
      setStoreSection(detectInitialStoreSection());
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      stopVitals();
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [loadBootstrap]);

  useEffect(() => {
    setWebVitalsSurface(
      isSuperAdminSite ? 'SUPER_ADMIN' : route === 'PORTAL' ? 'CUSTOMER_PORTAL' : 'PUBLIC_STORE',
    );
  }, [isSuperAdminSite, route]);

  // Dynamic SEO synchronization (title, context-aware meta description, social cards, robots, canonical, catalog JSON-LD)
  useEffect(() => {
    const isPublicStorefront = !isSuperAdminSite && route === 'STORE';
    const seo = generateSeoMetadata({
      isSuperAdminSite,
      route,
      storeSection,
      activeCategory: categoryFilter,
      currency,
      products,
      releases,
      knowledgeBase,
    });

    document.title = seo.title;
    syncHeadMetaTag('meta[name="description"]', 'name', 'description', seo.description);
    syncHeadMetaTag('meta[property="og:title"]', 'property', 'og:title', seo.title);
    syncHeadMetaTag('meta[property="og:description"]', 'property', 'og:description', seo.description);
    syncHeadMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', seo.title);
    syncHeadMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', seo.description);
    syncHeadMetaTag('meta[name="robots"]', 'name', 'robots', seo.robots);

    const origin = window.location.origin;
    const canonicalHref = `${origin}${seo.canonicalPath}`;
    const canonicalLink = document.querySelector('link[rel="canonical"]');
    if (canonicalLink) canonicalLink.setAttribute('href', canonicalHref);
    syncHeadMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalHref);

    const existingJsonLd = document.getElementById('catalog-jsonld');
    if (isPublicStorefront && products.length > 0) {
      const ldScript = existingJsonLd ?? document.createElement('script');
      ldScript.id = 'catalog-jsonld';
      ldScript.setAttribute('type', 'application/ld+json');
      ldScript.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'Dhroon Digital Windows Desktop Software',
        description: seo.description,
        itemListElement: products.map((product, index) => {
          const lowestPrice = product.packages.reduce(
            (min, pkg) => Math.min(min, pkg.priceUsd),
            product.packages[0]?.priceUsd ?? 0,
          );
          return {
            '@type': 'ListItem',
            position: index + 1,
            item: {
              '@type': 'SoftwareApplication',
              name: product.name,
              applicationCategory: product.category,
              operatingSystem: 'Windows 10, Windows 11',
              softwareVersion: product.latestVersion,
              description: product.tagline,
              offers: {
                '@type': 'Offer',
                price: lowestPrice.toFixed(2),
                priceCurrency: 'USD',
                availability: 'https://schema.org/InStock',
              },
            },
          };
        }),
      });
      if (!existingJsonLd) {
        document.head.appendChild(ldScript);
      }
    } else if (existingJsonLd) {
      existingJsonLd.remove();
    }
  }, [isSuperAdminSite, route, storeSection, categoryFilter, currency, products, releases, knowledgeBase]);

  const handleAddToCart = (product: SoftwareProduct, pkg: SoftwarePackage) => {
    setCart((prev) => {
      if (prev.some((c) => c.pkg.id === pkg.id)) return prev;
      return [...prev, { product, pkg }];
    });
  };

  const handleRemoveFromCart = (packageId: string) => {
    setCart((prev) => prev.filter((c) => c.pkg.id !== packageId));
  };

  const handleAuthenticated = (token: string, user: PublicUser) => {
    setAuthToken(token);
    setCurrentUser(user);
    setBannerMessage(null);
    if (user.role !== 'SUPER_ADMIN') {
      if (returnToCheckoutAfterLogin && cart.length > 0) {
        setReturnToCheckoutAfterLogin(false);
        setRoute('STORE');
        setCheckoutOpen(true);
      } else {
        setReturnToCheckoutAfterLogin(false);
        setRoute('PORTAL');
      }
    }
  };

  const revokeServerSession = (token: string | null) => {
    if (!token) return;
    apiRequest('/api/v1/auth/logout', { method: 'POST', token }).catch(() => {});
  };

  const handleSignOut = () => {
    revokeServerSession(authToken);
    setAuthToken(null);
    setCurrentUser(null);
    setCheckoutOpen(false);
    setCheckoutCoupon(null);
    setReturnToCheckoutAfterLogin(false);
    setBannerMessage(null);
    setPendingPayledgerUrl(null);
    setIssuedLicenseKeys([]);
    setPortalInitialTab('SUBSCRIPTIONS');
    setRoute('STORE');
  };

  const enterSuperAdminSite = () => {
    revokeServerSession(authToken);
    setAuthToken(null);
    setCurrentUser(null);
    setCheckoutOpen(false);
    setReturnToCheckoutAfterLogin(false);
    setBannerMessage(null);
    setPendingPayledgerUrl(null);
    setIssuedLicenseKeys([]);
    setIsSuperAdminSite(true);
    if (!window.location.hostname.toLowerCase().startsWith('superadmin.')) {
      window.history.pushState({}, '', '/superadmin');
    }
  };

  const returnToPublicSite = () => {
    revokeServerSession(authToken);
    setAuthToken(null);
    setCurrentUser(null);
    setCheckoutOpen(false);
    setReturnToCheckoutAfterLogin(false);
    setBannerMessage(null);
    setPendingPayledgerUrl(null);
    setIssuedLicenseKeys([]);
    setIsSuperAdminSite(false);
    setRoute('STORE');
    if (window.location.pathname.startsWith('/superadmin')) {
      window.history.pushState({}, '', '/');
    }
  };

  const scrollToSection = (sectionId: string) => {
    setRoute('STORE');
    if (
      sectionId === 'catalog' ||
      sectionId === 'licensing' ||
      sectionId === 'organizations' ||
      sectionId === 'releases' ||
      sectionId === 'faq'
    ) {
      setStoreSection(sectionId);
      if (sectionId !== 'catalog') {
        setCategoryFilter('ALL');
      }
    }
    setTimeout(() => document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  // =========================================================================
  // ISOLATED SUPER ADMIN WEBSITE (e.g. superadmin.dhroon.digital)
  // =========================================================================
  if (isSuperAdminSite) {
    const isAdminAuthed = Boolean(authToken && currentUser?.role === 'SUPER_ADMIN');
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        <header className="sticky top-0 z-40 bg-[#0F172A] text-white border-b border-slate-800 print:hidden">
          <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => {}}
              className="whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BrandLogo variant="dark" size="sm" label="Dhroon Operations" />
            </button>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
              <span className="font-mono text-xs text-slate-300 whitespace-nowrap shrink-0">
                {domainConfig.superAdminDomain}
              </span>
              {!window.location.hostname.toLowerCase().startsWith('superadmin.') && (
                <button
                  type="button"
                  onClick={returnToPublicSite}
                  className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Public Storefront
                </button>
              )}
            </nav>

            <div className="shrink-0">
              {isAdminAuthed ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-4 py-2 text-xs font-medium text-[#0F172A] bg-white rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={returnToPublicSite}
                  className="px-4 py-2 text-xs font-medium text-white border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Exit Console
                </button>
              )}
            </div>
          </div>
        </header>

        <main>
          <RouteErrorBoundary>
            <Suspense fallback={<RouteFallback label="Loading Super Admin console..." />}>
              {isAdminAuthed && authToken && currentUser ? (
                <SuperAdminPanel
                  authToken={authToken}
                  currentUser={currentUser}
                  currency={currency}
                  onCurrencyChange={setCurrency}
                  onRefreshBootstrap={loadBootstrap}
                />
              ) : (
                <AuthGate
                  isolatedAdminSite
                  superAdminDomain={domainConfig.superAdminDomain}
                  onAuthenticated={handleAuthenticated}
                  onCancel={returnToPublicSite}
                />
              )}
            </Suspense>
          </RouteErrorBoundary>
        </main>
      </div>
    );
  }

  // =========================================================================
  // PUBLIC WEBSITE & CUSTOMER PORTAL (e.g. dhroon.digital)
  // =========================================================================
  const handlePrimaryAction = () => {
    if (!currentUser || currentUser.role === 'SUPER_ADMIN') {
      setReturnToCheckoutAfterLogin(false);
      setRoute('LOGIN');
      return;
    }
    if (route === 'STORE') {
      setRoute('PORTAL');
    } else {
      handleSignOut();
    }
  };

  const primaryCtaLabel =
    !currentUser || currentUser.role === 'SUPER_ADMIN'
      ? 'Customer Portal'
      : route === 'STORE'
      ? 'Open Portal'
      : 'Sign Out';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0] print:hidden">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand emblem + wordmark */}
          <button
            type="button"
            onClick={() => {
              setRoute('STORE');
              setStoreSection(null);
              setCategoryFilter('ALL');
            }}
            className="whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandLogo variant="light" size="sm" label="Dhroon Digital" />
          </button>

          {/* Zone 2: 4 concise single-line text nav links (Zero admin exposure on public site) */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475569]">
            <button
              type="button"
              onClick={() => scrollToSection('catalog')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('licensing')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Licensing
            </button>
            <button
              type="button"
              onClick={() => {
                if (currentUser && currentUser.role !== 'SUPER_ADMIN') {
                  setRoute('PORTAL');
                } else {
                  setReturnToCheckoutAfterLogin(false);
                  setRoute('LOGIN');
                }
              }}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Organizations
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('releases')}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Releases
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {primaryCtaLabel}
            </button>
          </div>
        </div>

        {/* Compact Mobile Sub-Nav */}
        {route === 'STORE' && (
          <div className="md:hidden border-t border-[#E2E8F0] px-6 py-2 flex items-center gap-5 overflow-x-auto text-xs font-medium text-[#475569]">
            <button type="button" onClick={() => scrollToSection('catalog')} className="whitespace-nowrap shrink-0">
              Catalog
            </button>
            <button type="button" onClick={() => scrollToSection('licensing')} className="whitespace-nowrap shrink-0">
              Licensing
            </button>
            <button
              type="button"
              onClick={() => {
                if (currentUser && currentUser.role !== 'SUPER_ADMIN') {
                  setRoute('PORTAL');
                } else {
                  setReturnToCheckoutAfterLogin(false);
                  setRoute('LOGIN');
                }
              }}
              className="whitespace-nowrap shrink-0"
            >
              Organizations
            </button>
            <button type="button" onClick={() => scrollToSection('releases')} className="whitespace-nowrap shrink-0">
              Releases
            </button>
          </div>
        )}
      </header>

      {publicBanner.enabled && publicBanner.message && (
        <div
          className={`border-b px-6 py-2.5 text-xs print:hidden ${
            publicBanner.tone === 'CRITICAL'
              ? 'bg-red-50 border-red-200 text-[#DC2626]'
              : publicBanner.tone === 'WARNING'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-blue-50 border-blue-200 text-[#1E40AF]'
          }`}
        >
          <div className="max-w-[1140px] mx-auto font-medium flex flex-wrap items-center justify-between gap-2">
            <span>{publicBanner.message}</span>
            {publicBanner.linkUrl &&
              (/^(https:\/\/|#[a-z0-9_-]+$)/i.test(publicBanner.linkUrl)) && (
                <a
                  href={publicBanner.linkUrl}
                  target={publicBanner.linkUrl.startsWith('#') ? undefined : '_blank'}
                  rel={publicBanner.linkUrl.startsWith('#') ? undefined : 'noopener noreferrer'}
                  className="underline font-semibold shrink-0"
                >
                  {publicBanner.linkLabel?.trim() || 'Learn More'}
                </a>
              )}
          </div>
        </div>
      )}

      {bannerMessage && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-3.5 text-xs text-emerald-950">
          <div className="max-w-[1140px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-2">
              <div className="font-medium">{bannerMessage}</div>
              {pendingPayledgerUrl && /^https:\/\//i.test(pendingPayledgerUrl) && (
                <div>
                  <a
                    href={pendingPayledgerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1E40AF] text-white font-medium rounded-lg hover:bg-[#1E3A8A]"
                  >
                    Open PayLedger Payment Page
                  </a>
                </div>
              )}
              {issuedLicenseKeys.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-emerald-800">Your License Key (paste in desktop app to unlock):</span>
                  {issuedLicenseKeys.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        navigator.clipboard
                          ?.writeText(key)
                          .then(() => {
                            setCopiedBannerKey(key);
                            setTimeout(() => setCopiedBannerKey(null), 2000);
                          })
                          .catch(() => {});
                      }}
                      className="inline-flex items-center gap-2 px-2.5 py-1 bg-white border border-emerald-300 rounded-md font-mono font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                    >
                      <span>{key}</span>
                      <span className="text-[11px] font-sans font-medium text-emerald-700">
                        {copiedBannerKey === key ? 'Copied!' : 'Copy'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setBannerMessage(null);
                setPendingPayledgerUrl(null);
                setIssuedLicenseKeys([]);
              }}
              className="underline shrink-0 self-start sm:self-center"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main>
        <RouteErrorBoundary>
          {route === 'STORE' && (
            <PublicWebsite
              products={products}
              releases={releases}
              maintenance={maintenance}
              taxConfig={taxConfig}
              paymentAccounts={paymentAccounts}
              payledgerConfig={payledgerConfig}
              knowledgeBase={knowledgeBase}
              user={currentUser}
              authToken={authToken}
              cart={cart}
              checkoutOpen={checkoutOpen}
              onSetCheckoutOpen={setCheckoutOpen}
              paymentMethod={checkoutPaymentMethod}
              onPaymentMethodChange={setCheckoutPaymentMethod}
              payledgerProvider={checkoutPayledgerProvider}
              onPayledgerProviderChange={setCheckoutPayledgerProvider}
              appliedCoupon={checkoutCoupon}
              onAppliedCouponChange={setCheckoutCoupon}
              onAddToCart={handleAddToCart}
              onRemoveFromCart={handleRemoveFromCart}
              onClearCart={() => {
                setCart([]);
                setCheckoutCoupon(null);
              }}
              onNavigatePortal={() => {
                setPortalInitialTab('SUBSCRIPTIONS');
                setRoute('PORTAL');
              }}
              onNavigateLoginForCheckout={() => {
                setReturnToCheckoutAfterLogin(true);
                setRoute('LOGIN');
              }}
              onNavigateLogin={() => {
                setReturnToCheckoutAfterLogin(false);
                setRoute('LOGIN');
              }}
              onOrderSuccess={(msg, keys, payledgerUrl) => {
                setBannerMessage(msg);
                setIssuedLicenseKeys(keys ?? []);
                setPendingPayledgerUrl(payledgerUrl && /^https:\/\//i.test(payledgerUrl) ? payledgerUrl : null);
                setCheckoutCoupon(null);
                if (currentUser && currentUser.role !== 'SUPER_ADMIN') {
                  setPortalInitialTab(keys && keys.length > 0 ? 'LICENSES' : 'SUBSCRIPTIONS');
                  setRoute('PORTAL');
                }
              }}
              superAdminDomain={domainConfig.superAdminDomain}
              currency={currency}
              onCurrencyChange={setCurrency}
              onOpenSuperAdminSite={enterSuperAdminSite}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={(nextCategory) => {
                setCategoryFilter(nextCategory);
                setStoreSection(nextCategory === 'ALL' ? null : 'catalog');
              }}
            />
          )}

          {route === 'LOGIN' && (
            <AuthGate
              isolatedAdminSite={false}
              superAdminDomain={domainConfig.superAdminDomain}
              pendingCheckoutCount={returnToCheckoutAfterLogin ? cart.length : 0}
              onAuthenticated={handleAuthenticated}
              onCancel={() => {
                setReturnToCheckoutAfterLogin(false);
                setRoute('STORE');
              }}
            />
          )}

          {route === 'PORTAL' && authToken && currentUser && currentUser.role !== 'SUPER_ADMIN' && (
            <Suspense fallback={<RouteFallback label="Loading Customer Portal..." />}>
              <CustomerPortal
                authToken={authToken}
                products={products}
                currency={currency}
                initialTab={portalInitialTab}
                onCurrencyChange={setCurrency}
                onRefreshBootstrap={loadBootstrap}
                onUserUpdated={setCurrentUser}
                onOrderSettled={(settled) => {
                  setPendingPayledgerUrl(null);
                  if (settled.status === 'CONFIRMED') {
                    setBannerMessage(
                      `Payment confirmed for ${settled.orderNumber}! Your software license is now active.`,
                    );
                    setIssuedLicenseKeys(settled.licenseKey ? [settled.licenseKey] : []);
                  } else {
                    setBannerMessage(null);
                    setIssuedLicenseKeys([]);
                  }
                }}
              />
            </Suspense>
          )}
        </RouteErrorBoundary>
      </main>
    </div>
  );
}
