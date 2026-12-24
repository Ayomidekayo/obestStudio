import type { CreatePublicBookingInput } from './public.schema.js';

export type { CreatePublicBookingInput };

export type PublicDiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT';
export type PublicAnnouncementDisplayMode = 'BANNER' | 'MODAL';
export type PublicBookingPaymentPlan = 'PAY_IN_FULL_NOW' | 'PAY_DEPOSIT_NOW' | 'PAY_LATER';
export type PublicPackagePaymentPolicy = 'FULL_PAYMENT' | 'DEPOSIT' | 'FLEXIBLE';
export type PublicBookingPaymentMethod = 'PAYSTACK' | 'BANK_TRANSFER';

export interface PublicBankTransferSnapshot {
  bankName: string;
  accountName: string;
  accountNumber: string;
  instructions: string | null;
}

export interface PublicHomepagePackage {
  id: string;
  slug: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  priceKobo: number;
  paymentPolicy: PublicPackagePaymentPolicy;
  depositPercentage: number;
  allowPayLater: boolean;
  includedPhotos: number;
  features: string[];
  badge: string | null;
  isFeatured: boolean;
  imageUrl: string;
}

export interface PublicHomepageCoupon {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: PublicDiscountType;
  discountValue: number;
  eligiblePackageSlugs: string[];
  endsAt: string;
}

export interface PublicHomepageAnnouncement {
  id: string;
  title: string;
  message: string;
  buttonLabel: string | null;
  buttonUrl: string | null;
  displayMode: PublicAnnouncementDisplayMode;
  theme: string;
  startsAt: string;
  endsAt: string;
  showOncePerVisitor: boolean;
  celebrationEffectEnabled: boolean;
}

export interface PublicHomepageResponse {
  isDemoMode: boolean;
  studioName: string;
  tagline: string;
  packages: PublicHomepagePackage[];
  coupons: PublicHomepageCoupon[];
  announcements: PublicHomepageAnnouncement[];
}

export interface CreatePublicBookingResponse {
  id: string;
  reference: string;
  status: string;
  totalKobo: number;
  packageDiscountKobo: number;
  couponDiscountKobo: number;
  discountKobo: number;
  paymentPlan: PublicBookingPaymentPlan;
  paymentMethod: PublicBookingPaymentMethod | null;
  paymentStatus: 'UNPAID';
  amountDueNowKobo: number;
  amountRemainingKobo: number;
  authorizationUrl: string | null;
  paymentReference: string | null;
  receiptUploadToken: string | null;
  bankTransferDetails: PublicBankTransferSnapshot | null;
  message: string;
}

export interface GuestBookingFinancialSnapshot {
  reference: string;
  packageId: string;
  packageNameSnapshot: string;
  categoryNameSnapshot: string | null;
  packagePriceKobo: number;
  packageDiscountKobo: number;
  couponDiscountKobo: number;
  discountKobo: number;
  totalKobo: number;
  couponId: string | null;
  couponCodeSnapshot: string | null;
  couponMaxUses: number | null;
  paymentPlan: PublicBookingPaymentPlan;
  amountDueNowKobo: number;
  paymentMethod: PublicBookingPaymentMethod | null;
  paymentReference: string | null;
  receiptUploadTokenHash: string | null;
  receiptUploadTokenExpiresAt: Date | null;
  bankTransferSnapshot: PublicBankTransferSnapshot | null;
}
