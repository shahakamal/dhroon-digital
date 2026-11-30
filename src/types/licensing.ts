export type LicenseStatus = 'ACTIVE' | 'SUSPENDED' | 'REVOKED' | 'EXPIRED';
export type HardwareTolerance = 'STRICT' | 'MODERATE' | 'FLEXIBLE';
export type ReleaseStage = 'DEVELOPMENT' | 'INTERNAL_TESTING' | 'BETA' | 'STAGED_ROLLOUT' | 'GA' | 'ROLLED_BACK';
export type UpdateInstallPolicy = 'MANUAL_APPROVAL' | 'SCHEDULED' | 'AUTOMATIC';

export interface ActivatedDevice {
  id: string;
  deviceId: string;
  deviceName: string;
  osVersion: string;
  hardwareFingerprint: string;
  status: 'ACTIVE' | 'DEACTIVATED';
  activatedAt: string;
  lastValidatedAt: string;
  deactivatedAt?: string;
}

export interface License {
  id: string;
  readableLicenseId: string;
  tokenFingerprint: string;
  subscriptionId: string;
  productId: string;
  productName: string;
  accountId: string;
  organizationId?: string;
  status: LicenseStatus;
  deviceLimit: number;
  replacementLimitPerQuarter: number;
  replacementsUsedThisQuarter: number;
  replacementCooldownDays: number;
  lastReplacementAt?: string;
  hardwareChangeTolerance: HardwareTolerance;
  devices: ActivatedDevice[];
  lastOnlineValidationAt: string;
  offlineGraceDays: number;
}

export interface SoftwareRelease {
  id: string;
  productId: string;
  productName: string;
  version: string;
  stage: ReleaseStage;
  installPolicy: UpdateInstallPolicy;
  rolloutPercent: number;
  sha256: string;
  signedByCert: string;
  installerFileName?: string;
  installerStoredName?: string;
  installerSizeMb?: number;
  errorRatePercent: number;
  crashCount: number;
  releaseNotes: string;
  rolledBackToVersion?: string;
  rolledBackAt?: string;
  createdAt: string;
}

export type AppEnforcementStatus =
  | 'TRIAL_ACTIVE'
  | 'ONLINE_VALIDATED'
  | 'OFFLINE_GRACE_ACTIVE'
  | 'PAYMENT_REQUIRED'
  | 'GRACE_EXPIRED_REVALIDATION_REQUIRED'
  | 'FULL_LOCK';

export interface AppPopupConfig {
  show: boolean;
  blocking: boolean;
  dismissible: boolean;
  title: string;
  message: string;
  ctaLabel: string;
  checkoutUrl: string;
}

export interface AppPersistentBannerConfig {
  show: boolean;
  sticky: boolean;
  closable: boolean;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  text: string;
}

export interface AppEnforcementPayload {
  status: AppEnforcementStatus;
  lockApp: boolean;
  closeMainWorkspace: boolean;
  deleteLocalData: false;
  accountRequired?: boolean;
  trialDaysRemaining?: number;
  expiresAt?: string;
  graceRemainingDays?: number;
  allowedOfflineFeatures: string[];
  popup: AppPopupConfig;
  persistentBanner: AppPersistentBannerConfig;
}

export interface DeviceTrialRecord {
  id: string;
  productId: string;
  productName: string;
  accountId?: string;
  accountEmail?: string;
  machineId: string;
  seenMachineIds?: string[];
  deviceName: string;
  appVersion: string;
  startedAt: string;
  expiresAt: string;
  lastSeenAt: string;
  status: 'TRIAL_ACTIVE' | 'TRIAL_EXPIRED' | 'LOCKED_BY_ADMIN' | 'PAID_CONVERTED';
  forceLockedByAdmin: boolean;
  lockReason?: string;
  linkedLicenseId?: string;
}

