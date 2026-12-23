// import { v2 as cloudinary } from 'cloudinary';
// import { extname } from 'node:path';
// import { env } from '../../../config/env.js';

// type CloudinaryResourceType = 'image' | 'raw';

// const RAW_FILE_EXTENSIONS = new Set([
//   '.cr2',
//   '.cr3',
//   '.nef',
//   '.nrw',
//   '.arw',
//   '.srf',
//   '.sr2',
//   '.dng',
//   '.raf',
//   '.orf',
//   '.rw2',
//   '.pef',
//   '.3fr',
//   '.fff',
//   '.iiq',
//   '.kdc',
//   '.mos',
//   '.mrw',
//   '.rwl',
//   '.x3f',
//   '.srw',
// ]);

// function configureCloudinary() {
//   const {
//     CLOUDINARY_CLOUD_NAME,
//     CLOUDINARY_API_KEY,
//     CLOUDINARY_API_SECRET,
//   } = env;

//   if (
//     !CLOUDINARY_CLOUD_NAME ||
//     !CLOUDINARY_API_KEY ||
//     !CLOUDINARY_API_SECRET
//   ) {
//     throw new Error('Cloudinary is not configured.');
//   }

//   cloudinary.config({
//     cloud_name: CLOUDINARY_CLOUD_NAME,
//     api_key: CLOUDINARY_API_KEY,
//     api_secret: CLOUDINARY_API_SECRET,
//     secure: true,
//   });

//   return {
//     cloudName: CLOUDINARY_CLOUD_NAME,
//     apiKey: CLOUDINARY_API_KEY,
//     apiSecret: CLOUDINARY_API_SECRET,
//   };
// }

// function getResourceType(fileName: string): CloudinaryResourceType {
//   const extension = extname(fileName).toLowerCase();

//   return RAW_FILE_EXTENSIONS.has(extension) ? 'raw' : 'image';
// }

// /**
//  * Cloudinary image public IDs should not include extensions.
//  * Cloudinary raw public IDs should include their file extensions.
//  */
// function getCloudinaryPublicId(storageKey: string, fileName: string) {
//   const extension = extname(fileName).toLowerCase();
//   const resourceType = getResourceType(fileName);

//   if (resourceType === 'raw' && !storageKey.toLowerCase().endsWith(extension)) {
//     return `${storageKey}${extension}`;
//   }

//   if (resourceType === 'image' && storageKey.toLowerCase().endsWith(extension)) {
//     return storageKey.slice(0, -extension.length);
//   }

//   return storageKey;
// }

// export function createCloudinaryRawPhotoUploadSignature(input: {
//   storageKey: string;
//   uploadIntentId: string;
//   sessionId: string;
//   bookingId: string;
//   uploadedById: string;
//   originalFileName: string;
// }) {
//   const { cloudName, apiKey, apiSecret } = configureCloudinary();

//   const timestamp = Math.floor(Date.now() / 1000);
//   const resourceType = getResourceType(input.originalFileName);
//   const publicId = getCloudinaryPublicId(
//     input.storageKey,
//     input.originalFileName,
//   );

//   const context = [
//     `upload_intent_id=${input.uploadIntentId}`,
//     `session_id=${input.sessionId}`,
//     `booking_id=${input.bookingId}`,
//     `uploaded_by_id=${input.uploadedById}`,
//   ].join('|');

//   const tags = [
//     'obest-raw-photo',
//     `upload-intent-${input.uploadIntentId}`,
//   ].join(',');

//   const signedParameters = {
//     context,
//     overwrite: false,
//     public_id: publicId,
//     tags,
//     timestamp,
//     type: 'authenticated',
//   };

//   const signature = cloudinary.utils.api_sign_request(
//     signedParameters,
//     apiSecret,
//   );

