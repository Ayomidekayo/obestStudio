import type { AuthenticatedUser } from '../common/auth/auth.types.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuthenticatedUser after verifying the signed access cookie. */
      auth?: AuthenticatedUser;
    }
  }
}

export {};
