import { prisma } from '../../database/prisma.js';
import type {
  CreateRoleInput,
  RequestMetadata,
  ReplaceRolePermissionsInput,
  UpdateRoleInput,
} from './roles.types.js';

const roleInclude = {
  permissions: {
    include: { permission: { select: { code: true, module: true, action: true, description: true } } },
  },
  _count: { select: { users: true } },
} as const;

type RoleRecord = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  _count: { users: number };
  permissions: Array<{
    permission: { code: string; module: string; action: string; description: string | null };
  }>;
};

function shapeRole(role: RoleRecord) {
  return {
    id: role.id,
    code: role.code,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    isActive: role.isActive,
    userCount: role._count.users,
    permissions: role.permissions
      .map(({ permission }) => permission)
      .sort((a, b) => a.module.localeCompare(b.module) || a.action.localeCompare(b.action) || a.code.localeCompare(b.code)),
  };
}

export async function listRoles() {
  const roles = await prisma.role.findMany({
    include: roleInclude,
    orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
  });
  return roles.map(shapeRole);
}

export async function listPermissionCatalog() {
  return prisma.permission.findMany({
    select: { id: true, code: true, module: true, action: true, description: true },
    orderBy: [{ module: 'asc' }, { action: 'asc' }, { code: 'asc' }],
  });
}

export async function roleCodeExists(code: string) {
  return Boolean(await prisma.role.findUnique({ where: { code }, select: { id: true } }));
}

export async function createCustomRole(input: {
  code: string;
  actorId: string;
  data: CreateRoleInput;
  metadata: RequestMetadata;
}) {
  return prisma.$transaction(async (tx) => {
    const role = await tx.role.create({
      data: {
        code: input.code,
        name: input.data.name,
        description: input.data.description ?? null,
        isSystem: false,
        isActive: true,
      },
      include: roleInclude,
    });

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'ROLE.CREATED',
        entityType: 'ROLE',
        entityId: role.id,
        metadata: { code: role.code, name: role.name },
        ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
        ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
      },
    });

    return shapeRole(role);
  });
}

export async function updateRoleDetails(input: {
  roleId: string;
  actorId: string;
  data: UpdateRoleInput;
  metadata: RequestMetadata;
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.role.findUnique({
      where: { id: input.roleId },
      select: { id: true, code: true, name: true, description: true },
    });
    if (!existing) return { kind: 'NOT_FOUND' as const };
    if (existing.code === 'OWNER') return { kind: 'OWNER_PROTECTED' as const };

    const updated = await tx.role.update({
      where: { id: input.roleId },
      data: {
        ...(input.data.name !== undefined ? { name: input.data.name } : {}),
        ...(input.data.description !== undefined ? { description: input.data.description } : {}),
      },
      include: roleInclude,
    });

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'ROLE.DETAILS_UPDATED',
        entityType: 'ROLE',
        entityId: updated.id,
        metadata: {
          code: updated.code,
          previousName: existing.name,
          newName: updated.name,
          previousDescription: existing.description,
          newDescription: updated.description,
        },
        ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
        ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
      },
    });

    return { kind: 'OK' as const, data: shapeRole(updated) };
  });
}

export async function replaceRolePermissions(input: {
  roleId: string;
  actorId: string;
  permissionCodes: ReplaceRolePermissionsInput['permissionCodes'];
  metadata: RequestMetadata;
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.role.findUnique({
      where: { id: input.roleId },
      select: {
        id: true,
        code: true,
        permissions: { select: { permission: { select: { code: true } } } },
      },
    });
    if (!existing) return { kind: 'NOT_FOUND' as const };
    if (existing.code === 'OWNER') return { kind: 'OWNER_PROTECTED' as const };

    const permissions = await tx.permission.findMany({
      where: { code: { in: input.permissionCodes } },
      select: { id: true, code: true },
    });
    if (permissions.length !== input.permissionCodes.length) return { kind: 'INVALID_PERMISSIONS' as const };

    const actorIsOwner = Boolean(await tx.userRole.findFirst({
      where: { userId: input.actorId, role: { code: 'OWNER', isActive: true } },
      select: { userId: true },
    }));
    const privilegedCodes = new Set([
      'roles.manage',
      'users.roles.assign',
      'users.access.manage',
      'users.suspend',
      'settings.manage',
    ]);
    const requestedPrivileged = input.permissionCodes.filter((code) => privilegedCodes.has(code));
    if (!actorIsOwner && requestedPrivileged.length > 0) {
      return { kind: 'PRIVILEGED_PERMISSION_PROTECTED' as const };
    }

    const assignedUsers = await tx.userRole.findMany({
      where: { roleId: input.roleId },
      select: { userId: true },
    });

    await tx.rolePermission.deleteMany({ where: { roleId: input.roleId } });
    if (permissions.length > 0) {
      await tx.rolePermission.createMany({
        data: permissions.map((permission) => ({ roleId: input.roleId, permissionId: permission.id })),
      });
    }

    // Force affected staff to refresh their session and permissions on next sign-in.
    if (assignedUsers.length > 0) {
      await tx.refreshSession.updateMany({
        where: { userId: { in: assignedUsers.map(({ userId }) => userId) }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'ROLE.PERMISSIONS_UPDATED',
        entityType: 'ROLE',
        entityId: input.roleId,
        metadata: {
          code: existing.code,
          previousPermissionCodes: existing.permissions.map(({ permission }) => permission.code),
          newPermissionCodes: input.permissionCodes,
        },
        ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
        ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
      },
    });

    const updated = await tx.role.findUnique({ where: { id: input.roleId }, include: roleInclude });
    if (!updated) return { kind: 'NOT_FOUND' as const };
    return { kind: 'OK' as const, data: shapeRole(updated) };
  });
}
