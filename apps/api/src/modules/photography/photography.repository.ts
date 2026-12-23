import { prisma } from '../../database/prisma.js';
import type {
  CreatePhotographySessionInput,
  RequestMetadata,
  UpdatePhotographySessionStatusInput,
} from './photography.types.js';

const sessionInclude = {
  booking: {
    include: {
      client: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
        },
      },
      package: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
  },
  photographer: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
    },
  },
  assignedBy: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
    },
  },
} as const;

export async function listPhotographySessions() {
  return prisma.photographySession.findMany({
    include: sessionInclude,
    orderBy: [
      { scheduledAt: 'asc' },
      { createdAt: 'desc' },
    ],
  });
}

export async function listMyPhotographySessions(photographerId: string) {
  return prisma.photographySession.findMany({
    where: { photographerId },
    include: sessionInclude,
    orderBy: [
      { scheduledAt: 'asc' },
      { createdAt: 'desc' },
    ],
  });
}

export async function listEligiblePhotographers() {
  return prisma.user.findMany({
    where: {
      status: 'ACTIVE',
      roles: {
        some: {
          role: {
            isActive: true,
            permissions: {
              some: {
                permission: { code: 'sessions.update_own' },
              },
            },
          },
        },
      },
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
    },
    orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
  });
}

export async function createPhotographySession(input: {
  actorId: string;
  data: CreatePhotographySessionInput;
  metadata: RequestMetadata;
}) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.data.bookingId },
      select: {
        id: true,
        reference: true,
        status: true,
      },
    });

    if (!booking) return { kind: 'BOOKING_NOT_FOUND' as const };
    if (booking.status === 'CANCELLED' || booking.status === 'COMPLETED') {
      return { kind: 'BOOKING_CLOSED' as const };
    }
    if (booking.status === 'ON_HOLD') {
      return { kind: 'BOOKING_ON_HOLD' as const };
    }

    const photographer = await tx.user.findFirst({
      where: {
        id: input.data.photographerId,
        status: 'ACTIVE',
        roles: {
          some: {
            role: {
              isActive: true,
              permissions: {
                some: {
                  permission: { code: 'sessions.update_own' },
                },
              },
            },
          },
        },
      },
      select: { id: true },
    });

    if (!photographer) return { kind: 'PHOTOGRAPHER_NOT_ELIGIBLE' as const };

    const scheduledAt = new Date(input.data.scheduledAt);
    const proposedStart = scheduledAt.getTime();
    const proposedEnd = proposedStart + input.data.durationMinutes * 60_000;
    const nearbySessions = await tx.photographySession.findMany({
      where: {
        photographerId: photographer.id,
        status: { notIn: ['CANCELLED', 'COMPLETED'] },
        // The maximum permitted session length is 12 hours, so this range
        // includes every existing session that could overlap the new one.
        scheduledAt: {
          gte: new Date(proposedStart - 12 * 60 * 60_000),
          lt: new Date(proposedEnd),
        },
      },
      select: { scheduledAt: true, durationMinutes: true },
    });

    const hasTimeConflict = nearbySessions.some((existing) => {
      if (!existing.scheduledAt) return false;
      const existingStart = existing.scheduledAt.getTime();
      const existingEnd = existingStart + existing.durationMinutes * 60_000;
      return proposedStart < existingEnd && existingStart < proposedEnd;
    });

    if (hasTimeConflict) return { kind: 'PHOTOGRAPHER_TIME_CONFLICT' as const };

    const session = await tx.photographySession.create({
      data: {
        bookingId: booking.id,
        photographerId: photographer.id,
        assignedById: input.actorId,
        scheduledAt,
        durationMinutes: input.data.durationMinutes,
        location: input.data.location?.trim() || null,
        notes: input.data.notes?.trim() || null,
        status: 'SCHEDULED',
      },
      include: sessionInclude,
    });

    if (booking.status !== 'IN_PROGRESS' && booking.status !== 'SCHEDULED') {
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'SCHEDULED' },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'PHOTOGRAPHY_SESSION.ASSIGNED',
        entityType: 'PHOTOGRAPHY_SESSION',
        entityId: session.id,
        metadata: {
          bookingId: booking.id,
          bookingReference: booking.reference,
          photographerId: photographer.id,
          scheduledAt: scheduledAt.toISOString(),
          location: session.location,
        },
        ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
        ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
      },
    });

    return { kind: 'OK' as const, data: session };
  });
}


