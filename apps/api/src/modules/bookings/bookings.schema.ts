import { z } from 'zod';

export const bookingListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['REQUESTED', 'UNDER_REVIEW', 'CONFIRMED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'ON_HOLD']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

export const updateBookingStatusSchema = z.object({
  status: z.enum(['REQUESTED', 'UNDER_REVIEW', 'CONFIRMED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'ON_HOLD']),
  note: z.string().trim().max(500).optional(),
}).strict();

export type BookingListQuery = z.infer<typeof bookingListQuerySchema>;
export type UpdateBookingStatusInput = z.infer<typeof updateBookingStatusSchema>;
