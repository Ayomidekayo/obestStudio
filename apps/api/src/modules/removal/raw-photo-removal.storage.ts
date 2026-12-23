import { v2 as cloudinary } from 'cloudinary';
// Load the existing raw-photo storage module so its Cloudinary configuration
// is initialized on the same SDK singleton before deletion is attempted.


function ensureCloudinaryConfigured() {
  let config = cloudinary.config();

  if ((!config.cloud_name || !config.api_key || !config.api_secret) && process.env.CLOUDINARY_URL) {
    const parsed = new URL(process.env.CLOUDINARY_URL);
    cloudinary.config({
      cloud_name: parsed.hostname,
      api_key: parsed.username,
      api_secret: parsed.password,
      secure: true,
    });
    config = cloudinary.config();
  }

  if (!config.cloud_name || !config.api_key || !config.api_secret) {
    throw new Error(
      'Cloudinary deletion is not configured. Reuse the same Cloudinary credentials as raw-photos.storage.ts.',
    );
  }
}

/**
 * Deletes one authenticated private Cloudinary object by its stored public ID.
 * Original camera files may be stored as image or raw resources, so the
 * original deletion tries both resource types. Watermarked previews are image.
 */
export async function deleteAuthenticatedCloudinaryPhoto(
  publicId: string,
  resourceType: 'image' | 'raw' | 'auto' = 'auto',
) {
  if (!publicId?.trim()) return;
  ensureCloudinaryConfigured();

  const resourceTypes: Array<'image' | 'raw'> = resourceType === 'auto'
    ? ['image', 'raw']
    : [resourceType];

  for (const currentType of resourceTypes) {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: currentType,
      type: 'authenticated',
      invalidate: true,
    });

    if (result.result === 'ok' || result.result === 'not found') {
      if (result.result === 'ok') return;
      continue;
    }

    throw new Error(
      `Cloudinary could not delete the authenticated ${currentType} asset (${String(result.result ?? 'unknown result')}).`,
    );
  }
}
