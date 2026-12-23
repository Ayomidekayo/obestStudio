import { AppError } from '../../common/errors/app-error.js';
import {
  findHomepageAnnouncementSetting,
  updateHomepageAnnouncementSetting,
} from './site-settings.repository.js';

export async function getHomepageAnnouncementSetting() {
  return findHomepageAnnouncementSetting();
}

export async function updateHomepageAnnouncement(
  announcementId: string,
  actorId: string,
  values: { enabled: boolean; celebrationEffectEnabled: boolean },
) {
  try {
    return await updateHomepageAnnouncementSetting(announcementId, values, actorId);
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
      throw new AppError('The homepage announcement was not found.', 404);
    }
    throw error;
  }
}