//   return {
//     uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
//     method: 'POST' as const,
//     cloudName,
//     resourceType,
//     publicId,
//     uploadFields: {
//       api_key: apiKey,
//       timestamp: String(timestamp),
//       signature,
//       public_id: publicId,
//       type: 'authenticated',
//       overwrite: 'false',
//       context,
//       tags,
//     },
//   };
// }

// type CloudinaryResource = {
//   public_id?: string;
//   resource_type?: string;
//   type?: string;
//   bytes?: number;
//   format?: string;
//   width?: number;
//   height?: number;
//   tags?: string[];
//   context?: {
//     custom?: Record<string, string>;
//   };
// };

// /**
//  * Confirms that the uploaded asset exists and belongs to this upload intent.
//  * The browser's upload response is not treated as proof of successful storage.
//  */
// export async function inspectCloudinaryRawPhotoAsset(input: {
//   storageKey: string;
//   uploadIntentId: string;
//   originalFileName: string;
//   expectedSizeBytes: number;
// }) {
//   configureCloudinary();

//   const resourceType = getResourceType(input.originalFileName);
//   const publicId = getCloudinaryPublicId(
//     input.storageKey,
//     input.originalFileName,
//   );

//   const resource = (await cloudinary.api.resource(publicId, {
//     resource_type: resourceType,
//     type: 'authenticated',
//     tags: true,
//     context: true,
//   })) as CloudinaryResource;

//   const expectedTag = `upload-intent-${input.uploadIntentId}`;
//   const actualContext = resource.context?.custom ?? {};

//   if (
//     resource.public_id !== publicId ||
//     resource.resource_type !== resourceType ||
//     resource.type !== 'authenticated'
//   ) {
//     throw new Error('The Cloudinary asset does not match the expected storage configuration.');
//   }

//   if (Number(resource.bytes) !== input.expectedSizeBytes) {
//     throw new Error('The uploaded file size does not match the upload intent.');
//   }

//   if (!resource.tags?.includes(expectedTag)) {
//     throw new Error('The uploaded asset does not belong to this upload intent.');
//   }

//   if (actualContext.upload_intent_id !== input.uploadIntentId) {
//     throw new Error('Cloudinary upload-intent metadata could not be verified.');
//   }

//   return {
//     publicId,
//     resourceType,
//     sizeBytes: Number(resource.bytes),
//     format: resource.format ?? null,
//     width: resource.width ?? null,
//     height: resource.height ?? null,
//   };
// }

// const ORIGINAL_DOWNLOAD_TTL_SECONDS = 10 * 60;

// export function createCloudinaryRawPhotoDownloadUrl(input: {
//   storageKey: string;
//   originalFileName: string;
// }) {
//   configureCloudinary();

//   const extension = extname(input.originalFileName).toLowerCase();

//   if (!extension || extension.length < 2) {
//     throw new Error('Original photograph has no valid file extension.');
//   }

//   const format = extension.slice(1);
//   const resourceType = getResourceType(input.originalFileName);

//   const publicId = getCloudinaryPublicId(
//     input.storageKey,
//     input.originalFileName,
//   );

//   const expiresAt =
//     Math.floor(Date.now() / 1000) +
//     ORIGINAL_DOWNLOAD_TTL_SECONDS;

//   const downloadUrl = cloudinary.utils.private_download_url(
//     publicId,
//     format,
//     {
//       resource_type: resourceType,
//       type: 'authenticated',
//       expires_at: expiresAt,
//       attachment: true,
//     },
//   );

//   return {
//     downloadUrl,
//     expiresAt: new Date(expiresAt * 1000).toISOString(),
//   };
// }


// /**
//  * Creates a signed, authenticated Cloudinary upload for an edited photograph.
//  * The file is uploaded directly from the editor's browser; the API later
//  * verifies its metadata with the Admin API before registering a revision.
//  */
// export function createCloudinaryEditedPhotoUploadSignature(input: {
//   publicId: string;
//   uploadIntentId: string;
//   assignmentId: string;
//   taskItemId: string;
//   uploadedById: string;
//   originalFileName: string;
//   mimeType: string;
//   sizeBytes: number;
// }) {
//   const { cloudName, apiKey, apiSecret } = configureCloudinary();
//   const timestamp = Math.floor(Date.now() / 1000);

