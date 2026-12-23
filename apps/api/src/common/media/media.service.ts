// import { v2 as cloudinary } from 'cloudinary';
// import { AppError } from '../../common/errors/app-error.js';
// import { env } from '../../config/env.js';

// const uploadFolders = {
//   PROFILE: 'staff/profile',
//   PORTFOLIO: 'website/portfolio',
//   SITE_CONTENT: 'website/content',
//   RAW_PHOTO: 'sessions/raw',
//   EDITED_PHOTO: 'sessions/edited',
// } as const;

// type AssetType = keyof typeof uploadFolders;

// export function createCloudinaryUploadSignature(assetType: AssetType) {
//   const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env;
//   if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
//     throw new AppError('Cloudinary is not configured yet. Add the Cloudinary credentials to apps/api/.env.', 503);
//   }

//   const timestamp = Math.floor(Date.now() / 1000);
//   const folder = `obest-photo-studio/${uploadFolders[assetType]}`;
//   // Profile, portfolio and public site-content images use public delivery. Source photos
//   // and edited deliverables use authenticated delivery so copied URLs do not expose client files.
//   const deliveryType = assetType === 'RAW_PHOTO' || assetType === 'EDITED_PHOTO'
//     ? 'authenticated'
//     : 'upload';
//   // Only server-owned parameters are signed. Do not sign arbitrary client parameters.
//   const parametersToSign = { folder, timestamp, type: deliveryType };
//   const signature = cloudinary.utils.api_sign_request(parametersToSign, CLOUDINARY_API_SECRET);

//   return {
//     cloudName: CLOUDINARY_CLOUD_NAME,
//     apiKey: CLOUDINARY_API_KEY,
//     timestamp,
//     folder,
//     deliveryType,
//     signature,
//     uploadUrl: `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
//   };
// }
import { v2 as cloudinary } from 'cloudinary';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import type { StudioAssetType } from '../../modules/media/media.schema.ts';


const uploadFolders = {
  PROFILE: 'staff/profile',
  PORTFOLIO: 'website/portfolio',
  SITE_CONTENT: 'website/content',
  SERVICE_CATEGORY: 'website/categories',
  PACKAGE_IMAGE: 'website/packages',
  RAW_PHOTO: 'sessions/raw',
  EDITED_PHOTO: 'sessions/edited',
} satisfies Record<StudioAssetType, string>;

export function createCloudinaryUploadSignature(
  assetType: StudioAssetType,
) {
  const {
    CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET,
  } = env;

  if (
    !CLOUDINARY_CLOUD_NAME ||
    !CLOUDINARY_API_KEY ||
    !CLOUDINARY_API_SECRET
  ) {
    throw new AppError(
      'Cloudinary is not configured yet. Add the Cloudinary credentials to apps/api/.env.',
      503,
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);

  const folder = `obest-photo-studio/${uploadFolders[assetType]}`;

  const deliveryType =
    assetType === 'RAW_PHOTO' || assetType === 'EDITED_PHOTO'
      ? 'authenticated'
      : 'upload';

  const parametersToSign = {
    folder,
    timestamp,
    type: deliveryType,
  };

  const signature = cloudinary.utils.api_sign_request(
    parametersToSign,
    CLOUDINARY_API_SECRET,
  );

  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    timestamp,
    folder,
    deliveryType,
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
  };
}