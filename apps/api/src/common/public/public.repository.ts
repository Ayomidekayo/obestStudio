import { prisma } from '../../database/prisma.js';
import type { Prisma } from '../../generated/prisma/client.ts';
import type {
  CreatePublicBookingInput,
  GuestBookingFinancialSnapshot,
} from './public.types.js';

/**
 * Normalize metadata into a Prisma-compatible JSON value.
 *
 * This also removes undefined object properties and converts Date
 * values to ISO strings.
 */
function toPrismaJsonValue(value: unknown): Prisma.InputJsonValue {
  const serialized = JSON.stringify(value);

  if (serialized === undefined) {
    throw new Error('Payment metadata must be JSON serializable.');
  }

  return JSON.parse(serialized) as Prisma.InputJsonValue;
}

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
        include: {
          package: {
            select: { slug: true },
          },
        },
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
    orderBy: [
      { priority: 'desc' },
      { createdAt: 'desc' },
    ],
  });
}

export function findActivePackage(packageId: string) {
  return prisma.studioPackage.findFirst({
    where: {
      id: packageId,
      isActive: true,
    },
  });
}

export function findCouponByCode(code: string) {
  return prisma.coupon.findUnique({
    where: { code },
    include: {
      packageItems: {
        select: { packageId: true },
      },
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

    // Create payment metadata only when a payment is being initialized.
    const paymentMetadata = toPrismaJsonValue({
      bookingReference: bookingData.reference,
      ...(bookingData.bankTransferSnapshot != null
        ? {
            bankTransferSnapshot: bookingData.bankTransferSnapshot,
          }
        : {}),
    });

    return transaction.booking.create({
      data: {
        status: 'RECEIVED',

        reference: bookingData.reference,
        clientId: client.id,
        packageId: bookingData.packageId,
        couponId: bookingData.couponId,

        packageNameSnapshot: bookingData.packageNameSnapshot,
        categoryNameSnapshot: bookingData.categoryNameSnapshot,

        packagePriceKobo: bookingData.packagePriceKobo,
        packageDiscountKobo: bookingData.packageDiscountKobo,
        couponDiscountKobo: bookingData.couponDiscountKobo,
        discountKobo: bookingData.discountKobo,
        totalKobo: bookingData.totalKobo,

        couponCodeSnapshot: bookingData.couponCodeSnapshot,

        paymentPlan: bookingData.paymentPlan,
        amountDueNowKobo: bookingData.amountDueNowKobo,

        preferredDate: input.preferredDate
          ? new Date(input.preferredDate)
          : null,

        occasion: input.occasion,
        serviceLocation: input.serviceLocation || null,
        notes: input.notes ?? null,

        ...(bookingData.paymentReference && bookingData.paymentMethod
          ? {
              payments: {
                create: {
                  reference: bookingData.paymentReference,

                  providerReference:
                    bookingData.paymentMethod === 'PAYSTACK'
                      ? bookingData.paymentReference
                      : null,

                  method: bookingData.paymentMethod,
                  status: 'PENDING',

                  amountKobo: bookingData.amountDueNowKobo,
                  currency: 'NGN',
                  gateway: bookingData.paymentMethod,

                  ...(bookingData.receiptUploadTokenHash != null
                    ? {
                        receiptUploadTokenHash:
                          bookingData.receiptUploadTokenHash,
                      }
                    : {}),

                  ...(bookingData.receiptUploadTokenExpiresAt != null
                    ? {
                        receiptUploadTokenExpiresAt:
                          bookingData.receiptUploadTokenExpiresAt,
                      }
                    : {}),

                  metadata: paymentMetadata,
                },
              },
            }
          : {}),
      },
      include: {
        payments: true,
      },
    });
  });
}