//   const context = [
//     `upload_intent_id=${input.uploadIntentId}`,
//     `assignment_id=${input.assignmentId}`,
//     `task_item_id=${input.taskItemId}`,
//     `uploaded_by_id=${input.uploadedById}`,
//     `mime_type=${input.mimeType}`,
//     `expected_size_bytes=${input.sizeBytes}`,
//   ].join('|');

//   const tags = [
//     'obest-edited-photo',
//     `upload-intent-${input.uploadIntentId}`,
//   ].join(',');

//   const signedParameters = {
//     context,
//     overwrite: false,
//     public_id: input.publicId,
//     tags,
//     timestamp,
//     type: 'authenticated',
//   };

//   const signature = cloudinary.utils.api_sign_request(
//     signedParameters,
//     apiSecret,
//   );

//   return {
//     uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
//     method: 'POST' as const,
//     resourceType: 'image' as const,
//     uploadFields: {
//       api_key: apiKey,
//       timestamp: String(timestamp),
//       signature,
//       public_id: input.publicId,
//       type: 'authenticated',
//       overwrite: 'false',
//       context,
//       tags,
//     },
//   };
// }

// /**
//  * Verifies an authenticated edited image against the API-issued upload intent.
//  * The browser's Cloudinary response is deliberately not accepted as proof.
//  */
// export async function inspectCloudinaryEditedPhotoAsset(input: {
//   publicId: string;
//   uploadIntentId: string;
//   assignmentId: string;
//   taskItemId: string;
//   uploadedById: string;
//   originalFileName: string;
//   mimeType: string;
//   expectedSizeBytes: number;
// }) {
//   configureCloudinary();

//   const resource = (await cloudinary.api.resource(input.publicId, {
//     resource_type: 'image',
//     type: 'authenticated',
//     tags: true,
//     context: true,
//   })) as CloudinaryResource;

//   if (
//     resource.public_id !== input.publicId ||
//     resource.resource_type !== 'image' ||
//     resource.type !== 'authenticated'
//   ) {
//     throw new Error('The edited Cloudinary asset is not stored as an authenticated image.');
//   }

//   if (Number(resource.bytes) !== input.expectedSizeBytes) {
//     throw new Error('The edited-photo size does not match the issued upload intent.');
//   }

//   const expectedTag = `upload-intent-${input.uploadIntentId}`;
//   if (!resource.tags?.includes(expectedTag)) {
//     throw new Error('The edited Cloudinary asset does not belong to this upload intent.');
//   }

//   const custom = resource.context?.custom ?? {};
//   const expectedContext: Record<string, string> = {
//     upload_intent_id: input.uploadIntentId,
//     assignment_id: input.assignmentId,
//     task_item_id: input.taskItemId,
//     uploaded_by_id: input.uploadedById,
//     mime_type: input.mimeType,
//     expected_size_bytes: String(input.expectedSizeBytes),
//   };

//   for (const [key, expectedValue] of Object.entries(expectedContext)) {
//     if (custom[key] !== expectedValue) {
//       throw new Error(`The edited Cloudinary asset has invalid ${key} metadata.`);
//     }
//   }

//   return {
//     publicId: input.publicId,
//     resourceType: 'image' as const,
//     sizeBytes: Number(resource.bytes),
//     format: resource.format ?? null,
//     width: resource.width ?? null,
//     height: resource.height ?? null,
//   };
// }
import { v2 as cloudinary } from 'cloudinary';
import { extname } from 'node:path';
import { env } from '../../../config/env.js';

type CloudinaryResourceType = 'image' | 'raw';

