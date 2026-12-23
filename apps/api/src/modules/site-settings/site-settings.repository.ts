import { prisma } from '../../database/prisma.js';

export function findHomepageAnnouncementSetting() {
  return prisma.seasonalAnnouncement.findFirst({
    orderBy: [{ priority: 'desc' }, { updatedAt: 'desc' }],
    select: {
      id: true,
      title: true,
      isActive: true,
      showOnHomepage: true,
      celebrationEffectEnabled: true,
      startsAt: true,
      endsAt: true,
    },
  });
}

export function updateHomepageAnnouncementSetting(
  announcementId: string,
  values: { enabled: boolean; celebrationEffectEnabled: boolean },
  actorId: string,
) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.seasonalAnnouncement.update({
      where: { id: announcementId },
      data: {
        isActive: values.enabled,
        showOnHomepage: values.enabled,
        celebrationEffectEnabled: values.celebrationEffectEnabled,
      },
      select: {
        id: true,
        title: true,
        isActive: true,
        showOnHomepage: true,
        celebrationEffectEnabled: true,
        startsAt: true,
        endsAt: true,
      },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: 'WEBSITE.HOMEPAGE_ANNOUNCEMENT_UPDATED',
        entityType: 'SEASONAL_ANNOUNCEMENT',
        entityId: announcementId,
        metadata: {
          enabled: values.enabled,
          celebrationEffectEnabled: values.celebrationEffectEnabled,
        },
      },
    });
    return updated;
  });
}
