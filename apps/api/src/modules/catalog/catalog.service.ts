import { randomBytes } from 'node:crypto';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import * as repository from './catalog.repository.js';
import type { CreateCategoryInput, PackageInput, UpdateCategoryInput } from './catalog.schema.js';

function slugify(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'studio-service';
}

async function uniqueCategorySlug(name: string): Promise<string> {
  const base = slugify(name);
  const existing = await repository.findCategoryBySlug(base);
  return existing ? `${base}-${randomBytes(3).toString('hex')}` : base;
}

async function uniquePackageSlug(name: string): Promise<string> {
  const base = slugify(name);
  const existing = await repository.findPackageBySlug(base);
  return existing ? `${base}-${randomBytes(3).toString('hex')}` : base;
}

export async function listManagedCategories() {
  return repository.listCategories(true);
}

export async function createManagedCategory(input: CreateCategoryInput, actorId: string) {
  const category = await repository.createCategory({ ...input, slug: await uniqueCategorySlug(input.name) });
  await repository.createCatalogAuditLog({ actorId, action: 'catalog.category.created', entityType: 'StudioServiceCategory', entityId: category.id, metadata: { name: category.name } });
  return category;
}

export async function updateManagedCategory(id: string, input: UpdateCategoryInput, actorId: string) {
  const existing = await repository.findCategoryById(id);
  if (!existing) throw new AppError('The selected category could not be found.', 404);
  const updated = await repository.updateCategory(id, input);
  await repository.createCatalogAuditLog({ actorId, action: 'catalog.category.updated', entityType: 'StudioServiceCategory', entityId: id, metadata: { changedFields: Object.keys(input) } });
  return updated;
}

/** Update only the category photograph; all other category fields remain untouched. */
export async function updateManagedCategoryImage(id: string, imageUrl: string, actorId: string) {
  const existing = await repository.findCategoryById(id);
  if (!existing) throw new AppError('The selected category could not be found.', 404);

  const updated = await repository.updateCategoryImage(id, imageUrl);
  await repository.createCatalogAuditLog({
    actorId,
    action: 'catalog.category.image_updated',
    entityType: 'StudioServiceCategory',
    entityId: id,
    metadata: { changedFields: ['imageUrl'] },
  });
  return updated;
}

export async function setManagedCategoryStatus(id: string, isActive: boolean, actorId: string) {
  const existing = await repository.findCategoryById(id);
  if (!existing) throw new AppError('The selected category could not be found.', 404);
  if (!isActive) {
    const activePackages = await repository.countActivePackagesInCategory(id);
    if (activePackages > 0) {
      throw new AppError('Deactivate or move the active packages in this category before hiding the category.', 409);
    }
  }
  const updated = await repository.updateCategoryActive(id, isActive);
  await repository.createCatalogAuditLog({ actorId, action: isActive ? 'catalog.category.activated' : 'catalog.category.deactivated', entityType: 'StudioServiceCategory', entityId: id });
  return updated;
}

export async function listManagedPackages() {
  return repository.listPackages(true);
}

async function packageData(input: PackageInput) {
  if (input.paymentPolicy === 'FULL_PAYMENT' && input.allowPayLater) {
    throw new AppError('A full-payment package cannot offer Pay Later.', 400);
  }
  if (input.paymentPolicy !== 'FULL_PAYMENT' && (input.depositPercentage < 1 || input.depositPercentage > 99)) {
    throw new AppError('Deposit percentage must be between 1 and 99.', 400);
  }
  const category = await repository.findCategoryById(input.serviceCategoryId);
  if (!category || !category.isActive) throw new AppError('Choose an active service category.', 400);
  return { ...input, category: category.name };
}

export async function createManagedPackage(input: PackageInput, actorId: string) {
  const item = await repository.createPackage({ ...await packageData(input), slug: await uniquePackageSlug(input.name) });
  await repository.createCatalogAuditLog({ actorId, action: 'catalog.package.created', entityType: 'StudioPackage', entityId: item.id, metadata: { name: item.name, priceKobo: item.priceKobo } });
  return item;
}

export async function updateManagedPackage(id: string, input: PackageInput, actorId: string) {
  const existing = await repository.findPackageById(id);
  if (!existing) throw new AppError('The selected package could not be found.', 404);
  const updated = await repository.updatePackage(id, await packageData(input));
  await repository.createCatalogAuditLog({ actorId, action: 'catalog.package.updated', entityType: 'StudioPackage', entityId: id, metadata: { changedFields: Object.keys(input) } });
  return updated;
}

/** Update only the package photograph; price, discount and package details are preserved. */
export async function updateManagedPackageImage(id: string, imageUrl: string, actorId: string) {
  const existing = await repository.findPackageById(id);
  if (!existing) throw new AppError('The selected package could not be found.', 404);

  const updated = await repository.updatePackageImage(id, imageUrl);
  await repository.createCatalogAuditLog({
    actorId,
    action: 'catalog.package.image_updated',
    entityType: 'StudioPackage',
    entityId: id,
    metadata: { changedFields: ['imageUrl'] },
  });
  return updated;
}

