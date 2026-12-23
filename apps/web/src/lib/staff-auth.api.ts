import { apiRequest } from './api-client';
import type {
  ApiEnvelope,
  PendingStaff,
  StaffProfile,
  StaffRegistrationInput,
  StaffRole,
} from '../types';

export const staffAuthApi = {
  register(input: StaffRegistrationInput) {
    return apiRequest<ApiEnvelope<{ id: string; firstName: string; lastName: string; email: string; status: string }>>('/auth/staff/register', {
      method: 'POST', body: JSON.stringify(input),
    }, false);
  },
  login(input: { email: string; password: string }) {
    return apiRequest<ApiEnvelope<{ user: StaffProfile; nextStep: string }>>('/auth/staff/login', {
      method: 'POST', body: JSON.stringify(input),
    }, false);
  },
  logout() {
    return apiRequest<ApiEnvelope<null>>('/auth/staff/logout', { method: 'POST', body: JSON.stringify({}) }, false);
  },
  me() {
    return apiRequest<ApiEnvelope<StaffProfile>>('/auth/staff/me');
  },
  ownerStatus() {
    return apiRequest<ApiEnvelope<{ initialized: boolean; available: boolean }>>('/auth/owner/status', {}, false);
  },
  bootstrapOwner(input: { firstName: string; lastName: string; email: string; password: string; setupSecret: string }) {
    const { setupSecret, ...body } = input;
    return apiRequest<ApiEnvelope<{ id: string; firstName: string; lastName: string; email: string }>>('/auth/owner/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-owner-setup-secret': setupSecret },
      body: JSON.stringify(body),
    }, false);
  },
  pending() {
    return apiRequest<ApiEnvelope<PendingStaff[]>>('/auth/staff/pending');
  },
  roles() {
    return apiRequest<ApiEnvelope<StaffRole[]>>('/auth/staff/roles');
  },
  assignRoles(userId: string, roleCodes: string[]) {
    return apiRequest<ApiEnvelope<StaffProfile>>(`/auth/staff/${userId}/roles`, {
      method: 'PATCH', body: JSON.stringify({ roleCodes }),
    });
  },
};
