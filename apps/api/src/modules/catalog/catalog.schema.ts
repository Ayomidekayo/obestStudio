import { z } from 'zod';

const secureImageUrlSchema = z.string().trim().url().refine(
  (value) => value.startsWith('https://'),
  'Image must be served over HTTPS.',
);

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1200).nullable().optional(),
  imageUrl: secureImageUrlSchema.nullable().optional(),
  startingPriceKobo: z.number().int().min(0).max(2_000_000_000).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).default(0),
}).strict();

export const updateCategorySchema = createCategorySchema.partial().strict();

const packageFields = {
  serviceCategoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  tagline: z.string().trim().min(2).max(180),
  shortDescription: z.string().trim().min(10).max(500),
  description: z.string().trim().min(10).max(3000),
  priceKobo: z.number().int().min(100).max(2_000_000_000),
  paymentPolicy: z.enum(['FULL_PAYMENT', 'DEPOSIT', 'FLEXIBLE']),
  depositPercentage: z.number().int().min(1).max(100),
  allowPayLater: z.boolean(),
  includedPhotos: z.number().int().min(0).max(10000),
  durationMinutes: z.number().int().min(5).max(1440).nullable().optional(),
  features: z.array(z.string().trim().min(1).max(180)).max(30),
  badge: z.string().trim().max(40).nullable().optional(),
  imageUrl: secureImageUrlSchema,
  isFeatured: z.boolean(),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(10000),
  discountEnabled: z.boolean(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']).nullable().optional(),
  // Percentage is a whole number (e.g. 10 = 10%). Fixed amount is stored in kobo.
  discountValue: z.number().int().min(1).max(2_000_000_000).nullable().optional(),
  discountStartsAt: z.string().datetime().nullable().optional(),
  discountEndsAt: z.string().datetime().nullable().optional(),
};

export const createPackageSchema = z.object(packageFields).strict().superRefine(validatePackageDiscount);
export const updatePackageSchema = z.object(packageFields).strict().superRefine(validatePackageDiscount);

function validatePackageDiscount(
  value: z.infer<z.ZodObject<typeof packageFields>>,
  context: z.RefinementCtx,
) {
  if (value.discountEnabled) {
    if (!value.discountType) {
      context.addIssue({ code: 'custom', path: ['discountType'], message: 'Choose a discount type.' });
    }
    if (value.discountValue === null || value.discountValue === undefined || value.discountValue < 1) {
      context.addIssue({ code: 'custom', path: ['discountValue'], message: 'Enter a valid discount amount.' });
    }
    if (value.discountType === 'PERCENTAGE' && (value.discountValue ?? 0) > 99) {
      context.addIssue({ code: 'custom', path: ['discountValue'], message: 'Percentage discount cannot exceed 99%.' });
    }
    if (value.discountType === 'FIXED_AMOUNT' && (value.discountValue ?? 0) >= value.priceKobo) {
      context.addIssue({ code: 'custom', path: ['discountValue'], message: 'Fixed discount must be lower than the package price.' });
    }
  }

  if (value.discountStartsAt && value.discountEndsAt
    && new Date(value.discountStartsAt) >= new Date(value.discountEndsAt)) {
    context.addIssue({ code: 'custom', path: ['discountEndsAt'], message: 'Discount end must be after its start.' });
  }

  if (value.paymentPolicy !== 'FULL_PAYMENT' && value.depositPercentage > 99) {
    context.addIssue({ code: 'custom', path: ['depositPercentage'], message: 'Deposit percentage must be between 1 and 99.' });
  }

  if (value.paymentPolicy === 'FULL_PAYMENT' && value.depositPercentage !== 100) {
    // Keep a consistent default while the policy itself disables deposit checkout.
    context.addIssue({ code: 'custom', path: ['depositPercentage'], message: 'For full-payment packages, set the deposit percentage to 100.' });
  }
}

export const updateCategoryStatusSchema = z.object({ isActive: z.boolean() }).strict();
export const updatePackageStatusSchema = z.object({ isActive: z.boolean() }).strict();

export const updateCatalogImageSchema = z.object({
  imageUrl: secureImageUrlSchema,
}).strict();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type PackageInput = z.infer<typeof createPackageSchema>;
