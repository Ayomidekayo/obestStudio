import type { RequestHandler } from 'express';
import { prisma } from '../database/prisma.js';

export const healthController: RequestHandler = async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({ success: true, data: { status: 'ok', database: 'connected', service: 'obest-photo-studio-api' } });
  } catch {
    return res.status(503).json({ success: false, data: { status: 'degraded', database: 'unavailable' } });
  }
};
