import { formatMoney, type CurrencyCode } from './currency';
import type { KnowledgeArticle, SoftwareProduct, SoftwareRelease } from '../types';

export type StoreSectionId = 'catalog' | 'licensing' | 'organizations' | 'releases' | 'faq' | null;

export interface SeoContextInput {
  isSuperAdminSite: boolean;
  route: 'STORE' | 'LOGIN' | 'PORTAL';
  storeSection?: StoreSectionId;
  activeCategory?: string;
  currency: CurrencyCode;
  products: SoftwareProduct[];
  releases: SoftwareRelease[];
  knowledgeBase: KnowledgeArticle[];
}

export interface GeneratedSeoMetadata {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
  canonicalPath: string;
}

const MAX_DESC_LENGTH = 160;
const MIN_DESC_LENGTH = 120;

const DEFAULT_STORE_DESCRIPTION =
  'Buy verified Windows desktop software licenses with offline grace protection, organization controls, and signed automatic updates.';

function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function clampOnWordBoundary(text: string, maxLength: number): string {
  const clean = normalizeText(text);
  if (clean.length <= maxLength) return clean;

  const sliced = clean.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = (lastSpace > Math.floor(maxLength * 0.6) ? sliced.slice(0, lastSpace) : sliced)
    .replace(/[,:;.\-–—\s]+$/, '');

  return `${trimmed}.`;
}

/**
 * Fits a dynamic meta description inside the 120–160 character SERP sweet spot.
 * Appends an optional CTA/context suffix when the primary snippet is brief,
 * and clamps cleanly on a word boundary so search snippets never truncate mid-word.
 */
export function fitMetaDescription(primarySnippet: string, ctaTail?: string): string {
  let result = normalizeText(primarySnippet);
  if (ctaTail && result.length < MIN_DESC_LENGTH) {
    const cleanTail = normalizeText(ctaTail);
    const separator = /[.!?]$/.test(result) ? ' ' : '. ';
    const combined = `${result}${separator}${cleanTail}`;
    if (combined.length <= MAX_DESC_LENGTH) {
      result = combined;
    } else if (result.length < MIN_DESC_LENGTH) {
      result = clampOnWordBoundary(combined, MAX_DESC_LENGTH);
    }
  }
  return clampOnWordBoundary(result, MAX_DESC_LENGTH);
}

function getLowestProductPriceUsd(list: SoftwareProduct[]): number | null {
  let min: number | null = null;
  for (const product of list) {
    for (const pkg of product.packages) {
      if (min === null || pkg.priceUsd < min) {
        min = pkg.priceUsd;
      }
    }
  }
  return min;
}

function buildProductCatalogSnippet(
  list: SoftwareProduct[],
  currency: CurrencyCode,
  categoryLabel?: string,
): string {
  const names = list.slice(0, 2).map((p) => normalizeText(p.name));
  const lowestUsd = getLowestProductPriceUsd(list);
  const maxTrialDays = list.reduce((max, p) => (p.trialEnabled ? Math.max(max, p.trialDays) : max), 0);
  const priceSnippet =
    lowestUsd !== null ? ` starting at ${formatMoney(lowestUsd, currency, { compactDecimals: true })}` : '';
  const trialSnippet = maxTrialDays > 0 ? `Start a ${maxTrialDays}-day free trial with offline grace protection.` : 'Activate instantly with offline grace protection.';

  if (categoryLabel && categoryLabel !== 'ALL') {
    const firstTagline = list[0]?.tagline ? normalizeText(list[0].tagline) : '';
    const highlightedNames = names.length > 0 ? `${names.join(' & ')}` : `${categoryLabel} desktop tools`;
    const lead = `Explore ${categoryLabel} Windows software (${highlightedNames})${priceSnippet} from Vektor Systems.`;
    const tail = firstTagline.length > 0 && lead.length + firstTagline.length + 2 <= MAX_DESC_LENGTH
      ? firstTagline
      : trialSnippet;
    return fitMetaDescription(lead, tail);
  }

  if (names.length === 0) {
    return fitMetaDescription(DEFAULT_STORE_DESCRIPTION);
  }

  const othersCount = list.length - names.length;
  const catalogList = othersCount > 0 ? `${names.join(', ')} + ${othersCount} more` : names.join(' & ');
  const lead = `Run ${catalogList} on Windows${priceSnippet} with offline-ready Vektor Systems licenses.`;
  return fitMetaDescription(lead, trialSnippet);
}

