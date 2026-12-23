import { z } from 'zod';

export const cloudinarySignatureSchema = z.object({
 assetType: z.enum([
  'PROFILE',
  'PORTFOLIO',
  'SITE_CONTENT',
  'SERVICE_CATEGORY',
  'PACKAGE_IMAGE',
  'RAW_PHOTO',
  'EDITED_PHOTO',
]),
});