const RAW_FILE_EXTENSIONS = new Set([
  '.cr2',
  '.cr3',
  '.nef',
  '.nrw',
  '.arw',
  '.srf',
  '.sr2',
  '.dng',
  '.raf',
  '.orf',
  '.rw2',
  '.pef',
  '.3fr',
  '.fff',
  '.iiq',
  '.kdc',
  '.mos',
  '.mrw',
  '.rwl',
  '.x3f',
  '.srw',
]);

function configureCloudinary() {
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
    throw new Error('Cloudinary is not configured.');
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });

  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    apiSecret: CLOUDINARY_API_SECRET,
  };
}

function getResourceType(fileName: string): CloudinaryResourceType {
  const extension = extname(fileName).toLowerCase();

  return RAW_FILE_EXTENSIONS.has(extension) ? 'raw' : 'image';
}

/**
 * Cloudinary image public IDs should not include extensions.
 * Cloudinary raw public IDs should include their file extensions.
 */
function getCloudinaryPublicId(storageKey: string, fileName: string) {
  const extension = extname(fileName).toLowerCase();
  const resourceType = getResourceType(fileName);

  if (resourceType === 'raw' && !storageKey.toLowerCase().endsWith(extension)) {
    return `${storageKey}${extension}`;
  }

  if (resourceType === 'image' && storageKey.toLowerCase().endsWith(extension)) {
    return storageKey.slice(0, -extension.length);
  }

  return storageKey;
}

