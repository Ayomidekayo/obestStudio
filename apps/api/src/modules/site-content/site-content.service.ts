import { AppError } from '../../common/errors/app-error.js';
import {
  createSitePageSection as createSectionRecord,
  deleteSitePageSection as deleteSectionRecord,
  findPublishedSitePage,
  findSitePageBySlug,
  listSitePages,
  saveSitePage as savePageRecord,
  updateSitePageSection as updateSectionRecord,
} from './site-content.repository.js';
import type { CreateSitePageSectionInput, RequestMetadata, SaveSitePageInput, UpdateSitePageSectionInput } from './site-content.types.js';

/** Resolve only known first-party destinations from the CTA wording. Never trust a URL supplied by the browser. */
function resolveButtonUrl(label?: string): string | null {
  const value = label?.trim().toLowerCase() ?? '';
  if (!value) return null;
  if (/\b(book|booking|reserve|reservation|schedule|session)\b/.test(value)) return '/contact?intent=booking';
  if (/\b(whatsapp|chat|message)\b/.test(value)) return '/contact?channel=whatsapp';
  if (/\b(enquir|contact|reach|speak|call)\b/.test(value)) return '/contact';
  if (/\b(package|pricing|price|collection)\b/.test(value)) return '/#packages';
  if (/\b(portfolio|gallery|showcase|work)\b/.test(value)) return '/#portfolio';
  if (/\b(about|story|studio)\b/.test(value)) return '/about';
  return '/contact';
}

export function getSitePages() {
  return listSitePages();
}

export async function getSitePage(slug: string) {
  const page = await findSitePageBySlug(slug);
  if (!page) throw new AppError('The requested website page was not found.', 404);
  return page;
}

export async function getPublicSitePage(slug: string) {
  const page = await findPublishedSitePage(slug);
  if (!page) throw new AppError('This page is not currently published.', 404);
  return page;
}

export function saveSitePage(slug: string, actorId: string, input: SaveSitePageInput, metadata: RequestMetadata) {
  return savePageRecord(slug, actorId, input, metadata);
}

export async function createSitePageSection(pageSlug: string, actorId: string, input: CreateSitePageSectionInput, metadata: RequestMetadata) {
  const section = await createSectionRecord(pageSlug, actorId, { ...input, buttonUrl: resolveButtonUrl(input.buttonLabel) }, metadata);
  if (!section) throw new AppError('Save the page before adding sections.', 404);
  return section;
}

export async function updateSitePageSection(sectionId: string, actorId: string, input: UpdateSitePageSectionInput, metadata: RequestMetadata) {
  const updatesButtonLabel = Object.prototype.hasOwnProperty.call(input, 'buttonLabel');
  const persistedInput = updatesButtonLabel
    ? { ...input, buttonUrl: resolveButtonUrl(input.buttonLabel) }
    : input;
  const section = await updateSectionRecord(sectionId, actorId, persistedInput, metadata);
  if (!section) throw new AppError('The website section was not found.', 404);
  return section;
}

export async function deleteSitePageSection(sectionId: string, actorId: string, metadata: RequestMetadata) {
  const deleted = await deleteSectionRecord(sectionId, actorId, metadata);
  if (!deleted) throw new AppError('The website section was not found.', 404);
  return { deleted: true };
}
