import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export interface ChatPerson {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  roles?: string[];
  lastReadAt?: string | null;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
  sender: Pick<ChatPerson, 'id' | 'firstName' | 'lastName' | 'email'>;
}

export interface ChatConversation {
  id: string;
  type: 'DIRECT' | 'GROUP';
  title: string | null;
  createdAt: string;
  lastMessageAt: string | null;
  participants: ChatPerson[];
  otherParticipants: ChatPerson[];
  lastMessage: ChatMessage | null;
  unreadCount: number;
}

export const chatApi = {
  directory(q = '') {
    const query = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return apiRequest<ApiEnvelope<ChatPerson[]>>(`/chat/directory${query}`);
  },
  conversations() {
    return apiRequest<ApiEnvelope<ChatConversation[]>>('/chat/conversations');
  },
  direct(userId: string) {
    return apiRequest<ApiEnvelope<Pick<ChatConversation, 'id' | 'type' | 'title' | 'createdAt' | 'participants'>>>('/chat/conversations/direct', {
      method: 'POST', body: JSON.stringify({ userId }),
    });
  },
  group(input: { title: string; participantIds: string[] }) {
    return apiRequest<ApiEnvelope<Pick<ChatConversation, 'id' | 'type' | 'title' | 'createdAt' | 'participants'>>>('/chat/conversations/group', {
      method: 'POST', body: JSON.stringify(input),
    });
  },
  messages(conversationId: string) {
    return apiRequest<ApiEnvelope<ChatMessage[]>>(`/chat/conversations/${conversationId}/messages?limit=60`);
  },
  send(conversationId: string, body: string) {
    return apiRequest<ApiEnvelope<ChatMessage>>(`/chat/conversations/${conversationId}/messages`, {
      method: 'POST', body: JSON.stringify({ body }),
    });
  },
  markRead(conversationId: string) {
    return apiRequest<ApiEnvelope<{ lastReadAt: string }>>(`/chat/conversations/${conversationId}/read`, { method: 'PATCH' });
  },
};
