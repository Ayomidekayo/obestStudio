import { prisma } from '../../database/prisma.js';
import type { RequestMetadata } from './auth.types.js';

const authUserInclude = {
  roles: {
    where: { role: { isActive: true } },
    include: {
      role: {
        include: { permissions: { include: { permission: { select: { code: true } } } } },
      },
    },
  },
} as const;

export function findUserByEmail(email: string) {
  return prisma.user.findUnique({ where: { email }, include: authUserInclude });
}

export function findUserWithAuthData(userId: string) {
  return prisma.user.findFirst({
    where: { id: userId, status: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
    include: authUserInclude,
  });
}

export function findCurrentUserStatus(userId: string) {
  return prisma.user.findUnique({ where: { id: userId }, select: { id: true, status: true } });
}

export function hasOwnerAccount() {
  return prisma.user.findFirst({ where: { roles: { some: { role: { code: 'OWNER' } } } }, select: { id: true } });
}

export async function createPendingStaff(input: {
  firstName: string; lastName: string; email: string; phone?: string; passwordHash: string;
}) {
  return prisma.user.create({
    data: {
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      ...(input.phone ? { phone: input.phone } : {}),
      passwordHash: input.passwordHash,
      status: 'PENDING_APPROVAL',
    },
    select: { id: true, firstName: true, lastName: true, email: true, phone: true, status: true, createdAt: true },
  });
}

export async function createOwner(input: {
  firstName: string; lastName: string; email: string; passwordHash: string; metadata: RequestMetadata;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(731904221::bigint)`;
    const owner = await tx.user.findFirst({ where: { roles: { some: { role: { code: 'OWNER' } } } }, select: { id: true } });
    if (owner) return null;

    const user = await tx.user.create({
      data: {
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        passwordHash: input.passwordHash,
        status: 'ACTIVE',
        roles: { create: { role: { connect: { code: 'OWNER' } } } },
      },
      select: { id: true, firstName: true, lastName: true, email: true, status: true },
    });

    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: 'AUTH.OWNER_BOOTSTRAPPED',
        entityType: 'USER',
        entityId: user.id,
        metadata: { email: user.email },
        ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
        ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
      },
    });
    return user;
  });
}

export function createRefreshSession(input: { userId: string; tokenHash: string; expiresAt: Date; metadata: RequestMetadata }) {
  return prisma.refreshSession.create({
    data: {
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
      ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
    },
  });
}

export function findRefreshSessionByHash(tokenHash: string) {
  return prisma.refreshSession.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true, status: true } } },
  });
}

export async function rotateRefreshSession(input: {
  sessionId: string; userId: string; oldTokenHash: string; newTokenHash: string; expiresAt: Date; metadata: RequestMetadata;
}) {
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.refreshSession.updateMany({
      where: { id: input.sessionId, userId: input.userId, tokenHash: input.oldTokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() },
    });
    if (claimed.count !== 1) return false;
    await tx.refreshSession.create({
      data: {
        userId: input.userId,
        tokenHash: input.newTokenHash,
        expiresAt: input.expiresAt,
        ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
        ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
      },
    });
    return true;
  });
}

export function revokeRefreshSession(tokenHash: string) {
  return prisma.refreshSession.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
}

export function revokeAllUserSessions(userId: string) {
  return prisma.refreshSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function recordLogin(userId: string, metadata: RequestMetadata) {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } }),
    prisma.auditLog.create({
      data: {
        actorId: userId, action: 'AUTH.STAFF_LOGIN', entityType: 'USER', entityId: userId,
        ...(metadata.ipAddress ? { ipAddress: metadata.ipAddress } : {}),
        ...(metadata.userAgent ? { userAgent: metadata.userAgent } : {}),
      },
    }),
  ]);
}

export async function recordLogout(userId: string | undefined, metadata: RequestMetadata) {
  if (!userId) return;
  await prisma.auditLog.create({
    data: {
      actorId: userId, action: 'AUTH.STAFF_LOGOUT', entityType: 'USER', entityId: userId,
      ...(metadata.ipAddress ? { ipAddress: metadata.ipAddress } : {}),
      ...(metadata.userAgent ? { userAgent: metadata.userAgent } : {}),
    },
  });
}

export function listPendingStaffRegistrations() {
  return prisma.user.findMany({
    where: { status: 'PENDING_APPROVAL' },
    orderBy: { createdAt: 'asc' },
    select: { id: true, firstName: true, lastName: true, email: true, phone: true, status: true, createdAt: true, lastLoginAt: true },
  });
}

export function listAssignableRoles() {
  return prisma.role.findMany({
    where: { isActive: true, code: { notIn: ['OWNER', 'CLIENT'] } },
    orderBy: [{ code: 'asc' }],
    select: { id: true, code: true, name: true, description: true },
  });
}

export async function assignRolesToPendingStaff(input: {
  userId: string; assignedById: string; roleCodes: string[]; metadata: RequestMetadata;
}) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: input.userId }, select: { id: true, status: true, email: true } });
    if (!target) return null;
    if (target.status !== 'PENDING_APPROVAL') return { conflict: true as const };

    const roles = await tx.role.findMany({ where: { code: { in: input.roleCodes }, isActive: true } });
    if (roles.length !== input.roleCodes.length || roles.some((role) => role.code === 'CLIENT' || role.code === 'OWNER')) {
      return { invalidRoles: true as const };
    }

    await tx.userRole.createMany({
      data: roles.map((role) => ({ userId: input.userId, roleId: role.id, assignedById: input.assignedById })),
      skipDuplicates: true,
    });
    await tx.user.update({ where: { id: input.userId }, data: { status: 'ACTIVE' } });
    await tx.auditLog.create({
      data: {
        actorId: input.assignedById,
        action: 'STAFF.ROLES_ASSIGNED',
        entityType: 'USER',
        entityId: input.userId,
        metadata: { email: target.email, roleCodes: roles.map((role) => role.code) },
        ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
        ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
      },
    });
    return tx.user.findUnique({ where: { id: input.userId }, include: authUserInclude });
  });
}
