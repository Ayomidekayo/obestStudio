import { z } from 'zod';

export const createPhotographySessionSchema = z.object({
  bookingId: z.string().uuid('Select a valid booking.'),
  photographerId: z.string().uuid('Select an eligible staff member.'),
  scheduledAt: z.string().datetime({ offset: true, message: 'Enter a valid session date and time.' }),
  durationMinutes: z.number().int().min(15).max(720).default(60),
  location: z.string().trim().max(240).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
}).strict();

export const photographySessionIdParamSchema = z.object({
  sessionId: z.string().uuid('Invalid photography session ID.'),
});

export const updatePhotographySessionStatusSchema = z.object({
  status: z.enum(['IN_PROGRESS', 'CANCELLED']),
  reason: z.string().trim().max(1000).optional(),
}).strict().superRefine((value, context) => {
  if (value.status === 'CANCELLED' && !value.reason) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['reason'],
      message: 'Provide a reason when cancelling a photography session.',
    });
  }
});

export type CreatePhotographySessionInput = z.infer<typeof createPhotographySessionSchema>;
export type UpdatePhotographySessionStatusInput = z.infer<typeof updatePhotographySessionStatusSchema>;
