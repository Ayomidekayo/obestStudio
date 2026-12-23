import { AppError } from '../../common/errors/app-error.js';
import {
  createPhotographySession as createSessionRecord,
  listEligiblePhotographers as findEligiblePhotographers,
  listMyPhotographySessions as findMySessions,
  listPhotographySessions as findSessions,
  updatePhotographySessionStatus as updateSessionRecord,
} from './photography.repository.js';
import type {
  CreatePhotographySessionInput,
  RequestMetadata,
  UpdatePhotographySessionStatusInput,
} from './photography.types.js';

export function getPhotographySessions() {
  return findSessions();
}

export function getMyPhotographySessions(userId: string) {
  return findMySessions(userId);
}

export function getEligiblePhotographers() {
  return findEligiblePhotographers();
}

export async function assignPhotographySession(
  actorId: string,
  data: CreatePhotographySessionInput,
  metadata: RequestMetadata,
) {
  const result = await createSessionRecord({ actorId, data, metadata });

  switch (result.kind) {
    case 'BOOKING_NOT_FOUND':
      throw new AppError('The selected booking could not be found.', 404);
    case 'BOOKING_CLOSED':
      throw new AppError('A completed or cancelled booking cannot receive a new photography session.', 409);
    case 'BOOKING_ON_HOLD':
      throw new AppError('This booking is on hold. Resume it before scheduling photography.', 409);
    case 'PHOTOGRAPHER_NOT_ELIGIBLE':
      throw new AppError('The selected staff member is inactive or does not have photography-session permissions.', 422);
    case 'PHOTOGRAPHER_TIME_CONFLICT':
      throw new AppError('This photographer already has another session during the selected time window.', 409);
    case 'OK':
      return result.data;
  }
}

export async function changePhotographySessionStatus(
  sessionId: string,
  actorId: string,
  data: UpdatePhotographySessionStatusInput,
  metadata: RequestMetadata,
) {
  const result = await updateSessionRecord({ sessionId, actorId, data, metadata });

  switch (result.kind) {
    case 'NOT_FOUND':
      throw new AppError('Photography session not found.', 404);
    case 'FORBIDDEN':
      throw new AppError('You are not authorised to update this photography session.', 403);
    case 'INVALID_TRANSITION':
      throw new AppError(`This session cannot move from ${result.currentStatus} to ${data.status}.`, 409);
    case 'OK':
      return result.data;
  }
}
