import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export interface ManualTransferSettings {
  enabled: boolean;
  bankName: string | null;
  accountName: string | null;
  accountNumber: string | null;
  instructions: string | null;
}

export interface PublicManualTransferDetails {
  bookingReference: string;
  paymentReference: string;
  amountKobo: number;
  currency: string;
  paymentStatus: string;
  bankTransfer: ManualTransferSettings;
  latestReceipt: { id: string; status: string; rejectionReason: string | null; createdAt: string } | null;
  canUploadReceipt: boolean;
}

export interface ReceiptUploadIntent {
  receiptId: string;
  uploadUrl: string;
  method: 'POST';
  resourceType: 'raw';
  publicId: string;
  uploadFields: Record<string, string>;
}

export interface ManualTransferReceipt {
  id: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  transferReference: string | null;
  transferDate: string | null;
  transferAmountKobo: number | null;
  customerNote: string | null;
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  payment: {
    id: string;
    reference: string;
    amountKobo: number;
    currency: string;
    status: string;
    booking: {
      id: string;
      reference: string;
      totalKobo: number;
      amountPaidKobo: number;
      client: { firstName: string; lastName: string | null; email: string | null; phone: string | null };
    };
  };
  reviewedBy: { id: string; firstName: string; lastName: string } | null;
}

export const manualTransfersApi = {
  publicSettings() {
    return apiRequest<ApiEnvelope<ManualTransferSettings>>('/public/manual-transfers/settings', {}, false);
  },
  publicDetails(token: string) {
    return apiRequest<ApiEnvelope<PublicManualTransferDetails>>(`/public/manual-transfers/${encodeURIComponent(token)}`, {}, false);
  },
  createUploadIntent(token: string, input: { fileName: string; mimeType: string; sizeBytes: number }) {
    return apiRequest<ApiEnvelope<ReceiptUploadIntent>>(`/public/manual-transfers/${encodeURIComponent(token)}/receipts/intents`, {
      method: 'POST', body: JSON.stringify(input),
    }, false);
  },
  completeUpload(token: string, receiptId: string, input: { transferReference?: string; transferDate?: string; transferAmountKobo: number; customerNote?: string }) {
    return apiRequest<ApiEnvelope<{ submitted: boolean; status: string; message: string }>>(`/public/manual-transfers/${encodeURIComponent(token)}/receipts/${encodeURIComponent(receiptId)}/complete`, {
      method: 'POST', body: JSON.stringify(input),
    }, false);
  },
  listReceipts(status = 'SUBMITTED') {
    return apiRequest<ApiEnvelope<ManualTransferReceipt[]>>(`/payments/manual-transfers/receipts?status=${encodeURIComponent(status)}`);
  },
  receiptFile(receiptId: string) {
    return apiRequest<ApiEnvelope<{ downloadUrl: string; expiresAt: string }>>(`/payments/manual-transfers/receipts/${encodeURIComponent(receiptId)}/file`);
  },
  review(receiptId: string, input: { decision: 'APPROVE' } | { decision: 'REJECT'; rejectionReason: string }) {
    return apiRequest<ApiEnvelope<{ status: string; paymentStatus?: string; amountPaidKobo?: number }>>(`/payments/manual-transfers/receipts/${encodeURIComponent(receiptId)}/decision`, {
      method: 'POST', body: JSON.stringify(input),
    });
  },
  staffSettings() {
    return apiRequest<ApiEnvelope<{
      id: string; bankName: string; accountName: string; accountNumber: string;
      instructions: string | null; enabled: boolean; updatedAt: string | null;
    }>>('/payments/manual-transfers/settings');
  },
  updateSettings(input: { bankName: string; accountName: string; accountNumber: string; instructions?: string | null; enabled: boolean }) {
    return apiRequest<ApiEnvelope<{ id: string; bankName: string; accountName: string; accountNumber: string; instructions: string | null; enabled: boolean; updatedAt: string }>>('/payments/manual-transfers/settings', {
      method: 'PUT', body: JSON.stringify(input),
    });
  },
};

export async function uploadReceiptToCloudinary(intent: ReceiptUploadIntent, file: File) {
  const body = new FormData();
  for (const [key, value] of Object.entries(intent.uploadFields)) body.append(key, value);
  body.append('file', file);
  const response = await fetch(intent.uploadUrl, { method: intent.method, body });
  const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
  if (!response.ok) throw new Error(payload?.error?.message ?? 'The receipt could not be uploaded. Please try again.');
}