export function generateSeoMetadata(ctx: SeoContextInput): GeneratedSeoMetadata {
  if (ctx.isSuperAdminSite) {
    return {
      title: 'Super Admin Operations — Vektor Systems',
      description: fitMetaDescription(
        'Restricted Vektor Systems operations console for payment verification, license governance, release rollouts, and SHA-256 audit checks.',
      ),
      robots: 'noindex, nofollow',
      canonicalPath: '/superadmin',
    };
  }

  if (ctx.route === 'PORTAL') {
    return {
      title: 'Customer Portal — Vektor Systems',
      description: fitMetaDescription(
        'Manage active Vektor Systems Windows licenses, device activations, organization branch seats, and billing history in your portal.',
      ),
      robots: 'noindex, nofollow',
      canonicalPath: '/',
    };
  }

  if (ctx.route === 'LOGIN') {
    return {
      title: 'Sign In — Vektor Systems',
      description: fitMetaDescription(
        'Sign in or register with Vektor Systems to activate Windows desktop licenses, download signed builds, and manage team seats.',
      ),
      robots: 'noindex, nofollow',
      canonicalPath: '/',
    };
  }

  // Public storefront context snippets
  const activeCategory = ctx.activeCategory && ctx.activeCategory !== 'ALL' ? ctx.activeCategory : undefined;
  if (activeCategory) {
    const matching = ctx.products.filter((p) => p.category === activeCategory);
    if (matching.length > 0) {
      return {
        title: `${activeCategory} Software — Vektor Systems`,
        description: buildProductCatalogSnippet(matching, ctx.currency, activeCategory),
        robots: 'index, follow',
        canonicalPath: '/',
      };
    }
  }

  if (ctx.storeSection === 'releases' && ctx.releases.length > 0) {
    const latest = ctx.releases[0];
    const lead = `Latest Windows release: ${latest.productName} v${latest.version} (${latest.stage.toLowerCase().replace('_', ' ')}). ${normalizeText(latest.releaseNotes)}`;
    return {
      title: 'Latest Windows Releases — Vektor Systems',
      description: fitMetaDescription(
        lead,
        'Verify SHA-256 checksums and download signed desktop installers.',
      ),
      robots: 'index, follow',
      canonicalPath: '/',
    };
  }

  if (ctx.storeSection === 'faq' && ctx.knowledgeBase.length > 0) {
    const topArticles = ctx.knowledgeBase.slice(0, 2);
    const topics = topArticles.map((kb) => normalizeText(kb.title)).join('; ');
    const lead = `Vektor Systems Help & FAQ: ${topics}.`;
    return {
      title: 'Help & Licensing FAQ — Vektor Systems',
      description: fitMetaDescription(
        lead,
        'Get guides on offline license activation, device resets, and organization transfers.',
      ),
      robots: 'index, follow',
      canonicalPath: '/',
    };
  }

  if (ctx.storeSection === 'licensing' || ctx.storeSection === 'organizations') {
    const graceDays = ctx.products.reduce(
      (max, p) => Math.max(max, ...p.packages.map((pk) => pk.offlineGraceDays)),
      14,
    );
    return {
      title: 'Offline Licensing & Org Governance — Vektor Systems',
      description: fitMetaDescription(
        `Activate Windows software with up to ${graceDays} days offline grace protection and centralized CEO branch seat controls.`,
        'Order online or via verified bank transfer.',
      ),
      robots: 'index, follow',
      canonicalPath: '/',
    };
  }

  return {
    title: 'Vektor Systems — Desktop Software & Licensing Platform',
    description: buildProductCatalogSnippet(ctx.products, ctx.currency),
    robots: 'index, follow',
    canonicalPath: '/',
  };
}

export function syncHeadMetaTag(selector: string, attribute: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attribute, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}
