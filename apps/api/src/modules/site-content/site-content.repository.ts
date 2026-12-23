
import { prisma } from '../../database/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';

import type {
  CreateSitePageSectionRecordInput,
  RequestMetadata,
  SaveSitePageInput,
  UpdateSitePageSectionRecordInput,
} from './site-content.types.js';

// Typed include: avoids readonly orderBy arrays.
const pageInclude = {
  sections: {
    orderBy: [
      { sortOrder: 'asc' },
      { createdAt: 'asc' },
    ],
  },
} satisfies Prisma.SitePageInclude;

const publishedPageInclude = {
  sections: {
    where: { isVisible: true },
    orderBy: [
      { sortOrder: 'asc' },
      { createdAt: 'asc' },
    ],
  },
} satisfies Prisma.SitePageInclude;

export async function listSitePages() {
  return prisma.sitePage.findMany({
    include: {
      _count: {
        select: { sections: true },
      },
    },
    orderBy: [{ updatedAt: 'desc' }],
  });
}

export async function findSitePageBySlug(slug: string) {
  return prisma.sitePage.findUnique({
    where: { slug },
    include: pageInclude,
  });
}

export async function findPublishedSitePage(slug: string) {
  return prisma.sitePage.findFirst({
    where: {
      slug,
      isPublished: true,
    },
    include: publishedPageInclude,
  });
}

export async function saveSitePage(
  slug: string,
  actorId: string,
  data: SaveSitePageInput,
  metadata: RequestMetadata,
) {
  return prisma.$transaction(async (tx) => {
    const page = await tx.sitePage.upsert({
      where: { slug },

      create: {
        slug,
        name: data.name,
        title: data.title,
        metaTitle: data.metaTitle ?? null,
        metaDescription: data.metaDescription ?? null,
        isPublished: data.isPublished,
        publishedAt: data.isPublished ? new Date() : null,
      },

      update: {
        name: data.name,
        title: data.title,
        metaTitle: data.metaTitle ?? null,
        metaDescription: data.metaDescription ?? null,
        isPublished: data.isPublished,
        publishedAt: data.isPublished ? new Date() : null,
      },

      include: pageInclude,
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'WEBSITE.PAGE_SAVED',
        entityType: 'SITE_PAGE',
        entityId: page.id,
        metadata: {
          slug,
          isPublished: data.isPublished,
          sectionCount: page.sections.length,
        },
        ...(metadata.ipAddress
          ? { ipAddress: metadata.ipAddress }
          : {}),
        ...(metadata.userAgent
          ? { userAgent: metadata.userAgent }
          : {}),
      },
    });

    return page;
  });
}

export async function createSitePageSection(
  pageSlug: string,
  actorId: string,
  data: CreateSitePageSectionRecordInput,
  metadata: RequestMetadata,
) {
  return prisma.$transaction(async (tx) => {
    const page = await tx.sitePage.findUnique({
      where: { slug: pageSlug },
      select: { id: true },
    });

    if (!page) return null;

    // Normalize optional fields before passing them to Prisma.
    const sectionData = {
      pageId: page.id,
      key: data.key,
      type: data.type,
      eyebrow: data.eyebrow ?? null,
      heading: data.heading ?? null,
      subheading: data.subheading ?? null,
      body: data.body ?? null,
      imageUrl: data.imageUrl ?? null,
      buttonLabel: data.buttonLabel ?? null,
      buttonUrl: data.buttonUrl ?? null,
      sortOrder: data.sortOrder ?? 0,
      isVisible: data.isVisible ?? true,
    } satisfies Prisma.SitePageSectionUncheckedCreateInput;

    const section = await tx.sitePageSection.create({
      data: sectionData,
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'WEBSITE.SECTION_CREATED',
        entityType: 'SITE_PAGE_SECTION',
        entityId: section.id,
        metadata: {
          pageSlug,
          key: section.key,
          type: section.type,
        },
        ...(metadata.ipAddress
          ? { ipAddress: metadata.ipAddress }
          : {}),
        ...(metadata.userAgent
          ? { userAgent: metadata.userAgent }
          : {}),
      },
    });

    return section;
  });
}

export async function updateSitePageSection(
  sectionId: string,
  actorId: string,
  data: UpdateSitePageSectionRecordInput,
  metadata: RequestMetadata,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.sitePageSection.findUnique({
      where: { id: sectionId },
      select: {
        id: true,
        key: true,
        page: {
          select: { slug: true },
        },
      },
    });

    if (!existing) return null;

    // Omit undefined properties instead of passing them to Prisma.
    const updateData = {
      ...(data.type !== undefined ? { type: data.type } : {}),
      ...(data.eyebrow !== undefined
        ? { eyebrow: data.eyebrow }
        : {}),
      ...(data.heading !== undefined
        ? { heading: data.heading }
        : {}),
      ...(data.subheading !== undefined
        ? { subheading: data.subheading }
        : {}),
      ...(data.body !== undefined ? { body: data.body } : {}),
      ...(data.imageUrl !== undefined
        ? { imageUrl: data.imageUrl }
        : {}),
      ...(data.buttonLabel !== undefined
        ? { buttonLabel: data.buttonLabel }
        : {}),
      ...(data.buttonUrl !== undefined
        ? { buttonUrl: data.buttonUrl }
        : {}),
      ...(data.sortOrder !== undefined
        ? { sortOrder: data.sortOrder }
        : {}),
      ...(data.isVisible !== undefined
        ? { isVisible: data.isVisible }
        : {}),
    } satisfies Prisma.SitePageSectionUpdateInput;

    const section = await tx.sitePageSection.update({
      where: { id: sectionId },
      data: updateData,
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'WEBSITE.SECTION_UPDATED',
        entityType: 'SITE_PAGE_SECTION',
        entityId: section.id,
        metadata: {
          pageSlug: existing.page.slug,
          key: existing.key,
          changedFields: Object.keys(updateData),
        },
        ...(metadata.ipAddress
          ? { ipAddress: metadata.ipAddress }
          : {}),
        ...(metadata.userAgent
          ? { userAgent: metadata.userAgent }
          : {}),
      },
    });

    return section;
  });
}

export async function deleteSitePageSection(
  sectionId: string,
  actorId: string,
  metadata: RequestMetadata,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.sitePageSection.findUnique({
      where: { id: sectionId },
      select: {
        id: true,
        key: true,
        page: {
          select: { slug: true },
        },
      },
    });

    if (!existing) return false;

    await tx.sitePageSection.delete({
      where: { id: sectionId },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'WEBSITE.SECTION_DELETED',
        entityType: 'SITE_PAGE_SECTION',
        entityId: existing.id,
        metadata: {
          pageSlug: existing.page.slug,
          key: existing.key,
        },
        ...(metadata.ipAddress
          ? { ipAddress: metadata.ipAddress }
          : {}),
        ...(metadata.userAgent
          ? { userAgent: metadata.userAgent }
          : {}),
      },
    });

    return true;
  });
}
