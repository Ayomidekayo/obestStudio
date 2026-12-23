import { z } from 'zod';

export const updateHomepageAnnouncementSchema = z.object({
  enabled: z.boolean(),
  celebrationEffectEnabled: z.boolean(),
});

export const announcementIdSchema = z.object({
  announcementId: z.string().uuid(),
});
