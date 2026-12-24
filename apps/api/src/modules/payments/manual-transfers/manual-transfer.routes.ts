import { Router } from 'express';
import { requireAuthenticatedUser } from '../../../common/middleware/require-auth.middleware.js';
import { requirePermission } from '../../../common/middleware/require-permission.middleware.js';
import {
  completePublicReceiptUploadController,
  createPublicReceiptUploadIntentController,
  getManualTransferReceiptFileController,
  getPublicManualTransferDetailsController,
  getPublicManualTransferSettingsController,
  getStaffManualTransferSettingsController,
  listManualTransferReceiptsController,
  reviewManualTransferReceiptController,
  updateStaffManualTransferSettingsController,
} from './manual-transfer.controller.js';

export const publicManualTransferRoutes = Router();
publicManualTransferRoutes.get('/settings', getPublicManualTransferSettingsController);
publicManualTransferRoutes.get('/:token', getPublicManualTransferDetailsController);
publicManualTransferRoutes.post('/:token/receipts/intents', createPublicReceiptUploadIntentController);
publicManualTransferRoutes.post('/:token/receipts/:receiptId/complete', completePublicReceiptUploadController);

export const staffManualTransferRoutes = Router();
staffManualTransferRoutes.use(requireAuthenticatedUser);
staffManualTransferRoutes.get('/receipts', requirePermission('payments.read'), listManualTransferReceiptsController);
staffManualTransferRoutes.get('/receipts/:receiptId/file', requirePermission('payments.read'), getManualTransferReceiptFileController);
staffManualTransferRoutes.post('/receipts/:receiptId/decision', requirePermission('payments.verify_manual'), reviewManualTransferReceiptController);
staffManualTransferRoutes.get('/settings', requirePermission('payments.read'), getStaffManualTransferSettingsController);
staffManualTransferRoutes.put('/settings', requirePermission('settings.manage'), updateStaffManualTransferSettingsController);
