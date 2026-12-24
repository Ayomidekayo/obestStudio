import { randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../common/errors/app-error.js';
import {
  buildBankTransferSnapshot,
  createReceiptUploadAccess,
} from '../payments/manual-transfers/manual-transfer.service.js';
import {
  createGuestBooking,
  findActiveAnnouncements,
  findActivePackage,
  findActivePackages,
  findPaymentByReference,
  markPaymentSuccessful,
  markPaymentFailed,
} from './public.repository.js';
import type {
  CreatePublicBookingInput,
  CreatePublicBookingResponse,
  GuestBookingFinancialSnapshot,
  PublicHomepageResponse,
} from './public.types.js';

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

function calculateActivePackageDiscount(packageItem: NonNullable<Awaited<ReturnType<typeof findActivePackage>>>, now: Date) {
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
  const secretKey = env.PAYSTACK_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new AppError('Online payment is not configured yet. Please choose Pay Later or contact the studio.', 503);
  }

  const response = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: input.email,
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

  const payload = await response.json().catch(() => null) as {
    status?: boolean;
    message?: string;
    data?: { authorization_url?: string; reference?: string };
  } | null;

  if (!response.ok || !payload?.status || !payload.data?.authorization_url || payload.data.reference !== input.paymentReference) {
    throw new AppError(payload?.message || 'We could not start the secure payment. Please try again or choose Pay Later.', 502);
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
  // Immediate payments must explicitly choose a supported payment method.
  // Pay Later does not create a Payment row or require a payment method.
  const paymentMethod = input.paymentPlan === 'PAY_LATER'
    ? null
    : input.paymentMethod ?? null;

  if (input.paymentPlan !== 'PAY_LATER' && !paymentMethod) {
    throw new AppError('Please select Paystack or Manual Bank Transfer.', 400);
  }

  // Only Paystack requires a customer email and Paystack credentials.
  // Manual bank transfer is independent of the Paystack gateway.
  if (paymentMethod === 'PAYSTACK' && !input.email) {
    throw new AppError('An email address is required for Paystack checkout.', 400);
  }
  if (paymentMethod === 'PAYSTACK' && !env.PAYSTACK_SECRET_KEY?.trim()) {
    throw new AppError('Paystack is not configured. Please choose Manual Bank Transfer or contact the studio.', 503);
  }

  const amountDueNowKobo = input.paymentPlan === 'PAY_IN_FULL_NOW'
    ? totalKobo
    : input.paymentPlan === 'PAY_DEPOSIT_NOW'
      ? Math.min(totalKobo, Math.ceil((totalKobo * packageItem.depositPercentage) / 100))
      : 0;

  if (totalKobo < 1) throw new AppError('This package total is invalid. Please contact the studio.', 400);

  const datePart = now.toISOString().slice(0, 10).replaceAll('-', '');
  const bookingReference = `OBEST-${datePart}-${randomBytes(5).toString('hex').toUpperCase()}`;
  const paymentReference = input.paymentPlan === 'PAY_LATER'
    ? null
    : `OBESTPAY-${randomBytes(12).toString('hex').toUpperCase()}`;

  // Capture bank details at booking time and issue a one-time receipt-upload token.
  // The raw token is returned once to the browser; only its hash is persisted.
  const bankTransferDetails = paymentMethod === 'BANK_TRANSFER'
    ? await buildBankTransferSnapshot()
    : null;
  const receiptUploadAccess = paymentMethod === 'BANK_TRANSFER'
    ? createReceiptUploadAccess()
    : null;

  // Persist the booking and its method-specific pending payment before starting
  // Paystack. Manual transfer never contacts the Paystack API.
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
    paymentReference,
    paymentMethod,
    receiptUploadTokenHash: receiptUploadAccess?.tokenHash ?? null,
    receiptUploadTokenExpiresAt: receiptUploadAccess?.expiresAt ?? null,
    bankTransferSnapshot: bankTransferDetails,
  };

  const booking = await createGuestBooking(input, bookingData);
  let authorizationUrl: string | null = null;
  let checkoutMessage: string | null = null;

  if (paymentMethod === 'PAYSTACK' && paymentReference && input.email) {
    try {
      authorizationUrl = await initializePaystackPayment({
        email: input.email,
        amountKobo: amountDueNowKobo,
        paymentReference,
        bookingReference,
        packageId: packageItem.id,
      });
    } catch (error) {
      const reason = error instanceof Error
        ? error.message
        : 'Paystack checkout could not be started.';

      // This error is handled here, so it will not reach the controller's catch block.
      // Log it here to expose the actual Paystack initialization failure in the API terminal.
      console.error('[PAYSTACK INITIALIZATION FAILED]', {
        bookingReference: booking.reference,
        paymentReference,
        paymentMethod: input.paymentMethod ?? null,
        paymentPlan: input.paymentPlan,
        amountKobo: amountDueNowKobo,
        emailProvided: Boolean(input.email),
        errorName: error instanceof Error ? error.name : 'UnknownError',
        errorMessage: reason,
        errorStack: error instanceof Error ? error.stack : undefined,
      });

      await markPaymentFailed(paymentReference, reason);
      checkoutMessage = `Your booking (${booking.reference}) has been received, but secure checkout could not be opened. Please contact the studio and quote this reference. No payment has been recorded.`;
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
    bankTransferDetails,
    message: checkoutMessage ?? (input.paymentPlan === 'PAY_LATER'
      ? 'Your booking has been received successfully. The studio will follow up with you about the session arrangements and payment.'
      : paymentMethod === 'BANK_TRANSFER'
        ? 'Your booking has been received. Continue to the bank-transfer page to view the account details and upload your payment receipt.'
        : authorizationUrl
          ? 'Your booking has been received. Continue to secure Paystack checkout to complete your selected payment.'
          : 'Your booking has been received. Please contact the studio to arrange payment.'),
  };
}

export async function verifyPaystackPayment(reference: string) {
  const secretKey = env.PAYSTACK_SECRET_KEY?.trim();
  if (!secretKey) throw new AppError('Online payment verification is not configured.', 503);
  if (!/^[A-Za-z0-9=\-]{8,100}$/.test(reference)) throw new AppError('Invalid payment reference.', 400);

  const payment = await findPaymentByReference(reference);
  if (!payment || payment.method !== 'PAYSTACK') throw new AppError('Payment reference was not found.', 404);
  if (payment.status === 'SUCCESS') {
    return { success: true, bookingReference: payment.booking.reference, paymentStatus: payment.booking.paymentStatus };
  }

  const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secretKey}` },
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
