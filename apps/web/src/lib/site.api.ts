import { apiRequest } from './api-client';
import type { ApiEnvelope, HomepageAnnouncementSetting, PublicHomepage } from '../types';

export const siteApi = {
  homepage() {
    return apiRequest<PublicHomepage>('/public/homepage', {}, false);
  },
  announcementSetting() {
    return apiRequest<ApiEnvelope<HomepageAnnouncementSetting | null>>('/site-settings/homepage-announcement');
  },
  updateAnnouncementSetting(id: string, values: { enabled: boolean; celebrationEffectEnabled: boolean }) {
    return apiRequest<ApiEnvelope<HomepageAnnouncementSetting>>(`/site-settings/homepage-announcement/${id}`, {
      method: 'PATCH', body: JSON.stringify(values),
    });
  },
};
