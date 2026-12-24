import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export type BookingPaymentPlan = 'PAY_IN_FULL_NOW' | 'PAY_DEPOSIT_NOW' | 'PAY_LATER';
export type BookingPaymentMethod = 'PAYSTACK' | 'BANK_TRANSFER';

export interface CreateBookingInput {
  firstName: string;
  lastName: string;
  email?: string;
  phone: string;
  packageId: string;
  paymentPlan: BookingPaymentPlan;
  paymentMethod?: BookingPaymentMethod;
  preferredDate?: string;
  occasion: string;
  serviceLocation?: string;
  notes?: string;
  termsAccepted: true;
}

export interface CreatedBooking {
  id: string;
  reference: string;
  status: string;
  totalKobo: number;
  packageDiscountKobo: number;
  couponDiscountKobo: number;
  discountKobo: number;
  paymentPlan: BookingPaymentPlan;
  paymentMethod: BookingPaymentMethod | null;
  paymentStatus: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';
  amountDueNowKobo: number;
  amountRemainingKobo: number;
  authorizationUrl: string | null;
  paymentReference: string | null;
  receiptUploadToken: string | null;
  bankTransferDetails: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    instructions: string | null;
  } | null;
  message: string;
}

export interface PaymentVerification {
  success: boolean;
  transactionStatus?: string;
  bookingReference: string;
  paymentStatus: string;
  message?: string;
}

export const bookingsApi = {
  create(input: CreateBookingInput) {
    return apiRequest<ApiEnvelope<CreatedBooking>>('/public/bookings', {
      method: 'POST',
      body: JSON.stringify(input),
    }, false);
  },
  verifyPayment(reference: string) {
    return apiRequest<ApiEnvelope<PaymentVerification>>(`/public/payments/verify/${encodeURIComponent(reference)}`, {}, false);
  },
};

export type BookingStatus = 'RECEIVED' | 'REQUESTED' | 'UNDER_REVIEW' | 'CONFIRMED' | 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'ON_HOLD';

export interface BookingAdminRecord {
  id: string;
  reference: string;
  packageNameSnapshot: string;
  packagePriceKobo: number;
  packageDiscountKobo: number;
  couponDiscountKobo: number;
  totalKobo: number;
  amountPaidKobo: number;
  amountDueNowKobo: number;
  paymentPlan: BookingPaymentPlan;
  paymentStatus: string;
  preferredDate: string | null;
  occasion: string;
  serviceLocation: string | null;
  notes: string | null;
  status: BookingStatus;
  createdAt: string;
  client: { id: string; firstName: string; lastName: string | null; email: string | null; phone: string | null };
  package: { id: string; name: string; slug: string } | null;
  payments: Array<{ id: string; reference: string; method: string; status: string; amountKobo: number; paidAt: string | null; createdAt: string }>;
}

export const bookingManagementApi = {
  list(input: { search?: string; status?: BookingStatus; page?: number; limit?: number }) {
    const params = new URLSearchParams();
    if (input.search) params.set('search', input.search);
    if (input.status) params.set('status', input.status);
    params.set('page', String(input.page ?? 1));
    params.set('limit', String(input.limit ?? 20));
    return apiRequest<ApiEnvelope<{ items: BookingAdminRecord[]; pagination: { page: number; limit: number; total: number; pages: number } }>>(`/bookings?${params.toString()}`);
  },
  updateStatus(id: string, status: BookingStatus, note?: string) {
    return apiRequest<ApiEnvelope<BookingAdminRecord>>(`/bookings/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, note }) });
  },
};
