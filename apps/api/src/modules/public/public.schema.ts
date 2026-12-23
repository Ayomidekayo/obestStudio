import { z } from 'zod';

const optionalEmailSchema = z.string().trim().email('Enter a valid email address.').max(180)
  .optional().or(z.literal('').transform(() => undefined));

export const bookingPaymentPlanSchema = z.enum([
  'PAY_IN_FULL_NOW',
  'PAY_DEPOSIT_NOW',
  'PAY_LATER',
]);

export const createPublicBookingSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(80),
  email: optionalEmailSchema,
  phone: z.string().trim().min(7).max(30),
  packageId: z.string().uuid(),
  paymentPlan: bookingPaymentPlanSchema,
  preferredDate: z.string().optional().refine(
    (value) => value === undefined || !Number.isNaN(Date.parse(value)),
    'Enter a valid preferred date.',
  ),
  occasion: z.string().trim().min(2).max(100),
  serviceLocation: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(2000).optional(),
  termsAccepted: z.literal(true, { error: 'Please confirm that you agree to the booking terms.' }),
}).strict().superRefine((value, context) => {
  if (value.paymentPlan !== 'PAY_LATER' && !value.email) {
    context.addIssue({ code: 'custom', path: ['email'], message: 'An email address is required for online payment.' });
  }
});

export type CreatePublicBookingInput = z.infer<typeof createPublicBookingSchema>;
