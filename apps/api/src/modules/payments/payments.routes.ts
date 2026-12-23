import { Router } from 'express';
import { paystackWebhookController } from '../public/public.controller.js';

export const paymentsRoutes = Router();
paymentsRoutes.post('/paystack/webhook', paystackWebhookController);
