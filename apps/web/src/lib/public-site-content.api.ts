import { apiRequest } from './api-client';
import type { ApiEnvelope, HomepageAnnouncement, HomepagePackage, PublicHomepage } from '../types';

export type PublicSiteSectionType =
  | 'HERO' | 'INTRO' | 'TEXT' | 'IMAGE_TEXT' | 'CTA'
  | 'SERVICE_GRID' | 'PACKAGE_GRID' | 'GALLERY'
  | 'TESTIMONIALS' | 'FAQ' | 'CONTACT';

export interface PublishedSiteSection {
  id: string;
  key: string;
  type: PublicSiteSectionType;
  eyebrow: string | null;
  heading: string | null;
  subheading: string | null;
  body: string | null;
  imageUrl: string | null;
  buttonLabel: string | null;
  buttonUrl: string | null;
  sortOrder: number;
  isVisible: boolean;
}

export interface PublishedSitePage {
  id: string;
  slug: string;
  name: string;
  title: string;
  metaTitle: string | null;
  metaDescription: string | null;
  isPublished: boolean;
  publishedAt: string | null;
  sections: PublishedSiteSection[];
}

export interface PublicSitePageData {
  page: PublishedSitePage;
  packages: HomepagePackage[];
  announcements: HomepageAnnouncement[];
  studioName: string;
  tagline: string;
}

export async function getPublishedSitePage(slug: string): Promise<PublishedSitePage> {
  const response = await apiRequest<ApiEnvelope<PublishedSitePage>>(
    `/public/pages/${encodeURIComponent(slug)}`,
    { method: 'GET' },
    false,
  );
  return response.data;
}

export async function getPublicHomepageData(): Promise<Pick<PublicSitePageData, 'packages' | 'announcements' | 'studioName' | 'tagline'>> {
  const response = await apiRequest<PublicHomepage>('/public/homepage', { method: 'GET' }, false);
  return {
    packages: response.packages ?? [],
    announcements: response.announcements ?? [],
    studioName: response.studioName,
    tagline: response.tagline,
  };
}
