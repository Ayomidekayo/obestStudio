import { z } from 'zod';

const optionalEmailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address.')
  .max(180, 'Email address is too long.')
  .optional()
  .or(z.literal('').transform(() => undefined));

export const bookingPaymentPlanSchema = z.enum([
  'PAY_IN_FULL_NOW',
  'PAY_DEPOSIT_NOW',
  'PAY_LATER',
]);

export const createPublicBookingSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(2, 'First name must contain at least 2 characters.')
      .max(80, 'First name is too long.'),
    lastName: z
      .string()
      .trim()
      .min(2, 'Last name must contain at least 2 characters.')
      .max(80, 'Last name is too long.'),
    email: optionalEmailSchema,
    phone: z
      .string()
      .trim()
      .min(7, 'Enter a valid phone number.')
      .max(30, 'Phone number is too long.'),
    packageId: z.string().uuid('Select a valid photography package.'),
    paymentPlan: bookingPaymentPlanSchema.default('PAY_LATER'),
    preferredDate: z
      .string()
      .optional()
      .refine(
        (value) => value === undefined || !Number.isNaN(Date.parse(value)),
        'Enter a valid preferred date.',
      ),
    occasion: z
      .string()
      .trim()
      .min(2, 'Tell us what the booking is for.')
      .max(80, 'Occasion is too long.'),
    notes: z.string().trim().max(2000, 'Notes are too long.').optional(),
    couponCode: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, 'Coupon code is too short.')
      .max(40, 'Coupon code is too long.')
      .optional(),
  })
  .strict();

export type CreatePublicBookingInput = z.infer<typeof createPublicBookingSchema>;
