import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export type StudioAssetType =
  | 'PROFILE'
  | 'PORTFOLIO'
  | 'SITE_CONTENT'
  | 'SERVICE_CATEGORY'
  | 'PACKAGE_IMAGE'
  | 'RAW_PHOTO'
  | 'EDITED_PHOTO';
  
interface CloudinarySignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  deliveryType: 'upload' | 'authenticated';
  signature: string;
  uploadUrl: string;
}

interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
  resource_type: string;
  format: string;
  bytes: number;
  width?: number;
  height?: number;
}

export async function uploadStudioImage(file: File, assetType: StudioAssetType): Promise<CloudinaryUploadResult> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) throw new Error('Choose a JPG, PNG or WEBP image.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Images must be 20 MB or smaller.');

  const signatureResponse = await apiRequest<ApiEnvelope<CloudinarySignature>>('/media/cloudinary/signature', {
    method: 'POST', body: JSON.stringify({ assetType }),
  });
  const signature = signatureResponse.data;
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', signature.apiKey);
  formData.append('timestamp', String(signature.timestamp));
  formData.append('folder', signature.folder);
  formData.append('type', signature.deliveryType);
  formData.append('signature', signature.signature);

  const response = await fetch(signature.uploadUrl, { method: 'POST', body: formData });
  const result = await response.json() as CloudinaryUploadResult & { error?: { message?: string } };
  if (!response.ok) throw new Error(result.error?.message ?? 'Cloudinary could not upload this image.');
  return result;
}
