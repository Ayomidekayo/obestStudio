import { AppError } from '../../common/errors/app-error.js';
import {
  createCustomRole,
  listPermissionCatalog,
  listRoles,
  replaceRolePermissions,
  roleCodeExists,
  updateRoleDetails,
} from './roles.repository.js';
import type {
  CreateRoleInput,
  ReplaceRolePermissionsInput,
  RequestMetadata,
  UpdateRoleInput,
} from './roles.types.js';

function makeCustomRoleCode(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

  if (!slug) throw new AppError('Enter a role name containing letters or numbers.', 400);
  return `CUSTOM_${slug}`;
}

function isPrismaUniqueError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

export function getRoles() {
  return listRoles();
}

export function getPermissionCatalog() {
  return listPermissionCatalog();
}

export async function createRole(actorId: string, input: CreateRoleInput, metadata: RequestMetadata) {
  const code = makeCustomRoleCode(input.name);
  if (await roleCodeExists(code)) {
    throw new AppError('A role with a similar name already exists. Choose a different name.', 409);
  }

  try {
    return await createCustomRole({ code, actorId, data: input, metadata });
  } catch (error) {
    if (isPrismaUniqueError(error)) throw new AppError('A role with a similar name already exists.', 409);
    throw error;
  }
}

export async function updateRole(roleId: string, actorId: string, input: UpdateRoleInput, metadata: RequestMetadata) {
  const result = await updateRoleDetails({ roleId, actorId, data: input, metadata });
  switch (result.kind) {
    case 'NOT_FOUND': throw new AppError('Role not found.', 404);
    case 'OWNER_PROTECTED': throw new AppError('The Owner role is protected and cannot be edited.', 403);
    case 'OK': return result.data;
  }
}

export async function updateRolePermissions(
  roleId: string,
  actorId: string,
  input: ReplaceRolePermissionsInput,
  metadata: RequestMetadata,
) {
  const result = await replaceRolePermissions({
    roleId,
    actorId,
    permissionCodes: input.permissionCodes,
    metadata,
  });
  switch (result.kind) {
    case 'NOT_FOUND': throw new AppError('Role not found.', 404);
    case 'OWNER_PROTECTED': throw new AppError('The Owner role is protected. Its permissions cannot be changed.', 403);
    case 'INVALID_PERMISSIONS': throw new AppError('One or more permissions are no longer available. Refresh and try again.', 422);
    case 'PRIVILEGED_PERMISSION_PROTECTED': throw new AppError('Only the Owner can grant role management, staff access management or settings permissions.', 403);
    case 'OK': return result.data;
  }
}