export async function setManagedPackageStatus(id: string, isActive: boolean, actorId: string) {
  const existing = await repository.findPackageById(id);
  if (!existing) throw new AppError('The selected package could not be found.', 404);
  const updated = await repository.updatePackageActive(id, isActive);
  await repository.createCatalogAuditLog({ actorId, action: isActive ? 'catalog.package.activated' : 'catalog.package.deactivated', entityType: 'StudioPackage', entityId: id });
  return updated;
}

function calculatePackageDiscount(item: {
  priceKobo: number;
  discountEnabled: boolean;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;
  discountValue: number | null;
  discountStartsAt: Date | null;
  discountEndsAt: Date | null;
}, now: Date) {
  const withinStart = !item.discountStartsAt || item.discountStartsAt <= now;
  const withinEnd = !item.discountEndsAt || item.discountEndsAt >= now;
  const active = item.discountEnabled && withinStart && withinEnd && !!item.discountType && !!item.discountValue;
  if (!active) return { active: false, discountKobo: 0, currentPriceKobo: item.priceKobo, discountLabel: null as string | null };

  const raw = item.discountType === 'PERCENTAGE'
    ? Math.floor((item.priceKobo * (item.discountValue ?? 0)) / 100)
    : item.discountValue ?? 0;
  const discountKobo = Math.min(item.priceKobo - 1, Math.max(0, raw));
  const discountLabel = item.discountType === 'PERCENTAGE'
    ? `${item.discountValue}% OFF`
    : 'Special price';
  return { active: discountKobo > 0, discountKobo, currentPriceKobo: item.priceKobo - discountKobo, discountLabel };
}

export async function getPublicCatalog() {
  const now = new Date();
  const [storedCategories, storedPackages] = await repository.findPublicCatalogRecords();

  const packages = storedPackages.map((item) => {
    const discount = calculatePackageDiscount(item, now);
    return {
      id: item.id,
      slug: item.slug,
      name: item.name,
      categoryId: item.serviceCategoryId,
      category: item.serviceCategory?.name ?? item.category,
      categorySlug: item.serviceCategory?.slug ?? null,
      tagline: item.tagline,
      description: item.shortDescription,
      longDescription: item.description,
      priceKobo: item.priceKobo,
      currentPriceKobo: discount.currentPriceKobo,
      discountEnabled: discount.active,
      discountKobo: discount.discountKobo,
      discountLabel: discount.discountLabel,
      discountType: item.discountType,
      discountValue: item.discountValue,
      discountStartsAt: item.discountStartsAt?.toISOString() ?? null,
      discountEndsAt: item.discountEndsAt?.toISOString() ?? null,
      paymentPolicy: item.paymentPolicy,
      depositPercentage: item.depositPercentage,
      allowPayLater: item.allowPayLater,
      includedPhotos: item.includedPhotos,
      durationMinutes: item.durationMinutes,
      features: item.features,
      badge: item.badge,
      isFeatured: item.isFeatured,
      imageUrl: item.imageUrl,
    };
  });

  const categories: Array<{ id: string | null; slug: string; name: string; description: string | null; imageUrl: string | null; startingPriceKobo: number | null; packageCount: number }> = storedCategories.map((category) => {
    const categoryPackages = packages.filter((item) => item.categoryId === category.id);
    const lowestPackagePrice = categoryPackages.length
      ? Math.min(...categoryPackages.map((item) => item.currentPriceKobo))
      : null;
    return {
      id: category.id,
      slug: category.slug,
      name: category.name,
      description: category.description,
      imageUrl: category.imageUrl,
      startingPriceKobo: category.startingPriceKobo ?? lowestPackagePrice,
      packageCount: categoryPackages.length,
    };
  });

  // Retain visibility for legacy packages that have not yet been linked to a category.
  const legacyGroups = new Map<string, typeof packages>();
  for (const item of packages) {
    if (item.categoryId) continue;
    const group = legacyGroups.get(item.category) ?? [];
    group.push(item);
    legacyGroups.set(item.category, group);
  }
  for (const [name, items] of legacyGroups) {
    const slug = slugify(name);
    if (categories.some((category) => category.slug === slug)) continue;
    categories.push({
      id: null,
      slug,
      name,
      description: null,
      imageUrl: null,
      startingPriceKobo: Math.min(...items.map((item) => item.currentPriceKobo)),
      packageCount: items.length,
    });
  }

  return {
    categories,
    packages,
    paymentOptions: {
      paystackEnabled: Boolean(env.PAYSTACK_SECRET_KEY),
      currency: 'NGN' as const,
    },
  };
}
