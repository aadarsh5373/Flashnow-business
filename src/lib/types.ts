export type UserRole =
  | "CUSTOMER"
  | "SELLER"
  | "ADMIN"
  | "STORE_OWNER"
  | "STORE_MANAGER"
  | "STORE_STAFF"
  | "RIDER"
  | "TEAM_OPS"
  | "SUPER_ADMIN";

export type CompanyRole =
  | "OWNER"
  | "STORE_MANAGER"
  | "OPERATIONS"
  | "DISPATCH_STAFF"
  | "ACCOUNTS";

export type StoreApprovalStatus =
  | "PENDING_VERIFICATION"
  | "APPROVED"
  | "CHANGES_REQUESTED"
  | "REJECTED"
  | "SUSPENDED";

export type StoreOrderStatus =
  | "NEW"
  | "STORE_CONFIRMED"
  | "READY_FOR_PICKUP"
  | "REJECTED_BY_STORE"
  | "RIDER_ASSIGNED"
  | "RIDER_AT_STORE"
  | "PICKED_UP"
  | "HELD_WAIT_BATCH"
  | "OUT_FOR_DELIVERY"
  | "DOORSTEP_TRIAL"
  | "DELIVERED"
  | "RETURN_REQUESTED"
  | "RETURNED";

export type VehicleType = "EV_BIKE" | "SCOOTER" | "CARGO_BIKE" | "VAN";
export type KycStatus = "PENDING" | "VERIFIED" | "REJECTED";
export type BatchStatus = "COLLECTING" | "OUT_FOR_DELIVERY" | "COMPLETED" | "CANCELLED";
export type DispatchJobType = "DELIVERY" | "REVERSE_PICKUP";
export type DispatchJobState =
  | "QUEUED"
  | "ASSIGNED"
  | "AT_STORE"
  | "PICKED_UP"
  | "DELIVERING"
  | "COMPLETED"
  | "CANCELLED";
export type InvoiceType =
  | "TAX_INVOICE"
  | "CREDIT_NOTE"
  | "COMMISSION_INVOICE"
  | "DELIVERY_INVOICE";
export type InvoiceIssuer = "STORE" | "FLASHNOW";
export type LedgerEntryType =
  | "SALE"
  | "RETURN"
  | "STORE_DISCOUNT"
  | "FLASHNOW_DISCOUNT"
  | "COMMISSION"
  | "COMMISSION_GST"
  | "DELIVERY_FEE"
  | "TCS_GST"
  | "TDS_INCOME_TAX"
  | "PAYOUT"
  | "REFUND"
  | "ADJUSTMENT";
export type SupportTicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type SupportTicketPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type SupportTicketCategory =
  | "RETURN_DISPUTE"
  | "DAMAGED_ITEM"
  | "MISSING_OTP"
  | "DELAYED_RIDER"
  | "PAYOUT"
  | "OTHER";
export type RuleScope = "GLOBAL" | "ZONE" | "VEHICLE" | "STORE";
export type DispatchAction =
  | "WAIT_FOR_MORE"
  | "ASSIGN_PICKUP"
  | "DELIVER_NEARBY"
  | "GO_FOR_DELIVERY"
  | "OPS_OVERRIDE";
export type SettlementStatus = "PENDING" | "PROCESSING" | "PAID";
export type ReturnQcStatus = "PENDING" | "QC_PASSED" | "QC_FAILED";

export const STORE_ROLES: UserRole[] = ["STORE_OWNER", "STORE_MANAGER", "STORE_STAFF"];
export const OPS_ROLES: UserRole[] = ["TEAM_OPS", "SUPER_ADMIN", "ADMIN"];

export function getHomePathForRole(role: UserRole): string {
  if (STORE_ROLES.includes(role)) return "/store";
  if (role === "RIDER") return "/rider";
  if (OPS_ROLES.includes(role)) return "/ops";
  return "/login";
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  role: UserRole;
  storeId?: string | null;
  storeApprovalStatus?: StoreApprovalStatus | null;
  riderId?: string | null;
}

