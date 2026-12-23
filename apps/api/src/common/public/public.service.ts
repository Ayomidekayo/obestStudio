import { randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../common/errors/app-error.js';
import {
  createGuestBooking,
  findActiveAnnouncements,
  findActivePackage,
  findActivePackages,
  findCouponByCode,
  findVisibleCoupons,
} from './public.repository.js';
import type {
  CreatePublicBookingInput,
  CreatePublicBookingResponse,
  PublicHomepageResponse,
} from './public.types.js';

export async function getPublicHomepage(): Promise<PublicHomepageResponse> {
  const now = new Date();
  const [packages, coupons, announcements] = await Promise.all([
    findActivePackages(),
    findVisibleCoupons(now),
    findActiveAnnouncements(now),
  ]);

  const visibleCoupons = coupons.filter(
    (coupon) => coupon.maxUses === null || coupon.usedCount < coupon.maxUses,
  );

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
    coupons: visibleCoupons.map((item) => ({
      id: item.id,
      code: item.code,
      title: item.title,
      description: item.description,
      discountType: item.discountType,
      discountValue: item.discountValue,
      eligiblePackageSlugs: item.packageItems.map((entry) => entry.package.slug),
      endsAt: item.endsAt.toISOString(),
    })),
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

export async function createPublicBookingRequest(
  input: CreatePublicBookingInput,
): Promise<CreatePublicBookingResponse> {
  const packageItem = await findActivePackage(input.packageId);

  if (!packageItem) {
    throw new AppError(
      'The selected package is not available. Please refresh the page and choose another package.',
      404,
    );
  }

  let couponId: string | null = null;
  let couponCodeSnapshot: string | null = null;
  let discountKobo = 0;

  if (input.couponCode) {
    const coupon = await findCouponByCode(input.couponCode);
    const now = new Date();

    if (!coupon || !coupon.isActive || coupon.startsAt > now || coupon.endsAt < now) {
      throw new AppError('This coupon is invalid, inactive or expired.', 400);
    }

    if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
      throw new AppError('This coupon has reached its usage limit.', 400);
    }

    const appliesToPackage = coupon.packageItems.length === 0
      || coupon.packageItems.some((item) => item.packageId === packageItem.id);

    if (!appliesToPackage) {
      throw new AppError('This coupon does not apply to the selected package.', 400);
    }

    if (
      coupon.minimumAmountKobo !== null
      && packageItem.priceKobo < coupon.minimumAmountKobo
    ) {
      throw new AppError(
        'The selected package does not meet the minimum amount for this coupon.',
        400,
      );
    }

    if (coupon.discountValue <= 0) {
      throw new AppError('This coupon is not configured with a valid discount.', 400);
    }

    if (coupon.discountType === 'PERCENTAGE' && coupon.discountValue > 100) {
      throw new AppError('This coupon has an invalid percentage discount.', 400);
    }

    const rawDiscount = coupon.discountType === 'PERCENTAGE'
      ? Math.floor((packageItem.priceKobo * coupon.discountValue) / 100)
      : coupon.discountValue;

    discountKobo = Math.min(packageItem.priceKobo, Math.max(0, rawDiscount));
    couponId = coupon.id;
    couponCodeSnapshot = coupon.code;
  }

  const totalKobo = packageItem.priceKobo - discountKobo;

  // Payment preference is captured at booking time. The amount is calculated
  // from database prices and coupon rules, never from a client-supplied amount.
  if (input.paymentPlan === 'PAY_LATER' && !packageItem.allowPayLater) {
    throw new AppError('Pay-later is not available for this package. Please choose an available payment option.', 400);
  }

  if (
    input.paymentPlan === 'PAY_DEPOSIT_NOW'
    && packageItem.paymentPolicy === 'FULL_PAYMENT'
  ) {
    throw new AppError('This package requires full payment. A deposit-only option is not available.', 400);
  }

  if (
    input.paymentPlan === 'PAY_DEPOSIT_NOW'
    && (!Number.isInteger(packageItem.depositPercentage)
      || packageItem.depositPercentage < 1
      || packageItem.depositPercentage > 99)
  ) {
    throw new AppError('The deposit configuration for this package is invalid. Please contact the studio.', 500);
  }

  const amountDueNowKobo = input.paymentPlan === 'PAY_IN_FULL_NOW'
    ? totalKobo
    : input.paymentPlan === 'PAY_DEPOSIT_NOW'
      ? Math.min(totalKobo, Math.ceil((totalKobo * packageItem.depositPercentage) / 100))
      : 0;
  const datePart = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const reference = `STU-${datePart}-${randomBytes(8).toString('hex').toUpperCase()}`;

  const booking = await createGuestBooking(input, {
    reference,
    packageId: packageItem.id,
    packageNameSnapshot: packageItem.name,
    packagePriceKobo: packageItem.priceKobo,
    couponId,
    couponCodeSnapshot,
    discountKobo,
    totalKobo,
    paymentPlan: input.paymentPlan,
    amountDueNowKobo,
  });

  return {
    id: booking.id,
    reference: booking.reference,
    status: booking.status,
    totalKobo: booking.totalKobo,
    discountKobo: booking.discountKobo,
    paymentPlan: booking.paymentPlan,
    paymentStatus: 'UNPAID',
    amountDueNowKobo: booking.amountDueNowKobo,
    amountRemainingKobo: booking.totalKobo - booking.amountDueNowKobo,
    message: input.paymentPlan === 'PAY_LATER'
      ? 'Your booking request has been received. You selected Pay Later; the studio will confirm availability and contact you about payment.'
      : 'Your booking request has been received. Your preference to pay now has been recorded. No payment has been charged yet; the studio will confirm availability and provide the secure payment step.',
  };
}