export async function updatePhotographySessionStatus(input: {
  sessionId: string;
  actorId: string;
  data: UpdatePhotographySessionStatusInput;
  metadata: RequestMetadata;
}) {
  return prisma.$transaction(async (tx) => {
    const session = await tx.photographySession.findUnique({
      where: { id: input.sessionId },
      select: {
        id: true,
        bookingId: true,
        photographerId: true,
        status: true,
      },
    });

    if (!session) {
      return { kind: 'NOT_FOUND' as const };
    }

    const actor = await tx.user.findUnique({
      where: { id: input.actorId },
      select: {
        status: true,
        roles: {
          select: {
            role: {
              select: {
                isActive: true,
                permissions: {
                  select: {
                    permission: { select: { code: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!actor || actor.status !== 'ACTIVE') {
      return { kind: 'FORBIDDEN' as const };
    }

    const permissionCodes = new Set(
      actor.roles
        .filter(({ role }) => role.isActive)
        .flatMap(({ role }) =>
          role.permissions.map(({ permission }) => permission.code),
        ),
    );

    const isManager = permissionCodes.has('sessions.manage');

    const isAssignedPhotographer =
      session.photographerId === input.actorId &&
      permissionCodes.has('sessions.update_own');

    if (!isManager && !isAssignedPhotographer) {
      return { kind: 'FORBIDDEN' as const };
    }

    // Only an authorised manager can cancel a photography session.
    if (input.data.status === 'CANCELLED' && !isManager) {
      return { kind: 'FORBIDDEN' as const };
    }

    // Photography completion is deliberately excluded here.
    // The raw-photo batch submission service is responsible for
    // automatically completing the assignment.
    const allowedTransitions: Record<string, string[]> = {
      SCHEDULED: ['IN_PROGRESS', 'CANCELLED'],
      CONFIRMED: ['IN_PROGRESS', 'CANCELLED'],
      IN_PROGRESS: [],
      COMPLETED: [],
      CANCELLED: [],
    };

    if (!allowedTransitions[session.status]?.includes(input.data.status)) {
      return {
        kind: 'INVALID_TRANSITION' as const,
        currentStatus: session.status,
      };
    }

    const now = new Date();

    // Conditional update protects against simultaneous status changes.
    const updatedCount = await tx.photographySession.updateMany({
      where: {
        id: session.id,
        status: session.status,
      },
      data: {
        status: input.data.status,
        ...(input.data.status === 'IN_PROGRESS'
          ? { startedAt: now }
          : {}),
      },
    });

    if (updatedCount.count !== 1) {
      const latest = await tx.photographySession.findUnique({
        where: { id: session.id },
        select: { status: true },
      });

      return {
        kind: 'INVALID_TRANSITION' as const,
        currentStatus: latest?.status ?? session.status,
      };
    }

    const updated = await tx.photographySession.findUnique({
      where: { id: session.id },
      include: sessionInclude,
    });

    if (!updated) {
      return { kind: 'NOT_FOUND' as const };
    }

    // Starting photography moves the overall booking into production.
    // Completing photography does not complete the customer's booking.
    if (input.data.status === 'IN_PROGRESS') {
      await tx.booking.updateMany({
        where: {
          id: session.bookingId,
          status: {
            in: [
              'RECEIVED',
              'REQUESTED',
              'UNDER_REVIEW',
              'CONFIRMED',
              'SCHEDULED',
            ],
          },
        },
        data: { status: 'IN_PROGRESS' },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: `PHOTOGRAPHY_SESSION.${input.data.status}`,
        entityType: 'PHOTOGRAPHY_SESSION',
        entityId: session.id,
        metadata: {
          bookingId: session.bookingId,
          previousStatus: session.status,
          newStatus: input.data.status,
          ...(input.data.reason
            ? { reason: input.data.reason }
            : {}),
        },
        ...(input.metadata.ipAddress
          ? { ipAddress: input.metadata.ipAddress }
          : {}),
        ...(input.metadata.userAgent
          ? { userAgent: input.metadata.userAgent }
          : {}),
      },
    });

    return {
      kind: 'OK' as const,
      data: updated,
    };
  });
}