export function createCloudinaryRawPhotoUploadSignature(input: {
  storageKey: string;
  uploadIntentId: string;
  sessionId: string;
  bookingId: string;
  uploadedById: string;
  originalFileName: string;
}) {
  const { cloudName, apiKey, apiSecret } = configureCloudinary();

  const timestamp = Math.floor(Date.now() / 1000);
  const resourceType = getResourceType(input.originalFileName);
  const publicId = getCloudinaryPublicId(
    input.storageKey,
    input.originalFileName,
  );

  const context = [
    `upload_intent_id=${input.uploadIntentId}`,
    `session_id=${input.sessionId}`,
    `booking_id=${input.bookingId}`,
    `uploaded_by_id=${input.uploadedById}`,
  ].join('|');

  const tags = [
    'obest-raw-photo',
    `upload-intent-${input.uploadIntentId}`,
  ].join(',');

  const signedParameters = {
    context,
    overwrite: false,
    public_id: publicId,
    tags,
    timestamp,
    type: 'authenticated',
  };

  const signature = cloudinary.utils.api_sign_request(
    signedParameters,
    apiSecret,
  );

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
    method: 'POST' as const,
    cloudName,
    resourceType,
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

type CloudinaryResource = {
  public_id?: string;
  resource_type?: string;
  type?: string;
  bytes?: number;
  format?: string;
  width?: number;
  height?: number;
  tags?: string[];
  context?: {
    custom?: Record<string, string>;
  };
};

/**
 * Confirms that the uploaded asset exists and belongs to this upload intent.
 * The browser's upload response is not treated as proof of successful storage.
 */
export async function inspectCloudinaryRawPhotoAsset(input: {
  storageKey: string;
  uploadIntentId: string;
  originalFileName: string;
  expectedSizeBytes: number;
}) {
  configureCloudinary();

  const resourceType = getResourceType(input.originalFileName);
  const publicId = getCloudinaryPublicId(
    input.storageKey,
    input.originalFileName,
  );

  const resource = (await cloudinary.api.resource(publicId, {
    resource_type: resourceType,
    type: 'authenticated',
    tags: true,
    context: true,
  })) as CloudinaryResource;

  const expectedTag = `upload-intent-${input.uploadIntentId}`;
  const actualContext = resource.context?.custom ?? {};

  if (
    resource.public_id !== publicId ||
    resource.resource_type !== resourceType ||
    resource.type !== 'authenticated'
  ) {
    throw new Error('The Cloudinary asset does not match the expected storage configuration.');
  }

  if (Number(resource.bytes) !== input.expectedSizeBytes) {
    throw new Error('The uploaded file size does not match the upload intent.');
  }

  if (!resource.tags?.includes(expectedTag)) {
    throw new Error('The uploaded asset does not belong to this upload intent.');
  }

  if (actualContext.upload_intent_id !== input.uploadIntentId) {
    throw new Error('Cloudinary upload-intent metadata could not be verified.');
  }

  return {
    publicId,
    resourceType,
    sizeBytes: Number(resource.bytes),
    format: resource.format ?? null,
    width: resource.width ?? null,
    height: resource.height ?? null,
  };
}

const ORIGINAL_DOWNLOAD_TTL_SECONDS = 10 * 60;

export function createCloudinaryRawPhotoDownloadUrl(input: {
  storageKey: string;
  originalFileName: string;
}) {
  configureCloudinary();

  const extension = extname(input.originalFileName).toLowerCase();

  if (!extension || extension.length < 2) {
    throw new Error('Original photograph has no valid file extension.');
  }

  const format = extension.slice(1);
  const resourceType = getResourceType(input.originalFileName);

  const publicId = getCloudinaryPublicId(
    input.storageKey,
    input.originalFileName,
  );

  const expiresAt =
    Math.floor(Date.now() / 1000) +
    ORIGINAL_DOWNLOAD_TTL_SECONDS;

  const downloadUrl = cloudinary.utils.private_download_url(
    publicId,
    format,
    {
      resource_type: resourceType,
      type: 'authenticated',
      expires_at: expiresAt,
      attachment: true,
    },
  );

  return {
    downloadUrl,
    expiresAt: new Date(expiresAt * 1000).toISOString(),
  };
}


/**
 * Creates a signed, authenticated Cloudinary upload for an edited photograph.
 * The file is uploaded directly from the editor's browser; the API later
 * verifies its metadata with the Admin API before registering a revision.
 */
export function createCloudinaryEditedPhotoUploadSignature(input: {
  publicId: string;
  uploadIntentId: string;
  assignmentId: string;
  taskItemId: string;
  uploadedById: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
}) {
  const { cloudName, apiKey, apiSecret } = configureCloudinary();
  const timestamp = Math.floor(Date.now() / 1000);

  const context = [
    `upload_intent_id=${input.uploadIntentId}`,
    `assignment_id=${input.assignmentId}`,
    `task_item_id=${input.taskItemId}`,
    `uploaded_by_id=${input.uploadedById}`,
    `mime_type=${input.mimeType}`,
    `expected_size_bytes=${input.sizeBytes}`,
  ].join('|');

  const tags = [
    'obest-edited-photo',
    `upload-intent-${input.uploadIntentId}`,
  ].join(',');

  const signedParameters = {
    context,
    overwrite: false,
    public_id: input.publicId,
    tags,
    timestamp,
    type: 'authenticated',
  };

  const signature = cloudinary.utils.api_sign_request(
    signedParameters,
    apiSecret,
  );

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    method: 'POST' as const,
    resourceType: 'image' as const,
    uploadFields: {
      api_key: apiKey,
      timestamp: String(timestamp),
      signature,
      public_id: input.publicId,
      type: 'authenticated',
      overwrite: 'false',
      context,
      tags,
    },
  };
}

/**
 * Verifies an authenticated edited image against the API-issued upload intent.
 * The browser's Cloudinary response is deliberately not accepted as proof.
 */