export interface UserRecord {
  id: string;
  email: string;
  phone?: string | null;
  name: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StoreDocumentType =
  | "GST_CERTIFICATE"
  | "PAN_CARD"
  | "CANCELLED_CHEQUE"
  | "TRADEMARK_OR_NOC"
  | "SIGNATORY_ID"
  | "STOREFRONT_PHOTO"
  | "LICENSE";

export interface StoreDocument {
  type: StoreDocumentType;
  fileName: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadedAt: string;
}

export type BrandOwnershipType = "BRAND_OWNER" | "AUTHORIZED_RESELLER";
export type BankAccountType = "CURRENT" | "LLP" | "SAVINGS";

export interface RetailStoreRecord {
  id: string;
  brandStoreId?: string | null;
  ownerUserId: string;
  companyName: string;
  legalName: string;
  gstNumber: string;
  panNumber?: string | null;
  brandOwnership?: BrandOwnershipType;
  trademarkOrNocRef?: string | null;
  authorizedSignatoryName?: string | null;
  authorizedSignatoryRole?: string | null;
  category: string;
  fssaiOrLicense?: string | null;
  storeCode: string;
  storeName: string;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  zoneId: string;
  latitude: number;
  longitude: number;
  contactPhone: string;
  pickupInstructions?: string | null;
  openTime: string;
  closeTime: string;
  avgPrepMinutes: number;
  defaultBagWeightKg: number;
  tryAndBuyEnabled?: boolean;
  returnWindowDays?: number;
  bankHolderName: string;
  bankName: string;
  bankAccountType?: BankAccountType;
  bankAccountNumber: string;
  bankAccountMasked: string;
  bankIfsc: string;
  billingEmail: string;
  documents: StoreDocument[];
  approvalStatus: StoreApprovalStatus;
  reviewNote?: string | null;
  reviewedAt?: string | null;
  reviewedByUserId?: string | null;
  isOpen: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoreMemberRecord {
  id: string;
  storeId: string;
  userId: string;
  name: string;
  email: string;
  phone?: string | null;
  companyRole: CompanyRole;
  isActive: boolean;
  invitedAt: string;
}

export interface StoreOrderItemRecord {
  id: string;
  storeOrderId: string;
  orderItemId: string;
  productId: string;
  productName: string;
  sku: string;
  imageUrl?: string | null;
  quantity: number;
  unitPrice: number;
  size: string;
  color?: string | null;
  weightKg: number;
  hsnCode: string;
  gstRate: number;
  returnedQty: number;
  currentStock: number;
  checkedOff: boolean;
}

export interface StoreOrderRecord {
  id: string;
  orderId: string;
  storeId: string;
  orderNumber: string;
  status: StoreOrderStatus;
  slotType: "blitz" | "standard";
  subtotal: number;
  discount: number;
  /** Discount funded by the partner store — reduces the store's GST taxable value. */
  storeDiscount?: number;
  /** Discount funded by FlashNow (marketing expense) — does NOT reduce the store's GST taxable value. */
  flashnowDiscount?: number;
  taxAmount: number;
  deliveryFee: number;
  total: number;
  totalWeightKg: number;
  bagCount: number;
  isCod: boolean;
  codAmount: number;
  tryAndBuy: boolean;
  isFragile: boolean;
  customerName: string;
  customerPhone: string;
  customerAddressLine1: string;
  customerAddressLine2?: string | null;
  customerCity: string;
  customerState: string;
  customerStateCode: string;
  customerPincode: string;
  customerLat: number;
  customerLng: number;
  deliveryNotes?: string | null;
  promisedEtaAt: string;
  confirmedAt?: string | null;
  readyAt?: string | null;
  pickedUpAt?: string | null;
  trialStartedAt?: string | null;
  deliveredAt?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  returnReason?: string | null;
  returnQcStatus?: ReturnQcStatus | null;
  returnRequestedAt?: string | null;
  returnVerifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  items: StoreOrderItemRecord[];
}

export interface InvoiceRecord {
  id: string;
  storeOrderId: string;
  orderNumber: string;
  storeId: string;
  storeName: string;
  storeGstin: string;
  storeState: string;
  invoiceNumber: string;
  type: InvoiceType;
  issuer?: InvoiceIssuer;
  customerName: string;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  deliveryFee: number;
  discount: number;
  storeDiscount?: number;
  flashnowDiscount?: number;
  total: number;
  placeOfSupplyState: string;
  parentInvoiceId?: string | null;
  issuedAt: string;
  items: Array<{
    productName: string;
    sku: string;
    hsnCode: string;
    quantity: number;
    unitPrice: number;
    gstRate: number;
    lineTotal: number;
  }>;
}

export interface SettlementPayoutRecord {
  id: string;
  storeId: string;
  periodStart: string;
  periodEnd: string;
  grossSales: number;
  returnsTotal: number;
  storeDiscount?: number;
  flashnowDiscount?: number;
  commission: number;
  commissionGst?: number;
  /** Section 52 CGST E-Commerce Operator TCS (0.5% net taxable supplies). */
  tcsGst?: number;
  tds: number;
  netPayable: number;
  status: SettlementStatus;
  utrRef?: string | null;
  paidAt?: string | null;
  createdAt: string;
}

export interface LedgerEntryRecord {
  id: string;
  idempotencyKey: string;
  storeId: string;
  storeOrderId?: string | null;
  orderItemId?: string | null;
  entryType: LedgerEntryType;
  direction: "CREDIT" | "DEBIT";
  amount: number;
  currency: "INR";
  referenceId?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  ticketNumber: string;
  storeId?: string | null;
  storeName?: string | null;
  storeOrderId?: string | null;
  orderNumber?: string | null;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  subject: string;
  description: string;
  reportedBy: string;
  resolution?: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
}

export interface RiderDocument {
  type: "AADHAAR_FRONT" | "AADHAAR_BACK" | "PAN_CARD" | "DRIVING_LICENSE" | "VEHICLE_RC" | "INSURANCE" | "BANK_PROOF" | "SELFIE";
  fileName: string;
  url: string;
  uploadedAt: string;
}

export interface RiderProfileRecord {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  dob?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  panNumber?: string | null;
  aadhaarMasked?: string | null;
  drivingLicenseNo?: string | null;
  vehicleType: VehicleType;
  vehicleRegNo?: string | null;
  insurancePolicyNo?: string | null;
  bankHolderName?: string | null;
  bankName?: string | null;
  bankAccountMasked?: string | null;
  bankIfsc?: string | null;
  kycDocuments?: RiderDocument[];
  kycReviewNote?: string | null;
  kycReviewedAt?: string | null;
  kycReviewedByUserId?: string | null;
  zoneId: string;
  maxWeightKgOverride?: number | null;
  maxOrdersOverride?: number | null;
  isOnline: boolean;
  isOnBreak: boolean;
  cashInHand: number;
  currentLat: number;
  currentLng: number;
  headingDegrees: number;
  lastLocationAt: string;
  currentBatchId?: string | null;
  kycStatus: KycStatus;
  totalEarnings: number;
  createdAt: string;
  updatedAt: string;
}

export interface RiderBatchRecord {
  id: string;
  riderId: string;
  status: BatchStatus;
  totalWeightKg: number;
  orderCount: number;
  bagCount: number;
  lastOrderAssignedAt: string;
  releasedAt?: string | null;
  releaseReasonCode?: string | null;
  releaseExplanation?: string | null;
  completedAt?: string | null;
  createdAt: string;
}

export interface DispatchJobRecord {
  id: string;
  storeOrderId: string;
  batchId?: string | null;
  riderId?: string | null;
  jobType: DispatchJobType;
  state: DispatchJobState;
  pickupOtpHash: string;
  /** Stored only for demo/store-portal display in DEMO_MODE; never sent to rider API */
  pickupOtpDisplay?: string;
  pickupOtpExpiresAt: string;
  pickupOtpAttempts: number;
  pickupVerifiedAt?: string | null;
  deliveryOtpHash?: string | null;
  /** Stored only for demo customer simulation; never sent to rider API */
  deliveryOtpDisplay?: string;
  deliveryOtpExpiresAt?: string | null;
  deliveryOtpAttempts: number;
  deliveryVerifiedAt?: string | null;
  pickupPhotoUrl?: string | null;
  deliveryPhotoUrl?: string | null;
  sequenceOrder: number;
  customerLocationUnlocked: boolean;
  lockedUntil?: string | null;
  distanceToStoreKm?: number | null;
  distanceToCustomerKm?: number | null;
  payoutAmount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DispatchDecisionLogRecord {
  id: string;
  riderId?: string | null;
  riderName?: string | null;
  batchId?: string | null;
  storeOrderId?: string | null;
  orderNumber?: string | null;
  action: DispatchAction;
  reasonCode: string;
  explanation: string;
  snapshotJson: Record<string, unknown>;
  createdAt: string;
}

export interface RuleAuditLogRecord {
  id: string;
  actorUserId: string;
  actorName: string;
  scope: RuleScope;
  scopeKey?: string | null;
  diffJson: Record<string, { before: unknown; after: unknown }>;
  note?: string | null;
  createdAt: string;
}

/**
 * STRICT PROGRESSIVE LOCATION REVEAL DTO FOR RIDER API.
 * Before `customerLocationUnlocked === true` (set atomically only after valid Pickup OTP),
 * `customer` MUST be `null` and no customer address/coords/phone may be serialized.
 */
export interface RiderStopDTO {
  jobId: string;
  storeOrderId: string;
  orderNumber: string;
  jobType: DispatchJobType;
  state: DispatchJobState;
  orderStatus: StoreOrderStatus;
  sequenceOrder: number;
  slotType: "blitz" | "standard";
  weightKg: number;
  bagCount: number;
  itemCount: number;
  isFragile: boolean;
  tryAndBuy: boolean;
  isCod: boolean;
  codAmount: number;
  promisedEtaAt: string;
  payoutAmount: number;
  customerLocationUnlocked: boolean;
  isLockedOut: boolean;
  lockedUntil?: string | null;
  pickupOtpAttempts: number;
  deliveryOtpAttempts: number;
  pickupVerifiedAt?: string | null;
  trialStartedAt?: string | null;
  distanceToStoreKm: number;
  store: {
    id: string;
    name: string;
    address: string;
    pickupInstructions?: string | null;
    contactPhone: string;
    lat: number;
    lng: number;
  };
  /** STRICTLY null before Pickup OTP verification */
  customer: {
    name: string;
    maskedPhone: string;
    address: string;
    lat: number;
    lng: number;
    deliveryNotes?: string | null;
    distanceKm: number;
  } | null;
}

export interface StoreOrderViewDTO extends Omit<StoreOrderRecord, "customerPhone"> {
  customerPhoneMasked: string;
  dispatchJob?: {
    id: string;
    state: DispatchJobState;
    riderId?: string | null;
    riderName?: string | null;
    riderVehicle?: VehicleType | null;
    riderPhone?: string | null;
    pickupOtpExpiresAt: string;
    pickupOtpAttempts: number;
    pickupVerifiedAt?: string | null;
    deliveryVerifiedAt?: string | null;
    customerLocationUnlocked: boolean;
    lockedUntil?: string | null;
    pickupOtpVisible?: string | null;
  } | null;
}
