import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

dotenv.config({
  path: fileURLToPath(new URL('../../.env', import.meta.url)),
});

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  DATABASE_URL: z.string().trim().min(1).refine(
    (value) =>
      value.startsWith('postgresql://') ||
      value.startsWith('postgres://'),
    'DATABASE_URL must start with postgresql:// or postgres://.',
  ),

  API_PORT: z.coerce.number().int().min(1).max(65535).default(6001),
  API_PREFIX: z.string().trim().min(1).default('api/v1'),

  WEB_ORIGIN: z.string().default('http://localhost:51734').transform((value) =>
    value.split(',').map((origin) => origin.trim()).filter(Boolean),
  ),

  STUDIO_NAME: z.string().trim().min(1).default('Obest Photo Studio'),
  STUDIO_TAGLINE: z.string().trim().min(1).default('Photography that keeps your stories close.'),

  STUDIO_DEMO_MODE: z.enum(['true', 'false']).default('true').transform(
    (value) => value === 'true',
  ),

  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  OWNER_SETUP_SECRET: z.string().min(32).optional(),

  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(300).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(14),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),

  CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
  CLOUDINARY_API_KEY: z.string().trim().optional(),
  CLOUDINARY_API_SECRET: z.string().trim().optional(),

  PAYSTACK_SECRET_KEY: z.string().trim().optional(),
  PAYSTACK_WEBHOOK_SECRET: z.string().trim().optional(),

  PUBLIC_WEB_URL: z.string().url().default('http://localhost:51734'),
});

const parsedEnvironment = environmentSchema.safeParse(process.env);

if (!parsedEnvironment.success) {
  console.error(
    '[ENVIRONMENT_CONFIGURATION_ERROR]',
    parsedEnvironment.error.flatten().fieldErrors,
  );

  throw new Error(
    'Invalid API environment configuration. Review apps/api/.env.',
  );
}

export const env = parsedEnvironment.data;

// Cloudinary configuration diagnostic
console.log('[CLOUDINARY CONFIGURATION]', {
  cloudName: Boolean(env.CLOUDINARY_CLOUD_NAME),
  apiKey: Boolean(env.CLOUDINARY_API_KEY),
  apiSecret: Boolean(env.CLOUDINARY_API_SECRET),
});

// Paystack configuration diagnostic
console.log('[PAYSTACK CONFIGURATION]', {
  secretKeyLoaded: Boolean(env.PAYSTACK_SECRET_KEY),

  keyMode: env.PAYSTACK_SECRET_KEY?.startsWith('sk_test_')
    ? 'TEST'
    : env.PAYSTACK_SECRET_KEY?.startsWith('sk_live_')
      ? 'LIVE'
      : 'MISSING OR INVALID PREFIX',

  webhookSecretLoaded: Boolean(env.PAYSTACK_WEBHOOK_SECRET),
});