import { prisma } from '../../database/prisma.js';
import type { Prisma } from '../../generated/prisma/client.ts';
import type { UpdateStaffRolesInput, UpdateStaffStatusInput } from './users.schema.ts';
import type { RequestMetadata, StaffDirectoryQuery } from './users.types.ts';


const staffSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  status: true,
  createdAt: true,
  lastLoginAt: true,
  roles: {
    where: { role: { isActive: true } },
    select: { role: { select: { code: true, name: true } } },
    orderBy: { assignedAt: 'asc' as const },
  },
} as const;

function buildWhere(query: StaffDirectoryQuery): Prisma.UserWhereInput {
  const clauses: Prisma.UserWhereInput[] = [
    { NOT: { roles: { some: { role: { code: 'CLIENT' } } } } },
  ];

  if (query.status !== 'ALL') clauses.push({ status: query.status });
  if (query.role) clauses.push({ roles: { some: { role: { code: query.role, isActive: true } } } });
  if (query.search) {
    clauses.push({
      OR: [
        { firstName: { contains: query.search, mode: 'insensitive' } },
        { lastName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
      ],
    });
  }

  return { AND: clauses };
}
export async function listStaffAccounts(query: StaffDirectoryQuery) {
  const where = buildWhere(query);
  const skip = (query.page - 1) * query.pageSize;

  const [items, total, statusGroups] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: staffSelect,
      orderBy: [{ createdAt: 'desc' }, { lastName: 'asc' }],
      skip,
      take: query.pageSize,
    }),

    prisma.user.count({ where }),

    prisma.user.groupBy({
      by: ['status'],
      where,
      orderBy: {
        status: 'asc',
      },
      _count: {
        _all: true,
      },
    }),
  ]);

  const statusCounts = {
    ACTIVE: 0,
    SUSPENDED: 0,
    PENDING_APPROVAL: 0,
    DISABLED: 0,
    INVITED: 0,
  };

  for (const group of statusGroups) {
    const count = group._count;

    statusCounts[group.status] =
      typeof count === 'object' && count !== null
        ? count._all ?? 0
        : 0;
  }

  return {
    items: items.map((user) => ({
      ...user,
      roles: user.roles.map(({ role }) => role),
      isOwner: user.roles.some(({ role }) => role.code === 'OWNER'),
    })),

    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },

    summary: {
      total,
      active: statusCounts.ACTIVE,
      suspended: statusCounts.SUSPENDED,
      pendingApproval: statusCounts.PENDING_APPROVAL,
      disabled: statusCounts.DISABLED,
      invited: statusCounts.INVITED,
    },
  };
}

export async function replaceStaffRoles(input: {
  userId: string;
  assignedById: string;
  roleCodes: UpdateStaffRolesInput['roleCodes'];
  metadata: RequestMetadata;
}) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        email: true,
        status: true,
        roles: { select: { role: { select: { code: true, isActive: true } } } },
      },
    });
    if (!target) return { kind: 'NOT_FOUND' as const };
    if (target.roles.some(({ role }) => role.code === 'OWNER')) return { kind: 'OWNER_PROTECTED' as const };
    if (target.status !== 'ACTIVE' && target.status !== 'SUSPENDED') return { kind: 'STATUS_CONFLICT' as const };

    const roles = await tx.role.findMany({
      where: { code: { in: input.roleCodes, notIn: ['OWNER', 'CLIENT'] }, isActive: true },
      select: { id: true, code: true },
    });
    if (roles.length !== input.roleCodes.length) return { kind: 'INVALID_ROLES' as const };

    await tx.userRole.deleteMany({ where: { userId: input.userId } });
    await tx.userRole.createMany({
      data: roles.map((role) => ({ userId: input.userId, roleId: role.id, assignedById: input.assignedById })),
    });
    await tx.refreshSession.updateMany({
      where: { userId: input.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        actorId: input.assignedById,
        action: 'STAFF.ROLES_UPDATED',
        entityType: 'USER',
        entityId: input.userId,
        metadata: { email: target.email, roleCodes: roles.map((role) => role.code) },
        ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
        ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
      },
    });

    const updated = await tx.user.findUnique({ where: { id: input.userId }, select: staffSelect });
    if (!updated) return { kind: 'NOT_FOUND' as const };
    return {
      kind: 'OK' as const,
      data: { ...updated, roles: updated.roles.map(({ role }) => role), isOwner: false },
    };
  });
}

export async function changeStaffStatus(input: {
  userId: string;
  actorId: string;
  status: UpdateStaffStatusInput['status'];
  metadata: RequestMetadata;
}) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        email: true,
        status: true,
        roles: { select: { role: { select: { code: true, isActive: true } } } },
      },
    });
    if (!target) return { kind: 'NOT_FOUND' as const };
    if (target.roles.some(({ role }) => role.code === 'OWNER')) return { kind: 'OWNER_PROTECTED' as const };
    if (target.id === input.actorId) return { kind: 'SELF_CHANGE' as const };
    if (target.status !== 'ACTIVE' && target.status !== 'SUSPENDED') return { kind: 'STATUS_CONFLICT' as const };
    if (input.status === 'ACTIVE' && !target.roles.some(({ role }) => role.isActive && role.code !== 'CLIENT')) return { kind: 'ROLE_REQUIRED' as const };

    if (target.status === input.status) {
      const unchanged = await tx.user.findUnique({ where: { id: input.userId }, select: staffSelect });
      if (!unchanged) return { kind: 'NOT_FOUND' as const };
      return {
        kind: 'OK' as const,
        changed: false,
        data: { ...unchanged, roles: unchanged.roles.map(({ role }) => role), isOwner: false },
      };
    }

    await tx.user.update({ where: { id: input.userId }, data: { status: input.status } });
    if (input.status === 'SUSPENDED') {
      await tx.refreshSession.updateMany({
        where: { userId: input.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.status === 'SUSPENDED' ? 'STAFF.ACCOUNT_SUSPENDED' : 'STAFF.ACCOUNT_REACTIVATED',
        entityType: 'USER',
        entityId: input.userId,
        metadata: { email: target.email, previousStatus: target.status, newStatus: input.status },
        ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
        ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
      },
    });

    const updated = await tx.user.findUnique({ where: { id: input.userId }, select: staffSelect });
    if (!updated) return { kind: 'NOT_FOUND' as const };
    return {
      kind: 'OK' as const,
      changed: true,
      data: { ...updated, roles: updated.roles.map(({ role }) => role), isOwner: false },
    };
  });
}
