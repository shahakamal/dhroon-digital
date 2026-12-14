export type AccountType = 'INDIVIDUAL' | 'ORGANIZATION';
export type UserRole = 'CUSTOMER' | 'ORG_CEO' | 'ORG_ADMIN' | 'ORG_MEMBER' | 'SUPER_ADMIN';

export type BillingType = 'SUBSCRIPTION' | 'LIFETIME';
export type BillingCycle = 'MONTHLY' | 'ANNUAL' | 'ONCE';
export type PaymentMethod = 'GATEWAY' | 'DIRECT_MERCHANT' | 'MANUAL_BANK' | 'PAYLEDGER';
export type PayledgerProviderCode = 'BKASH' | 'NAGAD' | 'ROCKET' | 'UPAY' | 'BANK';
export type PaymentAccountType = 'BANK' | 'MOBILE_BANKING';
export type OrderStatus = 'PENDING_VERIFICATION' | 'CONFIRMED' | 'FAILED' | 'REFUNDED';
export type SubscriptionStatus = 'ACTIVE' | 'TRIAL' | 'EXPIRED' | 'SUSPENDED' | 'CANCELLED' | 'REFUNDED';

export interface PayledgerPublicStatus {
  enabled: boolean;
  webhookConfigured: boolean;
  baseUrl: string;
  providers: PayledgerProviderCode[];
  webhookPath: string;
}

export interface PayledgerPaymentInstructions {
  orderId: string;
  orderNumber: string;
  invoiceId: string;
  invoiceRef: string;
  providerCode: PayledgerProviderCode;
  amountBdt: number;
  receivingNumber: string | null;
  accountHolder: string | null;
  accountType: string | null;
  expiresAt: string | null;
  checkoutUrl?: string | null;
}

export interface PaymentAccount {
  id: string;
  accountType: PaymentAccountType;
  providerName: string;
  accountTitle: string;
  accountNumber: string;
  branchName?: string;
  routingNumber?: string;
  instructions?: string;
  active: boolean;
  createdAt: string;
}

export interface SoftwarePackage {
  id: string;
  productId: string;
  name: string;
  targetAudience: string;
  billingType: BillingType;
  billingCycle: BillingCycle;
  priceUsd: number;
  deviceLimit: number;
  userSeatLimit: number;
  validationIntervalDays: number;
  offlineGraceDays: number;
  lifetimeFreeUpdateMonths?: number;
  offlineAllowedFeatures: string[];
  features: string[];
}

export interface SoftwareProduct {
  id: string;
  slug: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  latestVersion: string;
  minimumSupportedVersion: string;
  imageUrl: string;
  galleryImages?: string[];
  youtubeUrl?: string;
  trialEnabled: boolean;
  trialDays: number;
  installerSizeMb: number;
  installerSha256: string;
  installerPublisherCert: string;
  installerFileName?: string;
  installerStoredName?: string;
  installerUploadedAt?: string;
  installerUploadedBy?: string;
  packages: SoftwarePackage[];
}

export interface CommercialSnapshot {
  productName: string;
  packageName: string;
  billingType: BillingType;
  billingCycle: BillingCycle;
  priceUsd: number;
  deviceLimit: number;
  userSeatLimit: number;
  offlineGraceDays: number;
  features: string[];
  refundPolicySummary: string;
  capturedAt: string;
}

export interface OrderLineItem {
  id: string;
  productId: string;
  packageId: string;
  quantitySeats: number;
  commercialSnapshot: CommercialSnapshot;
}

export interface Order {
  id: string;
  orderNumber: string;
  accountId: string;
  organizationId?: string;
  items: OrderLineItem[];
  subtotalUsd?: number;
  discountCode?: string;
  discountUsd?: number;
  taxLabel?: string;
  taxPercent?: number;
  taxUsd?: number;
  totalUsd: number;
  displayCurrency?: string;
  displayCurrencySymbol?: string;
  displayTotal?: number;
  displayRateUsed?: number;
  paymentMethod: PaymentMethod;
  paymentAccountId?: string;
  paymentAccountLabel?: string;
  bankReference?: string;
  payledgerInvoiceId?: string;
  payledgerInvoiceRef?: string;
  payledgerCheckoutUrl?: string;
  payledgerProviderCode?: PayledgerProviderCode;
  payledgerPaymentChannel?: string;
  payledgerStatus?: string;
  payledgerAmountMinor?: number;
  payledgerCurrency?: string;
  payledgerReceivingNumber?: string | null;
  payledgerAccountHolder?: string | null;
  payledgerAccountType?: string | null;
  payledgerExpiresAt?: string | null;
  payledgerTxId?: string;
  payledgerRejectionReason?: string;
  status: OrderStatus;
  idempotencyKey: string;
  createdAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface SoftwareSubscription {
  id: string;
  productId: string;
  productName: string;
  packageId: string;
  packageName: string;
  accountId: string;
  organizationId?: string;
  billingType: BillingType;
  status: SubscriptionStatus;
  autoRenew: boolean;
  scheduledDowngradePackageId?: string;
  scheduledDowngradePackageName?: string;
  startedAt: string;
  expiresAt?: string;
  updateEntitlementUntil?: string;
  purchasedSnapshot: CommercialSnapshot;
}

export interface RefundRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  subscriptionId: string;
  productName: string;
  accountId: string;
  amountUsd: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface DiscountCoupon {
  id: string;
  code: string;
  discountPercent: number;
  active: boolean;
  maxUses?: number;
  usedCount: number;
  createdAt: string;
}

export interface TaxConfig {
  enabled: boolean;
  label: string;
  ratePercent: number;
  registrationNumber?: string;
}
