import type { Request, Response, NextFunction } from 'express';

import {
  completeMyEditedPhotoUpload,
  createEditingAssignmentFromSelections,
  createMyEditedPhotoUploadIntent,
  createMyEditingOriginalDownloadUrl,
  getMyEditingAssignment,
  listBookingPhotoSelections,
  listEligiblePhotoEditors,
  listMyEditingAssignments,
  startMyEditingAssignment,
  submitMyEditingAssignment,
} from './selection-handoff.service.js';
import { AppError } from '../../common/errors/app-error.ts';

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

export async function listBookingPhotoSelectionsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const bookingId = requiredUuid(req.params.bookingId, 'booking ID');
    const data = await listBookingPhotoSelections(bookingId);
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({
      success: true,
      message: 'Customer selections retrieved.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listEligiblePhotoEditorsController(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await listEligiblePhotoEditors();
    return res.status(200).json({
      success: true,
      message: 'Eligible photo editors retrieved.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createEditingAssignmentFromSelectionsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const bookingId = requiredUuid(req.body?.bookingId, 'booking ID');
    const editorId = requiredUuid(req.body?.editorId, 'editor ID');
    const photoAssetIds = req.body?.photoAssetIds;

    if (
      !Array.isArray(photoAssetIds) ||
      photoAssetIds.length < 1 ||
      photoAssetIds.length > 250 ||
      photoAssetIds.some(
        (id: unknown) =>
          typeof id !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id),
      )
    ) {
      throw new AppError('Submit between 1 and 250 valid photograph IDs.', 400);
    }

    const title = req.body?.title;
    if (title !== undefined && (typeof title !== 'string' || title.trim().length > 140)) {
      throw new AppError('Assignment title must be 140 characters or fewer.', 400);
    }

    const instructions = req.body?.instructions;
    if (instructions !== undefined && (typeof instructions !== 'string' || instructions.length > 3000)) {
      throw new AppError('Instructions must be 3,000 characters or fewer.', 400);
    }

    const priority = req.body?.priority ?? 'NORMAL';
    if (!['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(priority)) {
      throw new AppError('Choose a valid editing priority.', 400);
    }

    let dueAt: Date | null | undefined;
    if (req.body?.dueAt !== undefined && req.body?.dueAt !== null && req.body?.dueAt !== '') {
      if (typeof req.body.dueAt !== 'string') {
        throw new AppError('Enter a valid due date.', 400);
      }
      dueAt = new Date(req.body.dueAt);
      if (Number.isNaN(dueAt.getTime())) {
        throw new AppError('Enter a valid due date.', 400);
      }
    }

    const data = await createEditingAssignmentFromSelections({
      actorId: actorId(req),
      bookingId,
      editorId,
      photoAssetIds,
      ...(typeof title === 'string' && title.trim() ? { title: title.trim() } : {}),
      ...(typeof instructions === 'string' && instructions.trim()
        ? { instructions: instructions.trim() }
        : {}),
      priority,
      ...(dueAt !== undefined ? { dueAt } : {}),
    });

    return res.status(201).json({
      success: true,
      message: 'Selected photographs assigned to the editor.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listMyEditingAssignmentsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await listMyEditingAssignments(actorId(req));
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({
      success: true,
      message: 'Your editing assignments have been retrieved.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMyEditingAssignmentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const assignmentId = requiredUuid(req.params.assignmentId, 'assignment ID');
    const data = await getMyEditingAssignment(actorId(req), assignmentId);
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({
      success: true,
      message: 'Editing assignment retrieved.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function startMyEditingAssignmentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const assignmentId = requiredUuid(req.params.assignmentId, 'assignment ID');
    const data = await startMyEditingAssignment(actorId(req), assignmentId);
    return res.status(200).json({
      success: true,
      message: 'Editing assignment started.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createMyEditingOriginalDownloadController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const assignmentId = requiredUuid(req.params.assignmentId, 'assignment ID');
    const taskItemId = requiredUuid(req.params.taskItemId, 'task item ID');
    const data = await createMyEditingOriginalDownloadUrl(
      actorId(req),
      assignmentId,
      taskItemId,
    );

    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({
      success: true,
      message: 'Original photograph download authorised.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createMyEditedPhotoUploadIntentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const assignmentId = requiredUuid(req.params.assignmentId, 'assignment ID');
    const taskItemId = requiredUuid(req.params.taskItemId, 'task item ID');
    const { fileName, mimeType, sizeBytes } = req.body ?? {};

    if (
      typeof fileName !== 'string' ||
      typeof mimeType !== 'string' ||
      !Number.isSafeInteger(sizeBytes)
    ) {
      throw new AppError('Submit a valid filename, MIME type and file size.', 400);
    }

    const data = await createMyEditedPhotoUploadIntent({
      actorId: actorId(req),
      assignmentId,
      taskItemId,
      fileName,
      mimeType,
      sizeBytes,
    });

    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(201).json({
      success: true,
      message: 'Edited-photo upload authorised.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function completeMyEditedPhotoUploadController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const assignmentId = requiredUuid(req.params.assignmentId, 'assignment ID');
    const taskItemId = requiredUuid(req.params.taskItemId, 'task item ID');
    const intentToken = req.body?.intentToken;

    if (typeof intentToken !== 'string') {
      throw new AppError('A valid edited-photo upload intent is required.', 400);
    }

    const data = await completeMyEditedPhotoUpload({
      actorId: actorId(req),
      assignmentId,
      taskItemId,
      intentToken,
    });

    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({
      success: true,
      message: 'Edited photograph uploaded and verified.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function submitMyEditingAssignmentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const assignmentId = requiredUuid(req.params.assignmentId, 'assignment ID');
    const data = await submitMyEditingAssignment(actorId(req), assignmentId);

    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({
      success: true,
      message: 'Editing assignment submitted for review.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}
