import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

export const errorMiddleware: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.details === undefined ? {} : { errors: error.details }),
    });
  }
  console.error('[API_ERROR]', error);
  return res.status(500).json({ success: false, message: 'An unexpected server error occurred.' });
};
