// import { randomBytes } from 'node:crypto';
// import { env } from '../../config/env.js';
// import { AppError } from '../../common/errors/app-error.js';
// import {
//   createGuestBooking,
//   findActiveAnnouncements,
//   findActivePackage,
//   findActivePackages,
//   findCouponByCode,
//   findVisibleCoupons,
// } from './public.repository.js';
// import type {
//   CreatePublicBookingInput,
//   CreatePublicBookingResponse,
//   PublicHomepageResponse,
// } from './public.types.js';

// export async function getPublicHomepage(): Promise<PublicHomepageResponse> {
//   const now = new Date();
//   const [packages, coupons, announcements] = await Promise.all([
//     findActivePackages(),
//     findVisibleCoupons(now),
//     findActiveAnnouncements(now),
//   ]);

//   const visibleCoupons = coupons.filter(
//     (coupon) => coupon.maxUses === null || coupon.usedCount < coupon.maxUses,
//   );

//   return {
//     isDemoMode: env.STUDIO_DEMO_MODE,
//     studioName: env.STUDIO_NAME,
//     tagline: env.STUDIO_TAGLINE,
//     packages: packages.map((item) => ({
//       id: item.id,
//       slug: item.slug,
//       name: item.name,
//       category: item.category,
//       tagline: item.tagline,
//       description: item.shortDescription,
//       priceKobo: item.priceKobo,
//       paymentPolicy: item.paymentPolicy,
//       depositPercentage: item.depositPercentage,
//       allowPayLater: item.allowPayLater,
//       includedPhotos: item.includedPhotos,
//       features: item.features,
//       badge: item.badge,
//       isFeatured: item.isFeatured,
//       imageUrl: item.imageUrl,
//     })),
//     coupons: visibleCoupons.map((item) => ({
//       id: item.id,
//       code: item.code,
//       title: item.title,
//       description: item.description,
//       discountType: item.discountType,
//       discountValue: item.discountValue,
//       eligiblePackageSlugs: item.packageItems.map((entry) => entry.package.slug),
//       endsAt: item.endsAt.toISOString(),
//     })),
//     announcements: announcements.map((item) => ({
//       id: item.id,
//       title: item.title,
//       message: item.message,
//       buttonLabel: item.buttonLabel,
//       buttonUrl: item.buttonUrl,
//       displayMode: item.displayMode,
//       theme: item.theme,
//       startsAt: item.startsAt.toISOString(),
//       endsAt: item.endsAt.toISOString(),
//       showOncePerVisitor: item.showOncePerVisitor,
//       celebrationEffectEnabled: item.celebrationEffectEnabled,
//     })),
//   };
// }

// export async function createPublicBookingRequest(
//   input: CreatePublicBookingInput,
// ): Promise<CreatePublicBookingResponse> {
//   const packageItem = await findActivePackage(input.packageId);

//   if (!packageItem) {
//     throw new AppError(
//       'The selected package is not available. Please refresh the page and choose another package.',
//       404,
//     );
//   }

//   let couponId: string | null = null;
//   let couponCodeSnapshot: string | null = null;
//   let discountKobo = 0;

//   if (input.couponCode) {
//     const coupon = await findCouponByCode(input.couponCode);
//     const now = new Date();

//     if (!coupon || !coupon.isActive || coupon.startsAt > now || coupon.endsAt < now) {
//       throw new AppError('This coupon is invalid, inactive or expired.', 400);
//     }

//     if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
//       throw new AppError('This coupon has reached its usage limit.', 400);
//     }

//     const appliesToPackage = coupon.packageItems.length === 0
//       || coupon.packageItems.some((item) => item.packageId === packageItem.id);

//     if (!appliesToPackage) {
//       throw new AppError('This coupon does not apply to the selected package.', 400);
//     }

//     if (
//       coupon.minimumAmountKobo !== null
//       && packageItem.priceKobo < coupon.minimumAmountKobo
//     ) {
//       throw new AppError(
//         'The selected package does not meet the minimum amount for this coupon.',
//         400,
//       );
//     }

//     if (coupon.discountValue <= 0) {
//       throw new AppError('This coupon is not configured with a valid discount.', 400);
//     }

//     if (coupon.discountType === 'PERCENTAGE' && coupon.discountValue > 100) {
//       throw new AppError('This coupon has an invalid percentage discount.', 400);
//     }

