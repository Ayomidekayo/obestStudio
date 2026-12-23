import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { jwtVerify } from 'jose';
import { env } from '../config/env.js';
import { prisma } from '../database/prisma.js';

type PersonSummary = { id: string; firstName: string; lastName: string; email: string | null };
type MessageEvent = {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: Date;
  sender: PersonSummary;
};

interface ClientToServerEvents {
  'chat:typing': (payload: { conversationId: string; active: boolean }) => void;
  'chat:subscribe': (payload: { conversationId: string }) => void;
}

interface ServerToClientEvents {
  'chat:message': (message: MessageEvent) => void;
  'chat:conversation': (conversation: { id: string; type: 'DIRECT' | 'GROUP'; title: string | null; createdAt: Date }) => void;
  'chat:read': (payload: { conversationId: string; userId: string; lastReadAt: string }) => void;
  'chat:typing': (payload: { conversationId: string; userId: string; firstName: string; lastName: string; active: boolean }) => void;
}

interface InterServerEvents {}
interface SocketData {
  userId: string;
  firstName: string;
  lastName: string;
  conversationIds: Set<string>;
  tokenExpiresAt: number;
}

function accessTokenFromCookie(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  const item = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith('obest_staff_access='));
  return item?.slice('obest_staff_access='.length);
}

function conversationRoom(conversationId: string) {
  return `chat-conversation:${conversationId}`;
}

function userRoom(userId: string) {
  return `chat-user:${userId}`;
}

export function attachChatGateway(httpServer: HttpServer) {
  const apiPath = `/${env.API_PREFIX.replace(/^\/+|\/+$/g, '')}`;
  const io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(httpServer, {
    path: `${apiPath}/socket.io`,
    cors: { origin: env.WEB_ORIGIN, credentials: true },
    transports: ['websocket', 'polling'],
    serveClient: false,
  });

  io.use(async (socket, next) => {
    try {
      const token = accessTokenFromCookie(socket.handshake.headers.cookie);
      const secret = env.JWT_ACCESS_SECRET;
      if (!token || !secret || secret.toLowerCase().includes('replace-with')) {
        return next(new Error('Authentication required.'));
      }

      const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
        issuer: 'obest-studio-api',
        audience: 'obest-studio-staff',
        algorithms: ['HS256'],
      });
      if (typeof payload.sub !== 'string' || payload.purpose !== 'staff-session' || typeof payload.exp !== 'number') {
        return next(new Error('Invalid staff session.'));
      }

      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, firstName: true, lastName: true, status: true },
      });
      if (!user || user.status !== 'ACTIVE') return next(new Error('Active staff access is required.'));

      const permission = await prisma.userRole.findFirst({
        where: {
          userId: user.id,
          role: {
            isActive: true,
            permissions: { some: { permission: { code: 'chat.read' } } },
          },
        },
        select: { userId: true },
      });
      if (!permission) return next(new Error('You do not have permission to use chat.'));

      const memberships = await prisma.chatParticipant.findMany({
        where: { userId: user.id },
        select: { conversationId: true },
      });

      socket.data.userId = user.id;
      socket.data.firstName = user.firstName;
      socket.data.lastName = user.lastName;
      socket.data.conversationIds = new Set(memberships.map(({ conversationId }) => conversationId));
      socket.data.tokenExpiresAt = payload.exp;
      return next();
    } catch {
      return next(new Error('Your chat session is invalid or has expired.'));
    }
  });

  io.on('connection', (socket) => {
    void socket.join(userRoom(socket.data.userId));
    for (const conversationId of socket.data.conversationIds) {
      void socket.join(conversationRoom(conversationId));
    }

    // New direct/group conversations are created after a socket may already be connected.
    // Re-check membership on every subscription request before joining its room.
    socket.on('chat:subscribe', async (payload) => {
      if (!payload || typeof payload.conversationId !== 'string') return;
      const membership = await prisma.chatParticipant.findUnique({
        where: { conversationId_userId: { conversationId: payload.conversationId, userId: socket.data.userId } },
        select: { conversationId: true },
      }).catch(() => null);
      if (!membership) return;
      socket.data.conversationIds.add(payload.conversationId);
      await socket.join(conversationRoom(payload.conversationId));
    });

    const expiresInMs = Math.max(0, socket.data.tokenExpiresAt * 1000 - Date.now());
    const expiryTimer = setTimeout(() => socket.disconnect(true), expiresInMs);
    // A staff suspension or permission removal should not leave a live chat socket authorised.
    const accessCheckTimer = setInterval(async () => {
      const currentAccess = await prisma.user.findFirst({
        where: {
          id: socket.data.userId,
          status: 'ACTIVE',
          roles: { some: { role: { isActive: true, permissions: { some: { permission: { code: 'chat.read' } } } } } },
        },
        select: { id: true },
      }).catch(() => null);
      if (!currentAccess) socket.disconnect(true);
    }, 30_000);

    socket.on('chat:typing', async (payload) => {
      if (!payload || typeof payload.conversationId !== 'string' || typeof payload.active !== 'boolean') return;
      const membership = await prisma.chatParticipant.findUnique({
        where: { conversationId_userId: { conversationId: payload.conversationId, userId: socket.data.userId } },
        select: { conversationId: true },
      }).catch(() => null);
      if (!membership) return;
      socket.data.conversationIds.add(payload.conversationId);
      socket.to(conversationRoom(payload.conversationId)).emit('chat:typing', {
        conversationId: payload.conversationId,
        userId: socket.data.userId,
        firstName: socket.data.firstName,
        lastName: socket.data.lastName,
        active: payload.active,
      });
    });

    socket.on('disconnect', () => {
      clearTimeout(expiryTimer);
      clearInterval(accessCheckTimer);
    });
  });

  return io;
}

export function publishChatMessage(conversationId: string, message: MessageEvent) {
  // A socket may be disconnected during API operation; the HTTP response remains authoritative.
  const io = getChatIo();
  io?.to(conversationRoom(conversationId)).emit('chat:message', { ...message, conversationId });
}

export function publishChatRead(conversationId: string, payload: { userId: string; lastReadAt: string }) {
  const io = getChatIo();
  io?.to(conversationRoom(conversationId)).emit('chat:read', { conversationId, ...payload });
}

export function publishChatConversation(
  participantIds: string[],
  conversation: { id: string; type: 'DIRECT' | 'GROUP'; title: string | null; createdAt: Date },
) {
  const io = getChatIo();
  if (!io) return;
  for (const userId of participantIds) {
    // Join already-connected participant sockets immediately so they receive the first message live.
    io.in(userRoom(userId)).socketsJoin(conversationRoom(conversation.id));
    io.to(userRoom(userId)).emit('chat:conversation', conversation);
  }
}

let activeChatIo: ReturnType<typeof attachChatGateway> | undefined;

export function initialiseChatGateway(httpServer: HttpServer) {
  activeChatIo = attachChatGateway(httpServer);
  return activeChatIo;
}

function getChatIo() {
  return activeChatIo;
}
