import { AppError } from '../../common/errors/app-error.js';
import { listStaffAccounts, replaceStaffRoles, changeStaffStatus } from './users.repository.js';
import type { RequestMetadata, StaffDirectoryQuery } from './users.types.js';
import type { UpdateStaffRolesInput, UpdateStaffStatusInput } from './users.schema.js';

export function getStaffDirectory(query: StaffDirectoryQuery) {
  return listStaffAccounts(query);
}

export async function updateStaffRoles(userId: string, actorId: string, input: UpdateStaffRolesInput, metadata: RequestMetadata) {
  if (userId === actorId) throw new AppError('You cannot change your own roles from the staff directory.', 409);
  const result = await replaceStaffRoles({ userId, assignedById: actorId, roleCodes: input.roleCodes, metadata });
  switch (result.kind) {
    case 'NOT_FOUND': throw new AppError('Staff account not found.', 404);
    case 'OWNER_PROTECTED': throw new AppError('The owner account is protected and cannot be changed here.', 403);
    case 'STATUS_CONFLICT': throw new AppError('Only active or suspended staff accounts can be managed here. Use Staff Approvals for pending registrations.', 409);
    case 'INVALID_ROLES': throw new AppError('One or more selected roles are unavailable. Refresh the page and try again.', 422);
    case 'OK': return result.data;
  }
}

export async function updateStaffStatus(userId: string, actorId: string, input: UpdateStaffStatusInput, metadata: RequestMetadata) {
  const result = await changeStaffStatus({ userId, actorId, status: input.status, metadata });
  switch (result.kind) {
    case 'NOT_FOUND': throw new AppError('Staff account not found.', 404);
    case 'OWNER_PROTECTED': throw new AppError('The owner account cannot be suspended or changed here.', 403);
    case 'SELF_CHANGE': throw new AppError('You cannot suspend your own account.', 409);
    case 'STATUS_CONFLICT': throw new AppError('Only active or suspended staff accounts can be changed here.', 409);
    case 'ROLE_REQUIRED': throw new AppError('Assign at least one staff role before reactivating this account.', 409);
    case 'OK': return result.data;
  }
}
