
import { v2 as cloudinary } from 'cloudinary';
import sharp from 'sharp';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { env } from '../../../config/env.js';

const PREVIEW_WIDTH = 1600;
const PREVIEW_HEIGHT = 1600;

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
}

function watermarkSvg() {
  return Buffer.from(`
    <svg width="1200" height="800" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(600 400) rotate(-24)">
        <text x="0" y="0"
          text-anchor="middle"
          dominant-baseline="middle"
          font-family="Arial, Helvetica, sans-serif"
          font-size="78"
          font-weight="700"
          letter-spacing="7"
          fill="#ffffff"
          fill-opacity="0.34"
          stroke="#183c42"
          stroke-opacity="0.22"
          stroke-width="2">
          OBEST PHOTO STUDIO
        </text>
      </g>
    </svg>
  `);
}

/**
 * Generates a separate authenticated, watermarked WebP preview.
 *
 * originalStorageKey: Cloudinary original public_id.
 * previewStorageKey: Cloudinary preview public_id.
 *
 * The original is never overwritten.
 */
export async function createWatermarkedPreview(input: {
  originalStorageKey: string;
  previewStorageKey: string;
  assetId: string;
}) {
  configureCloudinary();

  // Generate a signed URL for the authenticated original.
  const originalUrl = cloudinary.url(input.originalStorageKey, {
    secure: true,
    resource_type: 'image',
    type: 'authenticated',
    sign_url: true,
  });

  const response = await fetch(originalUrl, {
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok || !response.body) {
    throw new Error(
      `Unable to retrieve authenticated original from Cloudinary (${response.status}).`,
    );
  }

  const sourceStream = Readable.fromWeb(
    response.body as import('node:stream/web').ReadableStream<Uint8Array>,
  );

  const imagePipeline = sharp({
    limitInputPixels: 100_000_000,
  })
    .rotate()
    .resize({
      width: PREVIEW_WIDTH,
      height: PREVIEW_HEIGHT,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .composite([
      {
        input: watermarkSvg(),
        gravity: 'center',
      },
    ])
    .webp({
      quality: 58,
      effort: 4,
    });

  // Upload to a DIFFERENT Cloudinary public ID.
  // Both the original and preview remain authenticated.
  const uploadOptions = {
    public_id: input.previewStorageKey,
    resource_type: 'image' as const,
    type: 'authenticated' as const,
    overwrite: true,
    invalidate: true,
    tags: [
      'obest-photo-proof',
      input.assetId,
    ],
  };

  await new Promise<void>((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      uploadOptions,
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }

        if (!result?.public_id) {
          reject(
            new Error('Cloudinary did not confirm preview storage.'),
          );
          return;
        }

        resolve();
      },
    );

    pipeline(
      sourceStream,
      imagePipeline,
      uploadStream,
    ).catch(reject);
  });
}

/**
 * Generates a signed URL for displaying a watermarked preview.
 * Never return the original asset URL to a customer.
 */
export function createPreviewReadUrl(previewPublicId: string) {
  configureCloudinary();

  return cloudinary.url(previewPublicId, {
    secure: true,
    resource_type: 'image',
    type: 'authenticated',
    format: 'webp',
    sign_url: true,
  });
}