//     const rawDiscount = coupon.discountType === 'PERCENTAGE'
//       ? Math.floor((packageItem.priceKobo * coupon.discountValue) / 100)
//       : coupon.discountValue;

//     discountKobo = Math.min(packageItem.priceKobo, Math.max(0, rawDiscount));
//     couponId = coupon.id;
//     couponCodeSnapshot = coupon.code;
//   }

//   const totalKobo = packageItem.priceKobo - discountKobo;

//   // Payment preference is captured at booking time. The amount is calculated
//   // from database prices and coupon rules, never from a client-supplied amount.
//   if (input.paymentPlan === 'PAY_LATER' && !packageItem.allowPayLater) {
//     throw new AppError('Pay-later is not available for this package. Please choose an available payment option.', 400);
//   }

//   if (
//     input.paymentPlan === 'PAY_DEPOSIT_NOW'
//     && packageItem.paymentPolicy === 'FULL_PAYMENT'
//   ) {
//     throw new AppError('This package requires full payment. A deposit-only option is not available.', 400);
//   }

//   if (
//     input.paymentPlan === 'PAY_DEPOSIT_NOW'
//     && (!Number.isInteger(packageItem.depositPercentage)
//       || packageItem.depositPercentage < 1
//       || packageItem.depositPercentage > 99)
//   ) {
//     throw new AppError('The deposit configuration for this package is invalid. Please contact the studio.', 500);
//   }

//   const amountDueNowKobo = input.paymentPlan === 'PAY_IN_FULL_NOW'
//     ? totalKobo
//     : input.paymentPlan === 'PAY_DEPOSIT_NOW'
//       ? Math.min(totalKobo, Math.ceil((totalKobo * packageItem.depositPercentage) / 100))
//       : 0;
//   const datePart = new Date().toISOString().slice(0, 10).replaceAll('-', '');
//   const reference = `STU-${datePart}-${randomBytes(8).toString('hex').toUpperCase()}`;

//   const booking = await createGuestBooking(input, {
//     reference,
//     packageId: packageItem.id,
//     packageNameSnapshot: packageItem.name,
//     packagePriceKobo: packageItem.priceKobo,
//     couponId,
//     couponCodeSnapshot,
//     discountKobo,
//     totalKobo,
//     paymentPlan: input.paymentPlan,
//     amountDueNowKobo,
//   });

