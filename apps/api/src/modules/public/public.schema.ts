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
  // Optional at the field level because Pay Later does not create a Payment row.
  // superRefine below requires it for both immediate-payment plans.
  paymentMethod: z.enum(['PAYSTACK', 'BANK_TRANSFER']).optional(),
  preferredDate: z.string().optional().refine(
    (value) => value === undefined || !Number.isNaN(Date.parse(value)),
    'Enter a valid preferred date.',
  ),
  occasion: z.string().trim().min(2).max(100),
  serviceLocation: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(2000).optional(),
  termsAccepted: z.literal(true, { error: 'Please confirm that you agree to the booking terms.' }),
}).strict().superRefine((value, context) => {
  if (value.paymentPlan !== 'PAY_LATER' && !value.paymentMethod) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['paymentMethod'],
      message: 'Choose Paystack or Manual Bank Transfer.',
    });
  }

  if (
    value.paymentPlan !== 'PAY_LATER' &&
    value.paymentMethod === 'PAYSTACK' &&
    !value.email
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['email'],
      message: 'An email address is required for Paystack checkout.',
    });
  }
});

export type CreatePublicBookingInput = z.infer<typeof createPublicBookingSchema>;
