import { prisma } from '../../database/prisma.js';
import type { Prisma } from '../../generated/prisma/client.ts';
import type { CreateCategoryInput, PackageInput, UpdateCategoryInput } from './catalog.schema.js';

export function listCategories(includeInactive = true) {
  return prisma.studioServiceCategory.findMany({
    where: includeInactive ? {} : { isActive: true },
    include: { _count: { select: { packages: true } } },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
}

export function findCategoryById(id: string) {
  return prisma.studioServiceCategory.findUnique({ where: { id } });
}

export function findCategoryBySlug(slug: string) {
  return prisma.studioServiceCategory.findUnique({ where: { slug } });
}

export function createCategory(data: CreateCategoryInput & { slug: string }) {
  return prisma.studioServiceCategory.create({
    data: {
      name: data.name,
      slug: data.slug,
      description: data.description ?? null,
      imageUrl: data.imageUrl ?? null,
      startingPriceKobo: data.startingPriceKobo ?? null,
      isActive: data.isActive,
      sortOrder: data.sortOrder,
    },
  });
}

export function updateCategory(id: string, data: UpdateCategoryInput) {
  const updateData: Prisma.StudioServiceCategoryUpdateInput = {
    ...(data.name !== undefined ? { name: data.name } : {}),
    ...(data.description !== undefined ? { description: data.description } : {}),
    ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl } : {}),
    ...(data.startingPriceKobo !== undefined ? { startingPriceKobo: data.startingPriceKobo } : {}),
    ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
  };

  return prisma.$transaction(async (tx) => {
    const category = await tx.studioServiceCategory.update({ where: { id }, data: updateData });
    if (data.name !== undefined) {
      await tx.studioPackage.updateMany({
        where: { serviceCategoryId: id },
        data: { category: data.name },
      });
    }
    return tx.studioServiceCategory.findUnique({
      where: { id: category.id },
      include: { _count: { select: { packages: true } } },
    });
  });
}

export function updateCategoryImage(id: string, imageUrl: string) {
  return prisma.studioServiceCategory.update({
    where: { id },
    data: { imageUrl },
    include: { _count: { select: { packages: true } } },
  });
}

export function countActivePackagesInCategory(categoryId: string) {
  return prisma.studioPackage.count({ where: { serviceCategoryId: categoryId, isActive: true } });
}

export function listPackages(includeInactive = true) {
  return prisma.studioPackage.findMany({
    where: includeInactive ? {} : { isActive: true },
    include: { serviceCategory: { select: { id: true, name: true, slug: true } } },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  });
}

export function findPackageById(id: string) {
  return prisma.studioPackage.findUnique({ where: { id }, include: { serviceCategory: true } });
}

export function findPackageBySlug(slug: string) {
  return prisma.studioPackage.findUnique({ where: { slug }, select: { id: true } });
}

export function createPackage(data: PackageInput & { slug: string; category: string }) {
  const {
    serviceCategoryId,
    discountStartsAt,
    discountEndsAt,
    badge,
    durationMinutes,
    discountType,
    discountValue,
    ...requiredFields
  } = data;

  const createData: Prisma.StudioPackageCreateInput = {
    ...requiredFields,
    serviceCategory: {
      connect: { id: serviceCategoryId },
    },
    badge: badge ?? null,
    ...(durationMinutes != null ? { durationMinutes } : {}),
    discountStartsAt: discountStartsAt ? new Date(discountStartsAt) : null,
    discountEndsAt: discountEndsAt ? new Date(discountEndsAt) : null,
    discountType: data.discountEnabled ? discountType ?? null : null,
    discountValue: data.discountEnabled ? discountValue ?? null : null,
    discountEnabled: data.discountEnabled,
  };

  return prisma.studioPackage.create({
    data: createData,
    include: {
      serviceCategory: {
        select: { id: true, name: true, slug: true },
      },
    },
  });
}

export function updatePackage(id: string, data: PackageInput & { category: string }) {
  const {
    serviceCategoryId,
    discountStartsAt,
    discountEndsAt,
    badge,
    durationMinutes,
    discountType,
    discountValue,
    ...requiredFields
  } = data;

  const updateData: Prisma.StudioPackageUpdateInput = {
    ...requiredFields,
    serviceCategory: {
      connect: { id: serviceCategoryId },
    },
    ...(badge !== undefined ? { badge } : {}),
    ...(durationMinutes != null ? { durationMinutes } : {}),
    ...(discountStartsAt !== undefined
      ? {
          discountStartsAt: discountStartsAt
            ? new Date(discountStartsAt)
            : null,
        }
      : {}),
    ...(discountEndsAt !== undefined
      ? {
          discountEndsAt: discountEndsAt
            ? new Date(discountEndsAt)
            : null,
        }
      : {}),
    discountType: data.discountEnabled ? discountType ?? null : null,
    discountValue: data.discountEnabled ? discountValue ?? null : null,
    discountEnabled: data.discountEnabled,
  };

  return prisma.studioPackage.update({
    where: { id },
    data: updateData,
    include: {
      serviceCategory: {
        select: { id: true, name: true, slug: true },
      },
    },
  });
}

export function updatePackageImage(id: string, imageUrl: string) {
  return prisma.studioPackage.update({
    where: { id },
    data: { imageUrl },
    include: { serviceCategory: { select: { id: true, name: true, slug: true } } },
  });
}

export function updateCategoryActive(id: string, isActive: boolean) {
  return prisma.studioServiceCategory.update({ where: { id }, data: { isActive } });
}

export function updatePackageActive(id: string, isActive: boolean) {
  return prisma.studioPackage.update({ where: { id }, data: { isActive } });
}

export async function findPublicCatalogRecords() {
  // These are independent reads; avoiding an interactive transaction is more reliable
  // with Neon pooled connections and prevents unnecessary P2028 transaction timeouts.
  const categories = await prisma.studioServiceCategory.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });

  const packages = await prisma.studioPackage.findMany({
    where: {
      isActive: true,
      OR: [
        { serviceCategoryId: null },
        { serviceCategory: { is: { isActive: true } } },
      ],
    },
    include: {
      serviceCategory: { select: { id: true, name: true, slug: true } },
    },
    orderBy: [
      { isFeatured: 'desc' },
      { sortOrder: 'asc' },
      { createdAt: 'asc' },
    ],
  });

  return [categories, packages] as const;
}

export function createCatalogAuditLog(input: {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}) {
  return prisma.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      ...(input.metadata ? { metadata: input.metadata as Prisma.InputJsonObject } : {}),
    },
  });
}