//   return {
//     id: booking.id,
//     reference: booking.reference,
//     status: booking.status,
//     totalKobo: booking.totalKobo,
//     discountKobo: booking.discountKobo,
//     paymentPlan: booking.paymentPlan,
//     paymentStatus: 'UNPAID',
//     amountDueNowKobo: booking.amountDueNowKobo,
//     amountRemainingKobo: booking.totalKobo - booking.amountDueNowKobo,
//     message: input.paymentPlan === 'PAY_LATER'
//       ? 'Your booking request has been received. You selected Pay Later; the studio will confirm availability and contact you about payment.'
//       : 'Your booking request has been received. Your preference to pay now has been recorded. No payment has been charged yet; the studio will confirm availability and provide the secure payment step.',
//   };
// }
import { randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../common/errors/app-error.js';

import type {
  CreatePublicBookingInput,
  CreatePublicBookingResponse,
  GuestBookingFinancialSnapshot,
  PublicHomepageResponse,
} from './public.types.js';
import { createGuestBooking, findActiveAnnouncements, findActivePackage, findActivePackages } from './public.repository.ts';
import { buildBankTransferSnapshot, createReceiptUploadAccess } from '../../modules/payments/manual-transfers/manual-transfer.service.ts';
import { findPaymentByReference, markPaymentFailed, markPaymentSuccessful } from '../../modules/public/public.repository.ts';

export async function getPublicHomepage(): Promise<PublicHomepageResponse> {
  const now = new Date();
  const [packages, announcements] = await Promise.all([
    findActivePackages(),
    findActiveAnnouncements(now),
  ]);

  return {
    isDemoMode: env.STUDIO_DEMO_MODE,
    studioName: env.STUDIO_NAME,
    tagline: env.STUDIO_TAGLINE,
    packages: packages.map((item) => ({
      id: item.id,
      slug: item.slug,
      name: item.name,
      category: item.category,
      tagline: item.tagline,
      description: item.shortDescription,
      priceKobo: item.priceKobo,
      paymentPolicy: item.paymentPolicy,
      depositPercentage: item.depositPercentage,
      allowPayLater: item.allowPayLater,
      includedPhotos: item.includedPhotos,
      features: item.features,
      badge: item.badge,
      isFeatured: item.isFeatured,
      imageUrl: item.imageUrl,
    })),
    coupons: [],
    announcements: announcements.map((item) => ({
      id: item.id,
      title: item.title,
      message: item.message,
      buttonLabel: item.buttonLabel,
      buttonUrl: item.buttonUrl,
      displayMode: item.displayMode,
      theme: item.theme,
      startsAt: item.startsAt.toISOString(),
      endsAt: item.endsAt.toISOString(),
      showOncePerVisitor: item.showOncePerVisitor,
      celebrationEffectEnabled: item.celebrationEffectEnabled,
    })),
  };
}

function calculateActivePackageDiscount(
  packageItem: NonNullable<Awaited<ReturnType<typeof findActivePackage>>>,
  now: Date,
) {
  const active = packageItem.discountEnabled
    && (!packageItem.discountStartsAt || packageItem.discountStartsAt <= now)
    && (!packageItem.discountEndsAt || packageItem.discountEndsAt >= now)
    && Boolean(packageItem.discountType)
    && Boolean(packageItem.discountValue);

  if (!active) return 0;
  const rawDiscount = packageItem.discountType === 'PERCENTAGE'
    ? Math.floor((packageItem.priceKobo * (packageItem.discountValue ?? 0)) / 100)
    : packageItem.discountValue ?? 0;
  return Math.min(packageItem.priceKobo - 1, Math.max(0, rawDiscount));
}

async function initializePaystackPayment(input: {
  email: string;
  amountKobo: number;
  paymentReference: string;
  bookingReference: string;
  packageId: string;
}) {
  if (!env.PAYSTACK_SECRET_KEY) {
    throw new AppError('Paystack is not configured. Choose bank transfer or contact the studio.', 503);
  }
  if (!input.email.trim()) {
    throw new AppError('An email address is required for Paystack checkout.', 400);
  }
  if (!Number.isInteger(input.amountKobo) || input.amountKobo < 1) {
    throw new AppError('The amount for Paystack checkout is invalid.', 400);
  }

  let response: Response;
  try {
    response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: input.email.trim(),
        amount: input.amountKobo,
        currency: 'NGN',
        reference: input.paymentReference,
        callback_url: `${env.PUBLIC_WEB_URL.replace(/\/$/, '')}/booking/payment/verify`,
        channels: ['card', 'ussd', 'bank_transfer'],
        metadata: {
          bookingReference: input.bookingReference,
          packageId: input.packageId,
          studio: 'Obest Photo Studio',
        },
      }),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Network error';
    console.error('[PAYSTACK_INITIALIZE_NETWORK_ERROR]', {
      bookingReference: input.bookingReference,
      paymentReference: input.paymentReference,
      reason,
    });
    throw new AppError('We could not reach Paystack. Please try again. Your booking reference is ' + input.bookingReference + '.', 502);
  }

  const payload = await response.json().catch(() => null) as {
    status?: boolean;
    message?: string;
    data?: { authorization_url?: string; reference?: string };
  } | null;

  if (!response.ok || !payload?.status || !payload.data?.authorization_url || payload.data.reference !== input.paymentReference) {
    // Log only gateway response metadata. Never log the secret key or full request headers.
    console.error('[PAYSTACK_INITIALIZE_REJECTED]', {
      bookingReference: input.bookingReference,
      paymentReference: input.paymentReference,
      httpStatus: response.status,
      gatewayMessage: payload?.message ?? 'No message returned by Paystack',
      returnedReference: payload?.data?.reference ?? null,
      authorizationUrlReturned: Boolean(payload?.data?.authorization_url),
    });
    throw new AppError(
      payload?.message || 'Paystack did not return a checkout link. Please try again or contact the studio.',
      502,
    );
  }

  return payload.data.authorization_url;
}