export async function inspectCloudinaryEditedPhotoAsset(input: {
  publicId: string;
  uploadIntentId: string;
  assignmentId: string;
  taskItemId: string;
  uploadedById: string;
  originalFileName: string;
  mimeType: string;
  expectedSizeBytes: number;
}) {
  configureCloudinary();

  const resource = (await cloudinary.api.resource(input.publicId, {
    resource_type: 'image',
    type: 'authenticated',
    tags: true,
    context: true,
  })) as CloudinaryResource;

  if (
    resource.public_id !== input.publicId ||
    resource.resource_type !== 'image' ||
    resource.type !== 'authenticated'
  ) {
    throw new Error('The edited Cloudinary asset is not stored as an authenticated image.');
  }

  if (Number(resource.bytes) !== input.expectedSizeBytes) {
    throw new Error('The edited-photo size does not match the issued upload intent.');
  }

  const expectedTag = `upload-intent-${input.uploadIntentId}`;
  if (!resource.tags?.includes(expectedTag)) {
    throw new Error('The edited Cloudinary asset does not belong to this upload intent.');
  }

  const custom = resource.context?.custom ?? {};
  const expectedContext: Record<string, string> = {
    upload_intent_id: input.uploadIntentId,
    assignment_id: input.assignmentId,
    task_item_id: input.taskItemId,
    uploaded_by_id: input.uploadedById,
    mime_type: input.mimeType,
    expected_size_bytes: String(input.expectedSizeBytes),
  };

  for (const [key, expectedValue] of Object.entries(expectedContext)) {
    if (custom[key] !== expectedValue) {
      throw new Error(`The edited Cloudinary asset has invalid ${key} metadata.`);
    }
  }

  return {
    publicId: input.publicId,
    resourceType: 'image' as const,
    sizeBytes: Number(resource.bytes),
    format: resource.format ?? null,
    width: resource.width ?? null,
    height: resource.height ?? null,
  };
}

const EDITED_PHOTO_REVIEW_URL_TTL_SECONDS = 5 * 60;

/**
 * Returns a short-lived, signed inline-read URL for a private authenticated
 * edited image. Callers must authorise the assignment before invoking this.
 */
export function createCloudinaryEditedPhotoReadUrl(input: {
  storageKey: string;
  originalFileName: string;
}) {
  configureCloudinary();

  const extension = extname(input.originalFileName).toLowerCase();
  const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff']);
  if (!allowedExtensions.has(extension)) {
    throw new Error('The edited photograph has an unsupported file extension.');
  }

  const format = extension.slice(1);
  const publicId = input.storageKey.toLowerCase().endsWith(extension)
    ? input.storageKey.slice(0, -extension.length)
    : input.storageKey;
  const expiresAt = Math.floor(Date.now() / 1000) + EDITED_PHOTO_REVIEW_URL_TTL_SECONDS;

  const readUrl = cloudinary.utils.private_download_url(publicId, format, {
    resource_type: 'image',
    type: 'authenticated',
    expires_at: expiresAt,
    attachment: false,
  });

  return {
    readUrl,
    expiresAt: new Date(expiresAt * 1000).toISOString(),
  };
}

const EDITED_PHOTO_DOWNLOAD_URL_TTL_SECONDS = 5 * 60;

export function createCloudinaryEditedPhotoDownloadUrl(input: {
  storageKey: string;
  originalFileName: string;
}) {
  configureCloudinary();

  const extension = extname(input.originalFileName).toLowerCase();
  const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff']);
  if (!allowedExtensions.has(extension)) {
    throw new Error('The final photograph has an unsupported file extension.');
  }

  const format = extension.slice(1);
  const publicId = input.storageKey.toLowerCase().endsWith(extension)
    ? input.storageKey.slice(0, -extension.length)
    : input.storageKey;
  const expiresAt = Math.floor(Date.now() / 1000) + EDITED_PHOTO_DOWNLOAD_URL_TTL_SECONDS;

  const downloadUrl = cloudinary.utils.private_download_url(publicId, format, {
    resource_type: 'image',
    type: 'authenticated',
    expires_at: expiresAt,
    attachment: true,
  });

  return {
    downloadUrl,
    expiresAt: new Date(expiresAt * 1000).toISOString(),
  };
}
