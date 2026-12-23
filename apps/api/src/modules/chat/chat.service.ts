import { AppError } from '../../common/errors/app-error.js';
import * as repository from './chat.repository.js';
import type { GroupConversationInput, SendMessageInput } from './chat.schema.js';

export async function getStaffDirectory(userId: string, search: string) {
  return repository.findActiveStaffDirectory(userId, search);
}

export async function getConversations(userId: string) {
  return repository.listUserConversations(userId);
}

export async function startDirectConversation(userId: string, targetUserId: string) {
  const result = await repository.createOrFindDirectConversation(userId, targetUserId);
  if (result.kind === 'STAFF_NOT_FOUND') throw new AppError('That staff account is unavailable.', 404);
  if (result.kind === 'SELF_CONVERSATION') throw new AppError('You cannot start a conversation with yourself.', 400);
  return result.data;
}

export async function startGroupConversation(userId: string, input: GroupConversationInput) {
  const result = await repository.createGroupConversation(userId, input);
  if (result.kind === 'STAFF_NOT_FOUND') throw new AppError('One or more selected staff accounts are unavailable.', 404);
  return result.data;
}

async function assertMembership(conversationId: string, userId: string) {
  const isMember = await repository.isConversationParticipant(conversationId, userId);
  if (!isMember) throw new AppError('Conversation not found.', 404);
}

export async function getMessages(conversationId: string, userId: string, before: Date | undefined, limit: number) {
  await assertMembership(conversationId, userId);
  return repository.listConversationMessages(conversationId, before, limit);
}

export async function sendMessage(conversationId: string, userId: string, input: SendMessageInput) {
  await assertMembership(conversationId, userId);
  return repository.createConversationMessage(conversationId, userId, input.body);
}

export async function markRead(conversationId: string, userId: string) {
  await assertMembership(conversationId, userId);
  return repository.markConversationRead(conversationId, userId);
}

export async function getConversationParticipantIds(conversationId: string) {
  return repository.findConversationParticipantIds(conversationId);
}