export async function createPublicBooking(
  input: CreatePublicBookingInput,
): Promise<CreatePublicBookingResponse> {
  const packageItem = await findActivePackage(input.packageId);
  if (!packageItem) {
    throw new AppError('The selected package is not available. Please refresh the page and choose another package.', 404);
  }

  const now = new Date();
  const packageDiscountKobo = calculateActivePackageDiscount(packageItem, now);
  const priceAfterPackageDiscount = packageItem.priceKobo - packageDiscountKobo;
  // Promotions belong to the package itself. Customers do not enter coupon codes.
  const couponId: string | null = null;
  const couponCodeSnapshot: string | null = null;
  const couponMaxUses: number | null = null;
  const couponDiscountKobo = 0;
  const discountKobo = packageDiscountKobo;
  const totalKobo = priceAfterPackageDiscount;

  if (input.paymentPlan === 'PAY_LATER' && (!packageItem.allowPayLater || packageItem.paymentPolicy === 'FULL_PAYMENT')) {
    throw new AppError('Pay Later is not available for this package. Please choose an available payment option.', 400);
  }
  if (input.paymentPlan === 'PAY_DEPOSIT_NOW' && packageItem.paymentPolicy === 'FULL_PAYMENT') {
    throw new AppError('This package requires full payment. A deposit option is not available.', 400);
  }
  if (input.paymentPlan === 'PAY_DEPOSIT_NOW'
    && (!Number.isInteger(packageItem.depositPercentage) || packageItem.depositPercentage < 1 || packageItem.depositPercentage > 99)) {
    throw new AppError('The deposit configuration for this package is invalid. Please contact the studio.', 500);
  }

  const isPayLater = input.paymentPlan === 'PAY_LATER';
  const paymentMethod = isPayLater ? null : input.paymentMethod ?? null;

  if (!isPayLater && !paymentMethod) {
    throw new AppError('Select Paystack or manual bank transfer to continue.', 400);
  }
  if (paymentMethod === 'PAYSTACK' && !input.email) {
    throw new AppError('An email address is required for Paystack checkout.', 400);
  }
  if (paymentMethod === 'PAYSTACK' && !env.PAYSTACK_SECRET_KEY) {
    throw new AppError('Paystack is not configured. Choose manual bank transfer or contact the studio.', 503);
  }

  const amountDueNowKobo = input.paymentPlan === 'PAY_IN_FULL_NOW'
    ? totalKobo
    : input.paymentPlan === 'PAY_DEPOSIT_NOW'
      ? Math.min(totalKobo, Math.ceil((totalKobo * packageItem.depositPercentage) / 100))
      : 0;

  if (totalKobo < 1) throw new AppError('This package total is invalid. Please contact the studio.', 400);
  if (!isPayLater && amountDueNowKobo < 1) {
    throw new AppError('The amount due now is invalid. Please contact the studio.', 400);
  }

  // Bank details and upload credentials are prepared before creating the booking.
  // The raw upload token is returned once; only its hash is persisted on Payment.
  const bankTransferSnapshot = paymentMethod === 'BANK_TRANSFER'
    ? await buildBankTransferSnapshot()
    : null;
  const receiptUploadAccess = paymentMethod === 'BANK_TRANSFER'
    ? createReceiptUploadAccess()
    : null;

  const datePart = now.toISOString().slice(0, 10).replaceAll('-', '');
  const bookingReference = `OBEST-${datePart}-${randomBytes(5).toString('hex').toUpperCase()}`;
  const paymentReference = isPayLater
    ? null
    : `OBESTPAY-${randomBytes(12).toString('hex').toUpperCase()}`;

  const bookingData: GuestBookingFinancialSnapshot = {
    reference: bookingReference,
    packageId: packageItem.id,
    packageNameSnapshot: packageItem.name,
    categoryNameSnapshot: packageItem.category,
    packagePriceKobo: packageItem.priceKobo,
    packageDiscountKobo,
    couponDiscountKobo,
    discountKobo,
    totalKobo,
    couponId,
    couponCodeSnapshot,
    couponMaxUses,
    paymentPlan: input.paymentPlan,
    amountDueNowKobo,
    paymentMethod,
    paymentReference,
    receiptUploadTokenHash: receiptUploadAccess?.tokenHash ?? null,
    receiptUploadTokenExpiresAt: receiptUploadAccess?.expiresAt ?? null,
    bankTransferSnapshot,
  };

  // Create the booking/payment record first. Paystack initialization happens only
  // for PAYSTACK. Bank transfer never calls Paystack.
  const booking = await createGuestBooking(input, bookingData);
  let authorizationUrl: string | null = null;
  let checkoutMessage: string | null = null;

  if (paymentMethod === 'PAYSTACK' && paymentReference) {
    try {
      authorizationUrl = await initializePaystackPayment({
        email: input.email!,
        amountKobo: amountDueNowKobo,
        paymentReference,
        bookingReference,
        packageId: packageItem.id,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Paystack checkout could not be started.';
      await markPaymentFailed(paymentReference, reason);
      checkoutMessage = `Your booking ${booking.reference} was saved, but Paystack checkout could not be opened. No payment was confirmed. ${reason}`;
    }
  }

  return {
    id: booking.id,
    reference: booking.reference,
    status: booking.status,
    totalKobo: booking.totalKobo,
    packageDiscountKobo,
    couponDiscountKobo,
    discountKobo,
    paymentPlan: booking.paymentPlan,
    paymentMethod,
    paymentStatus: 'UNPAID',
    amountDueNowKobo: booking.amountDueNowKobo,
    amountRemainingKobo: booking.totalKobo,
    authorizationUrl,
    paymentReference,
    receiptUploadToken: receiptUploadAccess?.token ?? null,
    bankTransferDetails: bankTransferSnapshot,
    message: checkoutMessage ?? (isPayLater
      ? 'Your booking has been received successfully. The studio will follow up with you about the session arrangements and payment.'
      : paymentMethod === 'BANK_TRANSFER'
        ? 'Your booking has been received. Transfer the amount due to the studio account and upload your receipt for verification.'
        : authorizationUrl
          ? 'Your booking has been received. Continue to secure Paystack checkout to complete your selected payment.'
          : 'Paystack checkout could not be opened. Your booking was saved, but no payment was confirmed. Please try again or contact the studio.'),
  };
}

export async function verifyPaystackPayment(reference: string) {
  if (!env.PAYSTACK_SECRET_KEY) throw new AppError('Online payment verification is not configured.', 503);
  if (!/^[A-Za-z0-9=\-]{8,100}$/.test(reference)) throw new AppError('Invalid payment reference.', 400);

  const payment = await findPaymentByReference(reference);
  if (!payment || payment.method !== 'PAYSTACK') throw new AppError('Payment reference was not found.', 404);
  if (payment.status === 'SUCCESS') {
    return { success: true, bookingReference: payment.booking.reference, paymentStatus: payment.booking.paymentStatus };
  }

  const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` },
  });
  const payload = await response.json().catch(() => null) as {
    status?: boolean;
    message?: string;
    data?: { status?: string; reference?: string; amount?: number; currency?: string; paid_at?: string };
  } | null;

  if (!response.ok || !payload?.status || !payload.data) {
    throw new AppError(payload?.message || 'We could not verify the payment yet. Please refresh in a moment.', 502);
  }

  const transaction = payload.data;
  if (transaction.status !== 'success') {
    if (transaction.status === 'failed' || transaction.status === 'abandoned') {
      await markPaymentFailed(reference, `Paystack transaction status: ${transaction.status}`);
    }
    return {
      success: false,
      transactionStatus: transaction.status ?? 'pending',
      bookingReference: payment.booking.reference,
      paymentStatus: payment.booking.paymentStatus,
      message: 'Payment has not been confirmed. No services will be released until payment is verified.',
    };
  }

  if (transaction.reference !== payment.reference || Number(transaction.amount) !== payment.amountKobo || transaction.currency !== 'NGN') {
    throw new AppError('The payment details did not match this booking. Please contact the studio.', 409);
  }

  const booking = await markPaymentSuccessful(reference, transaction.paid_at ? new Date(transaction.paid_at) : new Date());
  return {
    success: true,
    bookingReference: booking?.reference ?? payment.booking.reference,
    paymentStatus: booking?.paymentStatus ?? 'PAID',
  };
}

export async function processPaystackWebhookPayment(input: {
  reference: string;
  amount: number;
  currency: string;
  paidAt?: string;
}) {
  const payment = await findPaymentByReference(input.reference);
  if (!payment || payment.method !== 'PAYSTACK') throw new AppError('Unknown Paystack payment reference.', 404);
  if (input.currency !== 'NGN' || input.amount !== payment.amountKobo) {
    throw new AppError('Paystack webhook amount or currency did not match the payment record.', 409);
  }
  return markPaymentSuccessful(input.reference, input.paidAt ? new Date(input.paidAt) : new Date());
}
