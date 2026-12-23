import { prisma } from '../../database/prisma.js';
import type { CreateSitePageSectionRecordInput, RequestMetadata, SaveSitePageInput, UpdateSitePageSectionRecordInput } from './site-content.types.js';

const pageInclude = {
  sections: { orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
} as const;

export async function listSitePages() {
  return prisma.sitePage.findMany({
    include: { _count: { select: { sections: true } } },
    orderBy: [{ updatedAt: 'desc' }],
  });
}

export async function findSitePageBySlug(slug: string) {
  return prisma.sitePage.findUnique({ where: { slug }, include: pageInclude });
}

export async function findPublishedSitePage(slug: string) {
  return prisma.sitePage.findFirst({
    where: { slug, isPublished: true },
    include: {
      sections: {
        where: { isVisible: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      },
    },
  });
}

export async function saveSitePage(slug: string, actorId: string, data: SaveSitePageInput, metadata: RequestMetadata) {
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
        metadata: { slug, isPublished: data.isPublished, sectionCount: page.sections.length },
        ...(metadata.ipAddress ? { ipAddress: metadata.ipAddress } : {}),
        ...(metadata.userAgent ? { userAgent: metadata.userAgent } : {}),
      },
    });
    return page;
  });
}

export async function createSitePageSection(pageSlug: string, actorId: string, data: CreateSitePageSectionRecordInput, metadata: RequestMetadata) {
  return prisma.$transaction(async (tx) => {
    const page = await tx.sitePage.findUnique({ where: { slug: pageSlug }, select: { id: true } });
    if (!page) return null;
    const section = await tx.sitePageSection.create({ data: { pageId: page.id, ...data } });
    await tx.auditLog.create({
      data: {
        actorId,
        action: 'WEBSITE.SECTION_CREATED',
        entityType: 'SITE_PAGE_SECTION',
        entityId: section.id,
        metadata: { pageSlug, key: section.key, type: section.type },
        ...(metadata.ipAddress ? { ipAddress: metadata.ipAddress } : {}),
        ...(metadata.userAgent ? { userAgent: metadata.userAgent } : {}),
      },
    });
    return section;
  });
}

export async function updateSitePageSection(sectionId: string, actorId: string, data: UpdateSitePageSectionRecordInput, metadata: RequestMetadata) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.sitePageSection.findUnique({ where: { id: sectionId }, select: { id: true, key: true, page: { select: { slug: true } } } });
    if (!existing) return null;
    const section = await tx.sitePageSection.update({ where: { id: sectionId }, data });
    await tx.auditLog.create({
      data: {
        actorId,
        action: 'WEBSITE.SECTION_UPDATED',
        entityType: 'SITE_PAGE_SECTION',
        entityId: section.id,
        metadata: { pageSlug: existing.page.slug, key: existing.key, changedFields: Object.keys(data) },
        ...(metadata.ipAddress ? { ipAddress: metadata.ipAddress } : {}),
        ...(metadata.userAgent ? { userAgent: metadata.userAgent } : {}),
      },
    });
    return section;
  });
}

export async function deleteSitePageSection(sectionId: string, actorId: string, metadata: RequestMetadata) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.sitePageSection.findUnique({ where: { id: sectionId }, select: { id: true, key: true, page: { select: { slug: true } } } });
    if (!existing) return false;
    await tx.sitePageSection.delete({ where: { id: sectionId } });
    await tx.auditLog.create({
      data: {
        actorId,
        action: 'WEBSITE.SECTION_DELETED',
        entityType: 'SITE_PAGE_SECTION',
        entityId: existing.id,
        metadata: { pageSlug: existing.page.slug, key: existing.key },
        ...(metadata.ipAddress ? { ipAddress: metadata.ipAddress } : {}),
        ...(metadata.userAgent ? { userAgent: metadata.userAgent } : {}),
      },
    });
    return true;
  });
}
