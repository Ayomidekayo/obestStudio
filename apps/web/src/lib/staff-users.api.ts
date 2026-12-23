import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export type ManagedStaffStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING_APPROVAL' | 'DISABLED' | 'INVITED';

export interface ManagedStaff {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  status: ManagedStaffStatus;
  createdAt: string;
  lastLoginAt: string | null;
  roles: Array<{ code: string; name: string }>;
  isOwner: boolean;
}

export interface StaffDirectoryResult {
  items: ManagedStaff[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  summary: { total: number; active: number; suspended: number; pendingApproval: number; disabled: number; invited: number };
}

export interface StaffDirectoryFilters {
  search?: string;
  status?: 'ALL' | ManagedStaffStatus;
  page?: number;
  pageSize?: number;
}

export const staffUsersApi = {
  list(filters: StaffDirectoryFilters = {}) {
    const params = new URLSearchParams();
    if (filters.search) params.set('search', filters.search);
    if (filters.status && filters.status !== 'ALL') params.set('status', filters.status);
    params.set('page', String(filters.page ?? 1));
    params.set('pageSize', String(filters.pageSize ?? 12));
    return apiRequest<ApiEnvelope<StaffDirectoryResult>>(`/users?${params.toString()}`);
  },
  updateRoles(userId: string, roleCodes: string[]) {
    return apiRequest<ApiEnvelope<ManagedStaff>>(`/users/${userId}/roles`, {
      method: 'PATCH',
      body: JSON.stringify({ roleCodes }),
    });
  },
  updateStatus(userId: string, status: 'ACTIVE' | 'SUSPENDED') {
    return apiRequest<ApiEnvelope<ManagedStaff>>(`/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },
};
