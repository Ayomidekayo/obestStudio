export interface RequestMetadata {
  ipAddress?: string;
  userAgent?: string;
}

export interface CreateRoleInput {
  name: string;
  description?: string | null;
}

export interface UpdateRoleInput {
  name?: string;
  description?: string | null;
}

export interface ReplaceRolePermissionsInput {
  permissionCodes: string[];
}
