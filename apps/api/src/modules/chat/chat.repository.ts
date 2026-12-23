import { prisma } from '../../database/prisma.js';
import type { GroupConversationInput } from './chat.schema.js';

const personSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
} as const;

export async function findActiveStaffDirectory(currentUserId: string, search: string) {
  const term = search.trim();
  return prisma.user.findMany({
    where: {
      id: { not: currentUserId },
      status: 'ACTIVE',
      roles: { some: { role: { isActive: true, permissions: { some: { permission: { code: 'chat.read' } } } } } },
      ...(term ? {
        OR: [
          { firstName: { contains: term, mode: 'insensitive' } },
          { lastName: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
        ],
      } : {}),
    },
    select: {
      ...personSelect,
      roles: { where: { role: { isActive: true } }, select: { role: { select: { name: true } } } },
    },
    orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    take: 30,
  }).then((users) => users.map((user) => ({
    ...user,
    roles: user.roles.map(({ role }) => role.name),
  })));
}

export async function listUserConversations(userId: string) {
  const rows = await prisma.chatConversation.findMany({
    where: { participants: { some: { userId } } },
    include: {
      participants: {
        include: { user: { select: personSelect } },
        orderBy: { joinedAt: 'asc' },
      },
      messages: {
        take: 1,
        orderBy: { createdAt: 'desc' },
        include: { sender: { select: personSelect } },
      },
    },
    orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
    take: 75,
  });

  return Promise.all(rows.map(async (conversation) => {
    const ownMembership = conversation.participants.find((participant) => participant.userId === userId);
    const unreadAfter = ownMembership?.lastReadAt ?? ownMembership?.joinedAt ?? conversation.createdAt;
    const unreadCount = await prisma.chatMessage.count({
      where: {
        conversationId: conversation.id,
        senderId: { not: userId },
        createdAt: { gt: unreadAfter },
      },
    });

    const otherParticipants = conversation.participants
      .filter((participant) => participant.userId !== userId)
      .map((participant) => participant.user);

    return {
      id: conversation.id,
      type: conversation.type,
      title: conversation.title,
      createdAt: conversation.createdAt,
      lastMessageAt: conversation.lastMessageAt,
      participants: conversation.participants.map((participant) => ({
        ...participant.user,
        lastReadAt: participant.lastReadAt,
      })),
      otherParticipants,
      lastMessage: conversation.messages[0] ?? null,
      unreadCount,
    };
  }));
}

export async function createOrFindDirectConversation(currentUserId: string, targetUserId: string) {
  const target = await prisma.user.findFirst({
    where: {
      id: targetUserId,
      status: 'ACTIVE',
      roles: { some: { role: { isActive: true, permissions: { some: { permission: { code: 'chat.read' } } } } } },
    },
    select: { id: true },
  });
  if (!target) return { kind: 'STAFF_NOT_FOUND' as const };
  if (targetUserId === currentUserId) return { kind: 'SELF_CONVERSATION' as const };

  const existing = await prisma.chatConversation.findFirst({
    where: {
      type: 'DIRECT',
      AND: [
        { participants: { some: { userId: currentUserId } } },
        { participants: { some: { userId: targetUserId } } },
        { participants: { every: { userId: { in: [currentUserId, targetUserId] } } } },
      ],
    },
    select: { id: true },
  });

  const conversation = existing
    ? await prisma.chatConversation.findUnique({
        where: { id: existing.id },
        include: { participants: { include: { user: { select: personSelect } } } },
      })
    : await prisma.chatConversation.create({
        data: {
          type: 'DIRECT',
          createdBy: { connect: { id: currentUserId } },
          participants: {
            create: [
              { user: { connect: { id: currentUserId } } },
              { user: { connect: { id: targetUserId } } },
            ],
          },
        },
        include: { participants: { include: { user: { select: personSelect } } } },
      });

  if (!conversation) return { kind: 'STAFF_NOT_FOUND' as const };
  return {
    kind: 'OK' as const,
    data: {
      id: conversation.id,
      type: conversation.type,
      title: conversation.title,
      createdAt: conversation.createdAt,
      participants: conversation.participants.map((participant) => participant.user),
    },
  };
}

export async function createGroupConversation(currentUserId: string, input: GroupConversationInput) {
  const memberIds = [...new Set([currentUserId, ...input.participantIds])];
  const activeMembers = await prisma.user.findMany({
    where: {
      id: { in: memberIds },
      status: 'ACTIVE',
      roles: { some: { role: { isActive: true, permissions: { some: { permission: { code: 'chat.read' } } } } } },
    },
    select: { id: true },
  });
  if (activeMembers.length !== memberIds.length) return { kind: 'STAFF_NOT_FOUND' as const };

  const conversation = await prisma.chatConversation.create({
    data: {
      type: 'GROUP',
      title: input.title,
      createdBy: { connect: { id: currentUserId } },
      participants: { create: memberIds.map((userId) => ({ user: { connect: { id: userId } } })) },
    },
    include: { participants: { include: { user: { select: personSelect } } } },
  });

  return {
    kind: 'OK' as const,
    data: {
      id: conversation.id,
      type: conversation.type,
      title: conversation.title,
      createdAt: conversation.createdAt,
      participants: conversation.participants.map((participant) => participant.user),
    },
  };
}

export async function isConversationParticipant(conversationId: string, userId: string) {
  const membership = await prisma.chatParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { userId: true },
  });
  return Boolean(membership);
}

export async function listConversationMessages(conversationId: string, before: Date | undefined, limit: number) {
  const messages = await prisma.chatMessage.findMany({
    where: { conversationId, ...(before ? { createdAt: { lt: before } } : {}) },
    include: { sender: { select: personSelect } },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return messages.reverse();
}

export async function createConversationMessage(conversationId: string, senderId: string, body: string) {
  return prisma.$transaction(async (tx) => {
    const message = await tx.chatMessage.create({
      data: {
        conversation: { connect: { id: conversationId } },
        sender: { connect: { id: senderId } },
        body,
      },
      include: { sender: { select: personSelect } },
    });
    await tx.chatConversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: message.createdAt },
    });
    return message;
  });
}

export async function markConversationRead(conversationId: string, userId: string) {
  const now = new Date();
  await prisma.chatParticipant.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: now },
  });
  return now;
}

export async function findConversationParticipantIds(conversationId: string) {
  const participants = await prisma.chatParticipant.findMany({
    where: { conversationId },
    select: { userId: true },
  });
  return participants.map(({ userId }) => userId);
}
