import { prisma } from '../../database/prisma.js';
import type { BookingListQuery, UpdateBookingStatusInput } from './bookings.schema.js';

export function listBookings(query: BookingListQuery) {
  const search = query.search?.trim();
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(search ? {
      OR: [
        { reference: { contains: search, mode: 'insensitive' as const } },
        { occasion: { contains: search, mode: 'insensitive' as const } },
        { client: { is: { firstName: { contains: search, mode: 'insensitive' as const } } } },
        { client: { is: { lastName: { contains: search, mode: 'insensitive' as const } } } },
        { client: { is: { email: { contains: search, mode: 'insensitive' as const } } } },
        { client: { is: { phone: { contains: search, mode: 'insensitive' as const } } } },
      ],
    } : {}),
  };
  return Promise.all([
    prisma.booking.findMany({
      where,
      include: {
        client: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        package: { select: { id: true, name: true, slug: true } },
        payments: { select: { id: true, reference: true, method: true, status: true, amountKobo: true, paidAt: true, createdAt: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.booking.count({ where }),
  ]);
}

export function findBookingById(id: string) {
  return prisma.booking.findUnique({
    where: { id },
    include: {
      client: true,
      package: { select: { id: true, name: true, slug: true, category: true } },
      payments: { orderBy: { createdAt: 'desc' } },
    },
  });
}

export function updateBookingStatus(id: string, status: UpdateBookingStatusInput['status'], actorId: string, note?: string) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.update({ where: { id }, data: { status } });
    await tx.auditLog.create({
      data: {
        actorId,
        action: 'booking.status.updated',
        entityType: 'Booking',
        entityId: id,
        metadata: { status, note: note ?? null, bookingReference: booking.reference },
      },
    });
    return booking;
  });
}
