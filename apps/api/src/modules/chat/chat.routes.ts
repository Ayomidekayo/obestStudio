import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';
import { requirePermission } from '../../common/middleware/require-permission.middleware.js';
import {
  createDirectConversationController,
  createGroupConversationController,
  listConversationsController,
  listMessagesController,
  markConversationReadController,
  sendMessageController,
  staffDirectoryController,
} from './chat.controller.js';

export const chatRoutes = Router();

const messageRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 45,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'You are sending messages too quickly. Please try again shortly.' },
});

chatRoutes.use(requireAuthenticatedUser);
chatRoutes.use(requirePermission('chat.read'));

chatRoutes.get('/directory', staffDirectoryController);
chatRoutes.get('/conversations', listConversationsController);
chatRoutes.post('/conversations/direct', requirePermission('chat.send'), createDirectConversationController);
chatRoutes.post('/conversations/group', requirePermission('chat.send'), requirePermission('chat.groups.create'), createGroupConversationController);
chatRoutes.get('/conversations/:conversationId/messages', listMessagesController);
chatRoutes.post('/conversations/:conversationId/messages', messageRateLimit, requirePermission('chat.send'), sendMessageController);
chatRoutes.patch('/conversations/:conversationId/read', markConversationReadController);
