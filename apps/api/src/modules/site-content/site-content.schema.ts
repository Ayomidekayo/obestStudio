import { z } from 'zod';

const slugSchema = z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens.');
const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal('').transform(() => undefined));
const optionalImageUrl = z.union([z.string().trim().url().max(1000), z.literal(''), z.null()]).optional().transform((value) => value === '' ? null : value);

export const sitePageSlugSchema = z.object({ slug: slugSchema });
export const siteSectionIdSchema = z.object({ sectionId: z.string().uuid() });

export const saveSitePageSchema = z.object({
  name: z.string().trim().min(2).max(100),
  title: z.string().trim().min(2).max(160),
  metaTitle: optionalText(180),
  metaDescription: optionalText(320),
  isPublished: z.boolean(),
}).strict();

export const createSitePageSectionSchema = z.object({
  key: z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  type: z.enum(['HERO', 'INTRO', 'TEXT', 'IMAGE_TEXT', 'CTA', 'SERVICE_GRID', 'PACKAGE_GRID', 'GALLERY', 'TESTIMONIALS', 'FAQ', 'CONTACT']),
  eyebrow: optionalText(100),
  heading: optionalText(180),
  subheading: optionalText(240),
  body: optionalText(5000),
  imageUrl: optionalImageUrl,
  buttonLabel: optionalText(80),
  sortOrder: z.number().int().min(0).max(10000).default(0),
  isVisible: z.boolean().default(true),
}).strict();

export const updateSitePageSectionSchema = createSitePageSectionSchema.partial().omit({ key: true });

export type SaveSitePageInput = z.infer<typeof saveSitePageSchema>;
export type CreateSitePageSectionInput = z.infer<typeof createSitePageSectionSchema>;
export type UpdateSitePageSectionInput = z.infer<typeof updateSitePageSectionSchema>;
