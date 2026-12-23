import { prisma } from '../../database/prisma.js';
import type {
  CreatePublicBookingInput,
  GuestBookingFinancialSnapshot,
} from './public.types.js';

export function findActivePackages() {
  return prisma.studioPackage.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
}

export function findVisibleCoupons(now: Date) {
  return prisma.coupon.findMany({
    where: {
      isActive: true,
      isPublic: true,
      startsAt: { lte: now },
      endsAt: { gte: now },
    },
    include: {
      packageItems: {
        include: { package: { select: { slug: true } } },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export function findActiveAnnouncements(now: Date) {
  return prisma.seasonalAnnouncement.findMany({
    where: {
      isActive: true,
      showOnHomepage: true,
      startsAt: { lte: now },
      endsAt: { gte: now },
    },
    orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
  });
}

export function findActivePackage(packageId: string) {
  return prisma.studioPackage.findFirst({
    where: { id: packageId, isActive: true },
  });
}

export function findCouponByCode(code: string) {
  return prisma.coupon.findUnique({
    where: { code },
    include: {
      packageItems: { select: { packageId: true } },
    },
  });
}

export function createGuestBooking(
  input: CreatePublicBookingInput,
  bookingData: GuestBookingFinancialSnapshot,
) {
  return prisma.$transaction(async (transaction) => {
    // A guest customer is a Client record, not a User account.
    let client = await transaction.client.findFirst({
      where: { phone: input.phone },
    });

    if (!client && input.email) {
      client = await transaction.client.findFirst({
        where: { email: input.email },
      });
    }

    if (client) {
      client = await transaction.client.update({
        where: { id: client.id },
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email ?? client.email,
          phone: input.phone,
        },
      });
    } else {
      client = await transaction.client.create({
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email ?? null,
          phone: input.phone,
        },
      });
    }

    return transaction.booking.create({
      data: {
        reference: bookingData.reference,
        clientId: client.id,
        packageId: bookingData.packageId,
        couponId: bookingData.couponId,
        packageNameSnapshot: bookingData.packageNameSnapshot,
        packagePriceKobo: bookingData.packagePriceKobo,
        discountKobo: bookingData.discountKobo,
        totalKobo: bookingData.totalKobo,
        couponCodeSnapshot: bookingData.couponCodeSnapshot,
        paymentPlan: bookingData.paymentPlan,
        amountDueNowKobo: bookingData.amountDueNowKobo,
        preferredDate: input.preferredDate ? new Date(input.preferredDate) : null,
        occasion: input.occasion,
        notes: input.notes ?? null,
      },
    });
  });
}
