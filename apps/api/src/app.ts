
import express, { type RequestHandler } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { createRequire } from 'node:module';

import { env } from './config/env.js';

import { errorMiddleware } from './common/middleware/error.middleware.js';
import { notFoundMiddleware } from './common/middleware/not-found.middleware.js';

import { healthRoutes } from './health/health.routes.js';
import { publicRoutes } from './modules/public/public.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { siteSettingsRoutes } from './modules/site-settings/site-settings.routes.js';

import { usersRoutes } from './modules/users/users.routes.js';
import { rolesRoutes } from './modules/roles/roles.routes.js';
import { chatRoutes } from './modules/chat/chat.routes.js';
import { siteContentRoutes } from './modules/site-content/site-content.routes.js';

import { catalogRoutes } from './modules/catalog/catalog.routes.js';
import { bookingsRoutes } from './modules/bookings/bookings.routes.js';
import { paymentsRoutes } from './modules/payments/payments.routes.js';

import { mediaRoutes } from './modules/media/media.routes.js';
import { photographyRoutes } from './modules/photography/photography.routes.js';
import { rawPhotoRoutes } from './modules/photography/raw-photos/raw-photos.routes.js';

import {
  publicClientGalleryRoutes,
  staffClientGalleryRoutes,
} from './modules/client-gallery/client-gallery.routes.js';

import { selectionHandoffRoutes } from './modules/selection-handoff/selection-handoff.routes.js';
import { rawPhotoRemovalRoutes } from './modules/removal/raw-photo-removal.routes.js';

import {
  publicPhotoDeliveryRoutes,
  staffPhotoDeliveryRoutes,
} from './modules/photography/photo-delivery/photo-delivery.routes.js';

import {
  publicManualTransferRoutes,
  staffManualTransferRoutes,
} from './modules/payments/manual-transfers/manual-transfer.routes.js';

const require = createRequire(import.meta.url);
const helmetMiddleware = require('helmet') as () => RequestHandler;

/**
 * Create and configure the Express application.
 */
export function createApp() {
  const app = express();

  const apiPrefix = `/${env.API_PREFIX.replace(/^\/+|\/+$/g, '')}`;

  app.disable('x-powered-by');

  app.set(
    'trust proxy',
    env.NODE_ENV === 'production' ? 1 : false,
  );

  // Security
  app.use(helmetMiddleware());

  // CORS
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.WEB_ORIGIN.includes(origin)) {
          return callback(null, true);
        }

        return callback(new Error('Origin is not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  // Cookies
  app.use(cookieParser());

  // JSON body parser and Paystack webhook raw body
  app.use(
    express.json({
      limit: '2mb',
      verify(req, _res, buffer) {
        const requestPath = (req.url ?? '').split('?')[0] ?? '';

        if (
          requestPath.replace(/\/+$/, '') ===
          `${apiPrefix}/payments/paystack/webhook`
        ) {
          (req as typeof req & { rawBody?: Buffer }).rawBody =
            Buffer.from(buffer);
        }
      },
    }),
  );

  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // API health
  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      message: 'Obest Photo Studio API is running.',
      health: `${apiPrefix}/health`,
    });
  });

  // Core routes
  app.use(apiPrefix, healthRoutes);
  app.use(`${apiPrefix}/auth`, authRoutes);
  app.use(`${apiPrefix}/public`, publicRoutes);
  app.use(`${apiPrefix}/site-settings`, siteSettingsRoutes);
  app.use(`${apiPrefix}/media`, mediaRoutes);
  app.use(`${apiPrefix}/users`, usersRoutes);
  app.use(`${apiPrefix}/roles`, rolesRoutes);
  app.use(`${apiPrefix}/chat`, chatRoutes);
  app.use(`${apiPrefix}/content`, siteContentRoutes);

  // Business modules
  app.use(`${apiPrefix}/catalog`, catalogRoutes);
  app.use(`${apiPrefix}/bookings`, bookingsRoutes);
  app.use(`${apiPrefix}/payments`, paymentsRoutes);

  // Photography management and scheduling
  app.use(`${apiPrefix}/photography`, photographyRoutes);

  // Original photograph uploads and management
  app.use(`${apiPrefix}/photography`, rawPhotoRoutes);

  // Staff customer-gallery management
  app.use(`${apiPrefix}/photography`, staffClientGalleryRoutes);

  // Public customer selection gallery
  app.use(`${apiPrefix}/client-galleries`, publicClientGalleryRoutes);

  // Selection handoff
  app.use(`${apiPrefix}/photography`, selectionHandoffRoutes);

  // Raw photo removal
  app.use(`${apiPrefix}/photography`, rawPhotoRemovalRoutes);

  // Photo delivery
  app.use(`${apiPrefix}/photography`, staffPhotoDeliveryRoutes);
  app.use(`${apiPrefix}/photo-deliveries`, publicPhotoDeliveryRoutes);

  // Manual transfer payments
  app.use(`${apiPrefix}/public/manual-transfers`, publicManualTransferRoutes);
  app.use(`${apiPrefix}/payments/manual-transfers`, staffManualTransferRoutes);

  // Error handling (must remain last)
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

// Create the Express application instance.
const app = createApp();

// Default export for Vercel deployment.
export default app;
