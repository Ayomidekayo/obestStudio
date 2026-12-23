import { AppError } from '../../common/errors/app-error.js';
import * as repository from './bookings.repository.js';
import type { BookingListQuery, UpdateBookingStatusInput } from './bookings.schema.js';

export async function getBookings(query: BookingListQuery) {
  const [items, total] = await repository.listBookings(query);
  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  };
}

export async function getBooking(id: string) {
  const booking = await repository.findBookingById(id);
  if (!booking) throw new AppError('Booking not found.', 404);
  return booking;
}

// RECEIVED is the initial booking status. It is deliberately included as a
// source state here, but not as a status clients/staff can transition back to.
type BookingStatusWithInitial = UpdateBookingStatusInput['status'] | 'RECEIVED';

const transitions: Record<
  BookingStatusWithInitial,
  UpdateBookingStatusInput['status'][]
> = {
  RECEIVED: ['UNDER_REVIEW', 'CONFIRMED', 'SCHEDULED', 'CANCELLED', 'ON_HOLD'],
  REQUESTED: ['UNDER_REVIEW', 'CANCELLED', 'ON_HOLD'],
  UNDER_REVIEW: ['CONFIRMED', 'SCHEDULED', 'CANCELLED', 'ON_HOLD'],
  CONFIRMED: ['SCHEDULED', 'IN_PROGRESS', 'CANCELLED', 'ON_HOLD'],
  SCHEDULED: ['IN_PROGRESS', 'CANCELLED', 'ON_HOLD'],
  IN_PROGRESS: ['COMPLETED', 'ON_HOLD'],
  ON_HOLD: ['UNDER_REVIEW', 'CONFIRMED', 'SCHEDULED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export async function changeBookingStatus(
  id: string,
  input: UpdateBookingStatusInput,
  actorId: string,
) {
  const existing = await repository.findBookingById(id);
  if (!existing) throw new AppError('Booking not found.', 404);

  const allowedNextStatuses = transitions[existing.status];

  // The optional check is defensive: an unexpected/legacy database value must
  // produce a controlled 409 response rather than a runtime .includes error.
  if (
    existing.status !== input.status &&
    !allowedNextStatuses?.includes(input.status)
  ) {
    throw new AppError(
      `A booking cannot move from ${existing.status} to ${input.status}.`,
      409,
    );
  }

  return repository.updateBookingStatus(id, input.status, actorId, input.note);
}
