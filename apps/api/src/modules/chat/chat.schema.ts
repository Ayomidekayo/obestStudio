import { z } from 'zod';

const uuidSchema = z.string().uuid();

export const directoryQuerySchema = z.object({
  q: z.string().trim().max(80).optional().default(''),
});

export const directConversationSchema = z.object({
  userId: uuidSchema,
});

export const groupConversationSchema = z.object({
  title: z.string().trim().min(2).max(80),
  participantIds: z.array(uuidSchema).min(1).max(24),
}).superRefine((value, context) => {
  if (new Set(value.participantIds).size !== value.participantIds.length) {
    context.addIssue({ code: 'custom', path: ['participantIds'], message: 'A staff member can only be added once.' });
  }
});

export const conversationIdParamSchema = z.object({ conversationId: uuidSchema });

export const listMessagesQuerySchema = z.object({
  before: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(5000),
});

export type DirectConversationInput = z.infer<typeof directConversationSchema>;
export type GroupConversationInput = z.infer<typeof groupConversationSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
