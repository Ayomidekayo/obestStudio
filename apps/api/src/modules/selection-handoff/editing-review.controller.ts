import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../common/errors/app-error.ts';
import {
  approveEditingPhoto,
  getEditingReviewAssignment,
  listEditingReviewQueue,
  requestEditingPhotoRevision,
} from './editing-review.service.js';

function actorId(req: Request) {
  const id = req.auth?.userId;
  if (!id) throw new AppError('Authentication is required.', 401);
  return id;
}

function requiredUuid(value: unknown, label: string) {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw new AppError(`Invalid ${label}.`, 400);
  }
  return value;
}

function optionalNotes(value: unknown) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || value.trim().length > 3000) {
    throw new AppError('Review notes must be 3,000 characters or fewer.', 400);
  }
  return value.trim() || undefined;
}

export async function listEditingReviewQueueController(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await listEditingReviewQueue();
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({ success: true, message: 'Editing review queue retrieved.', data });
  } catch (error) {
    return next(error);
  }
}

export async function getEditingReviewAssignmentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const assignmentId = requiredUuid(req.params.assignmentId, 'assignment ID');
    const data = await getEditingReviewAssignment(assignmentId);
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({ success: true, message: 'Editing assignment prepared for review.', data });
  } catch (error) {
    return next(error);
  }
}

export async function approveEditingPhotoController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const assignmentId = requiredUuid(req.params.assignmentId, 'assignment ID');
    const taskItemId = requiredUuid(req.params.taskItemId, 'photograph task item ID');
    const notes = optionalNotes(req.body?.notes);
    const data = await approveEditingPhoto({
      actorId: actorId(req),
      assignmentId,
      taskItemId,
      ...(notes ? { notes } : {}),
    });
    return res.status(200).json({
      success: true,
      message: data.assignmentStatus === 'APPROVED'
        ? 'Photograph approved. All photographs in this assignment are now approved.'
        : data.assignmentStatus === 'REVISION_REQUESTED'
          ? 'Photograph approved. The remaining requested photographs have been returned for revision.'
          : 'Photograph approved. The remaining submitted photographs are still awaiting review.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function requestEditingPhotoRevisionController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const assignmentId = requiredUuid(req.params.assignmentId, 'assignment ID');
    const taskItemId = requiredUuid(req.params.taskItemId, 'photograph task item ID');
    const notes = req.body?.notes;
    if (typeof notes !== 'string' || notes.trim().length < 5 || notes.trim().length > 3000) {
      throw new AppError('Provide revision instructions between 5 and 3,000 characters.', 400);
    }

    const data = await requestEditingPhotoRevision({
      actorId: actorId(req),
      assignmentId,
      taskItemId,
      notes: notes.trim(),
    });
    return res.status(200).json({
      success: true,
      message: data.assignmentStatus === 'REVISION_REQUESTED'
        ? 'Revision notes recorded. The review round is complete and the assignment has been returned to the assigned staff member.'
        : 'Revision notes recorded. The remaining submitted photographs are still in the Secretary review queue.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}
