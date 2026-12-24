import { v2 as cloudinary } from 'cloudinary';
import { extname } from 'node:path';
import { env } from '../../../config/env.js';

const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

type CloudinaryResource = {
  public_id?: string;
  resource_type?: string;
  type?: string;
  bytes?: number;
  format?: string;
  tags?: string[];
  context?: { custom?: Record<string, string> };
};

function configureCloudinary() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error('Private receipt storage is not configured.');
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
  return { cloudName: CLOUDINARY_CLOUD_NAME, apiKey: CLOUDINARY_API_KEY, apiSecret: CLOUDINARY_API_SECRET };
}

export function validateReceiptFile(input: { fileName: string; mimeType: string; sizeBytes: number }) {
  const ext = extname(input.fileName).toLowerCase();
  if (!input.fileName.trim() || input.fileName.length > 220) throw new Error('Enter a valid receipt file name.');
  const extensionMatches = input.mimeType === 'image/jpeg' ? (ext === '.jpg' || ext === '.jpeg') : ALLOWED[input.mimeType] === ext;
  if (!ALLOWED[input.mimeType] || !extensionMatches) {
    throw new Error('Upload a JPG, PNG, WebP or PDF receipt.');
  }
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes < 1 || input.sizeBytes > MAX_RECEIPT_BYTES) {
    throw new Error('Receipt files must be smaller than 8 MB.');
  }
}

function receiptPublicId(storageKey: string, fileName: string) {
  return `${storageKey}${extname(fileName).toLowerCase()}`;
}

export function createCloudinaryReceiptUploadSignature(input: {
  storageKey: string;
  receiptId: string;
  paymentId: string;
  bookingId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}) {
  const { cloudName, apiKey, apiSecret } = configureCloudinary();
  validateReceiptFile({ fileName: input.fileName, mimeType: input.mimeType, sizeBytes: input.sizeBytes });
  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = receiptPublicId(input.storageKey, input.fileName);
  const context = [
    `payment_receipt_id=${input.receiptId}`,
    `payment_id=${input.paymentId}`,
    `booking_id=${input.bookingId}`,
    `mime_type=${input.mimeType}`,
    `expected_size_bytes=${input.sizeBytes}`,
  ].join('|');
  const tags = `obest-payment-receipt,receipt-${input.receiptId}`;
  const signed = { context, overwrite: false, public_id: publicId, tags, timestamp, type: 'authenticated' };
  const signature = cloudinary.utils.api_sign_request(signed, apiSecret);
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/raw/upload`,
    method: 'POST' as const,
    resourceType: 'raw' as const,
    publicId,
    uploadFields: {
      api_key: apiKey,
      timestamp: String(timestamp),
      signature,
      public_id: publicId,
      type: 'authenticated',
      overwrite: 'false',
      context,
      tags,
    },
  };
}

export async function verifyCloudinaryReceiptUpload(input: {
  storageKey: string;
  receiptId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}) {
  configureCloudinary();
  validateReceiptFile({ fileName: input.fileName, mimeType: input.mimeType, sizeBytes: input.sizeBytes });
  const publicId = receiptPublicId(input.storageKey, input.fileName);
  const resource = await cloudinary.api.resource(publicId, {
    resource_type: 'raw', type: 'authenticated', tags: true, context: true,
  }) as CloudinaryResource;
  const context = resource.context?.custom ?? {};
  if (resource.public_id !== publicId || resource.resource_type !== 'raw' || resource.type !== 'authenticated') {
    throw new Error('The uploaded receipt is not stored as a private authenticated file.');
  }
  const extension = extname(input.fileName).toLowerCase().slice(1);
  const actualFormat = (resource.format ?? '').toLowerCase();
  const formatMatches = input.mimeType === 'image/jpeg'
    ? (actualFormat === 'jpg' || actualFormat === 'jpeg')
    : actualFormat === extension;
  if (Number(resource.bytes) !== input.sizeBytes || !resource.tags?.includes(`receipt-${input.receiptId}`) || !formatMatches) {
    throw new Error('The uploaded receipt could not be verified. Please upload it again.');
  }
  if (context.payment_receipt_id !== input.receiptId || context.mime_type !== input.mimeType || Number(context.expected_size_bytes) !== input.sizeBytes) {
    throw new Error('The uploaded receipt metadata does not match this request.');
  }
  return { publicId, sizeBytes: Number(resource.bytes) };
}

export function createCloudinaryReceiptDownloadUrl(input: { storageKey: string; fileName: string }) {
  configureCloudinary();
  const format = extname(input.fileName).toLowerCase().slice(1);
  if (!format) throw new Error('The receipt has no supported file extension.');
  const publicId = receiptPublicId(input.storageKey, input.fileName);
  const expiresAt = Math.floor(Date.now() / 1000) + 5 * 60;
  const downloadUrl = cloudinary.utils.private_download_url(publicId, format, {
    resource_type: 'raw', type: 'authenticated', expires_at: expiresAt, attachment: false,
  });
  return { downloadUrl, expiresAt: new Date(expiresAt * 1000).toISOString() };
}
