import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export type SitePageSectionType = 'HERO' | 'INTRO' | 'TEXT' | 'IMAGE_TEXT' | 'CTA' | 'SERVICE_GRID' | 'PACKAGE_GRID' | 'GALLERY' | 'TESTIMONIALS' | 'FAQ' | 'CONTACT';

export interface SitePageSection {
  id: string;
  pageId: string;
  key: string;
  type: SitePageSectionType;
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

export interface SitePage {
  id: string;
  slug: string;
  name: string;
  title: string;
  metaTitle: string | null;
  metaDescription: string | null;
  isPublished: boolean;
  publishedAt: string | null;
  sections: SitePageSection[];
}

export interface SaveSitePageInput {
  name: string;
  title: string;
  metaTitle?: string;
  metaDescription?: string;
  isPublished: boolean;
}

export type SitePageSectionInput = Omit<SitePageSection, 'id' | 'pageId' | 'buttonUrl'>;

export const siteContentApi = {
  pages() {
    return apiRequest<ApiEnvelope<Array<Omit<SitePage, 'sections'> & { _count: { sections: number } }>>>('/content/pages');
  },
  page(slug: string) {
    return apiRequest<ApiEnvelope<SitePage>>(`/content/pages/${encodeURIComponent(slug)}`);
  },
  savePage(slug: string, input: SaveSitePageInput) {
    return apiRequest<ApiEnvelope<SitePage>>(`/content/pages/${encodeURIComponent(slug)}`, { method: 'PUT', body: JSON.stringify(input) });
  },
  createSection(slug: string, input: Omit<SitePageSectionInput, 'id' | 'pageId'>) {
    return apiRequest<ApiEnvelope<SitePageSection>>(`/content/pages/${encodeURIComponent(slug)}/sections`, { method: 'POST', body: JSON.stringify(input) });
  },
  updateSection(sectionId: string, input: Partial<Omit<SitePageSectionInput, 'key'>>) {
    return apiRequest<ApiEnvelope<SitePageSection>>(`/content/sections/${sectionId}`, { method: 'PATCH', body: JSON.stringify(input) });
  },
  deleteSection(sectionId: string) {
    return apiRequest<ApiEnvelope<{ deleted: boolean }>>(`/content/sections/${sectionId}`, { method: 'DELETE' });
  },
  publishedPage(slug: string) {
    return apiRequest<ApiEnvelope<SitePage>>(`/public/pages/${encodeURIComponent(slug)}`);
  },
};

/** Preview helper matching the server-side CTA destination resolver. The server remains authoritative. */
export function buttonDestinationPreview(label: string): string {
  const value = label.trim().toLowerCase();
  if (!value) return 'No destination until a label is entered.';
  if (/\b(book|booking|reserve|reservation|schedule|session)\b/.test(value)) return '/contact?intent=booking';
  if (/\b(whatsapp|chat|message)\b/.test(value)) return '/contact?channel=whatsapp';
  if (/\b(enquir|contact|reach|speak|call)\b/.test(value)) return '/contact';
  if (/\b(package|pricing|price|collection)\b/.test(value)) return '/#packages';
  if (/\b(portfolio|gallery|showcase|work)\b/.test(value)) return '/#portfolio';
  if (/\b(about|story|studio)\b/.test(value)) return '/about';
  return '/contact';
}
