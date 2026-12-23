import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export interface PermissionEntry {
  id: string;
  code: string;
  module: string;
  action: string;
  description: string | null;
}

export interface ManagedRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  userCount: number;
  permissions: Array<Omit<PermissionEntry, 'id'>>;
}

export const rolesApi = {
  list() {
    return apiRequest<ApiEnvelope<ManagedRole[]>>('/roles');
  },
  permissionCatalog() {
    return apiRequest<ApiEnvelope<PermissionEntry[]>>('/roles/permissions');
  },
  create(input: { name: string; description?: string }) {
    return apiRequest<ApiEnvelope<ManagedRole>>('/roles', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  update(roleId: string, input: { name?: string; description?: string | null }) {
    return apiRequest<ApiEnvelope<ManagedRole>>(`/roles/${roleId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  updatePermissions(roleId: string, permissionCodes: string[]) {
    return apiRequest<ApiEnvelope<ManagedRole>>(`/roles/${roleId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissionCodes }),
    });
  },
};
