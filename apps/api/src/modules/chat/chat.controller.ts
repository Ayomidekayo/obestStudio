import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import {
  conversationIdParamSchema,
  directoryQuerySchema,
  directConversationSchema,
  groupConversationSchema,
  listMessagesQuerySchema,
  sendMessageSchema,
} from './chat.schema.js';
import * as service from './chat.service.js';
import { publishChatConversation, publishChatMessage, publishChatRead } from '../../realtime/chat.gateway.js';

function currentUserId(req: Request) {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Authentication is required.', 401);
  return userId;
}

export async function staffDirectoryController(req: Request, res: Response, next: NextFunction) {
  try {
    const query = directoryQuerySchema.safeParse(req.query);
    if (!query.success) throw new AppError('Invalid staff search.', 400, query.error.flatten());
    const data = await service.getStaffDirectory(currentUserId(req), query.data.q);
    return res.status(200).json({ success: true, message: 'Staff directory retrieved.', data });
  } catch (error) { return next(error); }
}

export async function listConversationsController(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.getConversations(currentUserId(req));
    return res.status(200).json({ success: true, message: 'Conversations retrieved.', data });
  } catch (error) { return next(error); }
}

export async function createDirectConversationController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = directConversationSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Select a valid staff member.', 400, body.error.flatten());
    const data = await service.startDirectConversation(currentUserId(req), body.data.userId);
    publishChatConversation(data.participants.map((participant) => participant.id), data);
    return res.status(201).json({ success: true, message: 'Conversation ready.', data });
  } catch (error) { return next(error); }
}

export async function createGroupConversationController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = groupConversationSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Check the group name and selected staff.', 400, body.error.flatten());
    const data = await service.startGroupConversation(currentUserId(req), body.data);
    publishChatConversation(data.participants.map((participant) => participant.id), data);
    return res.status(201).json({ success: true, message: 'Group conversation created.', data });
  } catch (error) { return next(error); }
}

export async function listMessagesController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = conversationIdParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid conversation.', 400, params.error.flatten());
    const query = listMessagesQuerySchema.safeParse(req.query);
    if (!query.success) throw new AppError('Invalid message pagination.', 400, query.error.flatten());
    const data = await service.getMessages(
      params.data.conversationId,
      currentUserId(req),
      query.data.before ? new Date(query.data.before) : undefined,
      query.data.limit,
    );
    return res.status(200).json({ success: true, message: 'Messages retrieved.', data });
  } catch (error) { return next(error); }
}

export async function sendMessageController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = conversationIdParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid conversation.', 400, params.error.flatten());
    const body = sendMessageSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Enter a message of up to 5,000 characters.', 400, body.error.flatten());
    const senderId = currentUserId(req);
    const data = await service.sendMessage(params.data.conversationId, senderId, body.data);
    publishChatMessage(params.data.conversationId, data);
    return res.status(201).json({ success: true, message: 'Message sent.', data });
  } catch (error) { return next(error); }
}

export async function markConversationReadController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = conversationIdParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid conversation.', 400, params.error.flatten());
    const userId = currentUserId(req);
    const lastReadAt = await service.markRead(params.data.conversationId, userId);
    publishChatRead(params.data.conversationId, { userId, lastReadAt: lastReadAt.toISOString() });
    return res.status(200).json({ success: true, message: 'Conversation marked as read.', data: { lastReadAt } });
  } catch (error) { return next(error); }
}
