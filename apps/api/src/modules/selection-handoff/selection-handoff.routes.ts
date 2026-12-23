import { Router } from 'express';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';
import { requirePermission } from '../../common/middleware/require-permission.middleware.js';
import {
  approveEditingPhotoController,
  getEditingReviewAssignmentController,
  listEditingReviewQueueController,
  requestEditingPhotoRevisionController,
} from './editing-review.controller.js';
import {
  completeMyEditedPhotoUploadController,
  createEditingAssignmentFromSelectionsController,
  createMyEditedPhotoUploadIntentController,
  createMyEditingOriginalDownloadController,
  getMyEditingAssignmentController,
  listBookingPhotoSelectionsController,
  listEligiblePhotoEditorsController,
  listMyEditingAssignmentsController,
  startMyEditingAssignmentController,
  submitMyEditingAssignmentController,
} from './selection-handoff.controller.js';

export const selectionHandoffRoutes = Router();

// All selection-handoff endpoints require an authenticated staff account.
selectionHandoffRoutes.use(requireAuthenticatedUser);

// Secretary: inspect customer selections and assign selected photographs.
selectionHandoffRoutes.get(
  '/bookings/:bookingId/selections',
  requirePermission('photos.assign.read'),
  listBookingPhotoSelectionsController,
);

selectionHandoffRoutes.get(
  '/eligible-editors',
  requirePermission('photos.assign.manage'),
  listEligiblePhotoEditorsController,
);

selectionHandoffRoutes.post(
  '/selection-editing-assignments',
  requirePermission('photos.assign.manage'),
  createEditingAssignmentFromSelectionsController,
);

// Editor: /mine is registered before the parameterised assignment route.
selectionHandoffRoutes.get(
  '/editing-assignments/mine',
  requirePermission('photos.edit.read'),
  listMyEditingAssignmentsController,
);

selectionHandoffRoutes.post(
  '/editing-assignments/:assignmentId/start',
  requirePermission('photos.edit.read'),
  startMyEditingAssignmentController,
);

selectionHandoffRoutes.get(
  '/editing-assignments/:assignmentId/items/:taskItemId/original-download',
  requirePermission('photos.edit.read'),
  createMyEditingOriginalDownloadController,
);

selectionHandoffRoutes.post(
  '/editing-assignments/:assignmentId/items/:taskItemId/upload-intents',
  requirePermission('photos.edit.upload'),
  createMyEditedPhotoUploadIntentController,
);

selectionHandoffRoutes.post(
  '/editing-assignments/:assignmentId/items/:taskItemId/complete',
  requirePermission('photos.edit.upload'),
  completeMyEditedPhotoUploadController,
);

selectionHandoffRoutes.post(
  '/editing-assignments/:assignmentId/submit',
  requirePermission('photos.edit.upload'),
  submitMyEditingAssignmentController,
);


// Secretary / authorised reviewer: inspect submitted edits and review photographs individually.
selectionHandoffRoutes.get(
  '/editing-reviews/queue',
  requirePermission('photos.approve'),
  listEditingReviewQueueController,
);

selectionHandoffRoutes.get(
  '/editing-reviews/:assignmentId',
  requirePermission('photos.approve'),
  getEditingReviewAssignmentController,
);

selectionHandoffRoutes.post(
  '/editing-reviews/:assignmentId/items/:taskItemId/approve',
  requirePermission('photos.approve'),
  approveEditingPhotoController,
);

selectionHandoffRoutes.post(
  '/editing-reviews/:assignmentId/items/:taskItemId/request-revision',
  requirePermission('photos.approve'),
  requestEditingPhotoRevisionController,
);

// Generic detail route comes last so nested editor routes are not shadowed.
selectionHandoffRoutes.get(
  '/editing-assignments/:assignmentId',
  requirePermission('photos.edit.read'),
  getMyEditingAssignmentController,
);
