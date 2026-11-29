export type VerificationStatus = 'UNVERIFIED' | 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED';
export type MemberStatus = 'INVITED' | 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
export type ResourceScope = 'ORGANIZATION' | 'BRANCH' | 'DEPARTMENT' | 'TEAM' | 'OWN_RECORD';

export interface OrgDocument {
  id: string;
  docType: 'TRADE_LICENSE' | 'OWNER_NID' | 'BUSINESS_ADDRESS_PROOF' | 'SUCCESSION_EVIDENCE';
  fileName: string;
  submittedAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface OrgBranch {
  id: string;
  name: string;
  city: string;
  status: 'ACTIVE' | 'CLOSED';
}

export interface OrgDepartment {
  id: string;
  branchId: string;
  name: string;
  status: 'ACTIVE' | 'ARCHIVED';
}

export interface OrgTeam {
  id: string;
  departmentId: string;
  name: string;
}

export interface OrgWorkgroup {
  id: string;
  teamId: string;
  name: string;
}

export interface OrgRole {
  id: string;
  name: string;
  isPredefined: boolean;
  isSensitive: boolean;
  permissions: string[];
  scope: ResourceScope;
}

export interface OrgMember {
  id: string;
  userId?: string;
  fullName: string;
  email: string;
  mobile: string;
  roleId: string;
  roleName: string;
  scope: ResourceScope;
  branchId?: string;
  departmentId?: string;
  teamId?: string;
  status: MemberStatus;
  suspensionReason?: string;
  suspensionUntil?: string;
  priorRemovalFlag?: boolean;
  invitedAt: string;
  activatedAt?: string;
}

export interface SuccessionRequest {
  id: string;
  type: 'CEO_TRANSFER' | 'EXCEPTIONAL_SUCCESSION';
  reason: string;
  proposedNewCeoName: string;
  proposedNewCeoEmail: string;
  supportingDocRef: string;
  status: 'PENDING_SUPER_ADMIN' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ClosureRequest {
  id: string;
  reason: string;
  exportWindowDays: number;
  outstandingPaymentsSettled: boolean;
  status: 'PENDING_SUPER_ADMIN' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedBy?: string;
}

export interface OrgActivityEvent {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  category: 'AUTH' | 'PERMISSION' | 'MEMBER' | 'EXPORT' | 'BILLING' | 'STRUCTURE' | 'SECURITY';
  summary: string;
  scopeBranchId?: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface DataExportRecord {
  id: string;
  requestedBy: string;
  scope: string;
  reason: string;
  reauthenticated: boolean;
  status: 'COMPLETED' | 'PENDING_APPROVAL';
  createdAt: string;
}

export interface Organization {
  id: string;
  name: string;
  orgType: string;
  country: string;
  address: string;
  contactEmail: string;
  contactMobile: string;
  ceoUserId: string;
  ceoName: string;
  verificationStatus: VerificationStatus;
  documents: OrgDocument[];
  branches: OrgBranch[];
  departments: OrgDepartment[];
  teams: OrgTeam[];
  workgroups: OrgWorkgroup[];
  roles: OrgRole[];
  members: OrgMember[];
  successionRequests: SuccessionRequest[];
  closureRequests: ClosureRequest[];
  activityLogs: OrgActivityEvent[];
  dataExports: DataExportRecord[];
  baseSeatLimit: number;
  purchasedExtraSeats: number;
}
