import { AppError } from '../../common/errors/app-error.js';
import { prisma } from '../../database/prisma.js';
import type { CreatePublicBookingInput, GuestBookingFinancialSnapshot } from './public.types.js';

export function findActivePackages() {
  return prisma.studioPackage.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
}

export function findVisibleCoupons(now: Date) {
  return prisma.coupon.findMany({
    where: { isActive: true, isPublic: true, startsAt: { lte: now }, endsAt: { gte: now } },
    include: { packageItems: { include: { package: { select: { slug: true } } } } },
    orderBy: { createdAt: 'desc' },
  });
}

export function findActiveAnnouncements(now: Date) {
  return prisma.seasonalAnnouncement.findMany({
    where: { isActive: true, showOnHomepage: true, startsAt: { lte: now }, endsAt: { gte: now } },
    orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
  });
}

export function findActivePackage(packageId: string) {
  return prisma.studioPackage.findFirst({ where: { id: packageId, isActive: true } });
}

export function findCouponByCode(code: string) {
  return prisma.coupon.findUnique({ where: { code }, include: { packageItems: { select: { packageId: true } } } });
}

export function createGuestBooking(input: CreatePublicBookingInput, bookingData: GuestBookingFinancialSnapshot) {
  return prisma.$transaction(async (transaction) => {
    let client = await transaction.client.findFirst({ where: { phone: input.phone } });
    if (!client && input.email) client = await transaction.client.findFirst({ where: { email: input.email } });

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
        data: { firstName: input.firstName, lastName: input.lastName, email: input.email ?? null, phone: input.phone },
      });
    }

    const paymentMethod = bookingData.paymentMethod;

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
        preferredDate: input.preferredDate ? new Date(input.preferredDate) : null,
        occasion: input.occasion,
        serviceLocation: input.serviceLocation || null,
        notes: input.notes ?? null,
        ...(bookingData.paymentReference && paymentMethod ? {
          payments: {
            create: {
              reference: bookingData.paymentReference,
              // A manual-transfer payment has no gateway/provider reference yet.
              providerReference: paymentMethod === 'PAYSTACK' ? bookingData.paymentReference : null,
              method: paymentMethod,
              status: 'PENDING',
              amountKobo: bookingData.amountDueNowKobo,
              currency: 'NGN',
              gateway: paymentMethod === 'PAYSTACK' ? 'PAYSTACK' : 'MANUAL_BANK_TRANSFER',
              metadata: {
                bookingReference: bookingData.reference,
                ...(bookingData.bankTransferSnapshot ? {
                  bankTransferSnapshot: {
                    bankName: bookingData.bankTransferSnapshot.bankName,
                    accountName: bookingData.bankTransferSnapshot.accountName,
                    accountNumber: bookingData.bankTransferSnapshot.accountNumber,
                    instructions: bookingData.bankTransferSnapshot.instructions,
                  },
                } : {}),
              },
              receiptUploadTokenHash: bookingData.receiptUploadTokenHash,
              receiptUploadTokenExpiresAt: bookingData.receiptUploadTokenExpiresAt,
            },
          },
        } : {}),
      },
      include: { payments: true },
    });
  });
}

export function findPaymentByReference(reference: string) {
  return prisma.payment.findUnique({ where: { reference }, include: { booking: true } });
}

export function markPaymentSuccessful(reference: string, paidAt: Date) {
  return prisma.$transaction(async (transaction) => {
    const payment = await transaction.payment.findUnique({ where: { reference }, include: { booking: true } });
    if (!payment) throw new AppError('Payment reference was not found.', 404);
    if (payment.status === 'SUCCESS') {
      return transaction.booking.findUnique({ where: { id: payment.bookingId }, select: { reference: true, totalKobo: true, amountPaidKobo: true, paymentStatus: true } });
    }

    const updated = await transaction.payment.updateMany({
      where: { id: payment.id, status: { not: 'SUCCESS' } },
      data: { status: 'SUCCESS', paidAt },
    });

    if (updated.count === 1) {
      const updatedBooking = await transaction.booking.update({
        where: { id: payment.bookingId },
        data: { amountPaidKobo: { increment: payment.amountKobo } },
        select: { id: true, amountPaidKobo: true, totalKobo: true },
      });
      await transaction.booking.update({
        where: { id: payment.bookingId },
        data: { paymentStatus: updatedBooking.amountPaidKobo >= updatedBooking.totalKobo ? 'PAID' : 'PARTIALLY_PAID' },
      });
    }

    return transaction.booking.findUnique({
      where: { id: payment.bookingId },
      select: { reference: true, totalKobo: true, amountPaidKobo: true, paymentStatus: true },
    });
  });
}

export function markPaymentFailed(reference: string, failureReason: string) {
  return prisma.payment.updateMany({
    where: { reference, status: { not: 'SUCCESS' } },
    data: { status: 'FAILED', failureReason: failureReason.slice(0, 500) },
  });
}
